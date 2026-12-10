import {randomUUID} from 'node:crypto';
import {maxMediaBytes, mediaStorageMode, mediaType, readMedia, removeMedia, storeMedia} from '@gsp/database';
import {database} from '@/lib/database';
import {canEditContent, logRevision, scope} from '@/lib/editorial';
import {uuidPattern} from '@/lib/editorial-input';
import {currentUser} from '@/lib/session';

type Context = {params: Promise<{id: string}>};

export async function POST(request: Request, {params}: Context) {
  const user = await currentUser();
  const {id} = await params;
  if (!user || !uuidPattern.test(id)) return new Response(null, {status: 404});
  const origin = request.headers.get('origin');
  const sameOrigin = origin && URL.canParse(origin)
    ? new URL(origin).host === request.headers.get('host') && request.headers.get('sec-fetch-site') !== 'cross-site'
    : request.headers.get('sec-fetch-site') === 'same-origin';
  if (!sameOrigin) {
    return new Response(null, {status: 403});
  }
  const back = (result: string) => new Response(null, {status: 303, headers: {Location: `/content/${id}?attachment=${result}#attachments`}});
  if (!mediaStorageMode()) return back('disabled');
  const length = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(length) || length <= 0 || length > maxMediaBytes + 32_768) return back('size');
  const db = database();
  const current = await db.content.findFirst({where: {id, ...scope(user)}, select: {status: true, editorVersion: true, document: true}});
  if (!current || !canEditContent(current.status, user.role)) return new Response(null, {status: 403});
  if (current.document) return back('exists');
  let form: FormData;
  try { form = await request.formData(); } catch { return back('invalid'); }
  const file = form.get('file');
  if (!(file instanceof File) || !file.size || file.size > maxMediaBytes) return back('size');
  if (form.get('version') !== String(current.editorVersion)) return back('changed');
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = mediaType(bytes);
  if (!type) return back('invalid');
  const key = `${randomUUID()}.${type.extension}`;
  try { await storeMedia(key, bytes, type.mime); } catch { return back('unavailable'); }
  try {
    await db.$transaction(async (tx) => {
      const updated = await tx.content.updateMany({
        where: {id, ...scope(user), status: current.status, editorVersion: current.editorVersion, document: {is: null}},
        data: {editorVersion: {increment: 1}}
      });
      if (!updated.count) throw new Error('The document slot changed.');
      await tx.studyDocument.create({data: {content: {connect: {id}}, media: {
        create: {storageKey: key, mimeType: type.mime, sizeBytes: bytes.length}
      }}});
      await logRevision(tx, id, user.id, 'SAVED');
    });
  } catch {
    await removeMedia(key).catch(() => undefined);
    return back('changed');
  }
  return back('saved');
}

export async function GET(_request: Request, {params}: Context) {
  const user = await currentUser();
  const {id} = await params;
  if (!user || !uuidPattern.test(id)) return new Response(null, {status: 404});
  const entry = await database().content.findFirst({
    where: {id, ...scope(user)}, select: {document: {select: {media: true}}}
  });
  const media = entry?.document?.media;
  if (!media) return new Response(null, {status: 404});
  try {
    const result = await readMedia(media.storageKey, media.mimeType);
    const headers: Record<string, string> = {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'};
    if (result.location) return new Response(null, {status: 302, headers: {...headers, Location: result.location}});
    return new Response(Uint8Array.from(result.bytes!), {headers: {...headers, 'Content-Type': media.mimeType,
      'Content-Disposition': media.mimeType === 'application/pdf' ? 'attachment; filename="document.pdf"' : 'inline'}});
  } catch {
    return new Response(null, {status: 404});
  }
}
