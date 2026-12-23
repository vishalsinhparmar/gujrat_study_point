import {randomUUID} from 'node:crypto';
import {findPdfPublication, maxMediaBytes, mediaStorageMode, mediaType, publicationPdfRevision, removeMedia, storeMedia} from '@gsp/database';
import {database} from '@/lib/database';
import {logRevision, scope} from '@/lib/editorial';
import {uuidPattern} from '@/lib/editorial-input';
import {currentUser} from '@/lib/session';

export async function POST(request: Request, {params}: {params: Promise<{id: string}>}) {
  const user = await currentUser();
  const {id} = await params;
  const origin = request.headers.get('origin');
  if (!user || user.role === 'AUTHOR' || !uuidPattern.test(id)) return new Response(null, {status: 404});
  const site = request.headers.get('sec-fetch-site');
  const sameOrigin = origin && URL.canParse(origin)
    ? new URL(origin).host === request.headers.get('host') && site !== 'cross-site'
    : site === 'same-origin';
  if (!sameOrigin) return new Response(null, {status: 403});
  const back = (state: string) => new Response(null, {status: 303, headers: {Location: `/content/${id}?pdf=${state}#article-pdf`}});
  const length = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(length) || length <= 0 || length > maxMediaBytes + 32_768) return back('invalid');
  const form = await request.formData().catch(() => null);
  const locale = form?.get('locale');
  const revision = form?.get('revision');
  const remove = form?.get('action') === 'remove';
  if ((locale !== 'en' && locale !== 'gu') || typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision)) return back('invalid');

  const db = database();
  const selector = {contentId: id, content: scope(user)};
  const initial = await findPdfPublication(db, locale, selector);
  if (!initial || publicationPdfRevision(initial) !== revision) return back('changed');
  let upload: {key: string; size: number; filename: string} | undefined;
  if (!remove) {
    if (!mediaStorageMode()) return back('unavailable');
    const file = form?.get('file');
    if (!(file instanceof File) || !file.size || file.size > maxMediaBytes) return back('invalid');
    const bytes = Buffer.from(await file.arrayBuffer());
    if (mediaType(bytes)?.mime !== 'application/pdf') return back('invalid');
    const key = `${randomUUID()}.pdf`;
    try { await storeMedia(key, bytes, 'application/pdf'); }
    catch { return back('unavailable'); }
    upload = {key, size: bytes.length, filename: file.name.slice(0, 150)};
  }

  try {
    const oldKey = await db.$transaction(async tx => {
      const locked = await tx.content.updateMany({
        where: {id, ...scope(user), editorVersion: initial.content.editorVersion},
        data: {editorVersion: {increment: 1}}
      });
      const current = locked.count ? await findPdfPublication(tx, locale, selector) : null;
      if (!current || publicationPdfRevision(current) !== revision) throw new Error('Publication changed.');
      const old = current.articlePdf?.media;
      if (current.articlePdf) await tx.articlePdf.delete({where: {contentId_locale: {contentId: id, locale}}});
      if (upload) {
        const media = await tx.mediaAsset.create({data: {storageKey: upload.key, mimeType: 'application/pdf', sizeBytes: upload.size}});
        await tx.articlePdf.create({data: {contentId: id, locale, revision, filename: upload.filename, mediaId: media.id}});
      }
      if (old) await tx.mediaAsset.delete({where: {id: old.id}});
      await logRevision(tx, id, user.id, 'SAVED');
      return old?.storageKey;
    });
    if (oldKey) await removeMedia(oldKey).catch(() => undefined);
  } catch {
    if (upload) await removeMedia(upload.key).catch(() => undefined);
    return back('changed');
  }
  return back('saved');
}
