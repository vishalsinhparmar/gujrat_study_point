import {randomUUID} from 'node:crypto';
import {maxMediaBytes, mediaStorageMode, mediaType, removeMedia, storeMedia} from '@gsp/database';
import {database} from '@/lib/database';
import {canEditContent, scope} from '@/lib/editorial';
import {uuidPattern} from '@/lib/editorial-input';
import {currentUser} from '@/lib/session';

export async function POST(request: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const user = await currentUser();
  if (!user || !uuidPattern.test(id) || request.headers.get('sec-fetch-site') !== 'same-origin') {
    return new Response(null, {status: 403});
  }
  if (!mediaStorageMode()) return new Response(null, {status: 503});
  const length = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(length) || length <= 0 || length > maxMediaBytes + 32_768) return new Response(null, {status: 413});
  const db = database();
  const item = await db.content.findFirst({where: {id, ...scope(user)}, select: {status: true}});
  if (!item || !canEditContent(item.status, user.role)) return new Response(null, {status: 403});
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File) || !file.size || file.size > maxMediaBytes) return new Response(null, {status: 413});
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = mediaType(bytes);
  if (!type || !type.mime.startsWith('image/')) return new Response(null, {status: 415});
  const assetId = randomUUID();
  const key = `${id}-${assetId}.${type.extension}`;
  try { await storeMedia(key, bytes, type.mime); } catch { return new Response(null, {status: 503}); }
  try {
    await db.mediaAsset.create({data: {id: assetId, storageKey: key, mimeType: type.mime, sizeBytes: bytes.length}});
  } catch {
    await removeMedia(key).catch(() => undefined);
    return new Response(null, {status: 503});
  }
  return Response.json({path: `/media/${assetId}`}, {status: 201, headers: {'Cache-Control': 'no-store'}});
}
