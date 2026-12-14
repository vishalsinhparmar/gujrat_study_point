import {maxMediaBytes, readMedia} from '@gsp/database';
import sharp from 'sharp';

export const coverWidths = new Set(['96', '160', '256', '384', '512', '768', '1024', '1280']);

const cacheLimit = 8 * 1024 * 1024;
const variants = new Map<string, Buffer>();
const pending = new Map<string, Promise<Buffer | null>>();
let cachedBytes = 0;

async function resize(key: string, mime: string, width: number) {
  const file = await readMedia(key, mime);
  let bytes = file.bytes;
  if (file.location) {
    const response = await fetch(file.location, {redirect: 'error', signal: AbortSignal.timeout(5_000)});
    if (!response.ok || Number(response.headers.get('content-length')) > maxMediaBytes) {
      await response.body?.cancel();
      return null;
    }
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (!bytes?.length || bytes.length > maxMediaBytes) return null;
  const image = sharp(bytes, {limitInputPixels: 32_000_000});
  const metadata = await image.metadata();
  if ((metadata.pages ?? 1) > 1) return null;
  const result = await image.autoOrient().resize({width, height: width, fit: 'inside', withoutEnlargement: true})
    .webp({quality: 90}).toBuffer();
  return result.length < bytes.length ? result : null;
}

// Call only after checking that the asset still belongs to published content.
export async function coverVariant(key: string, mime: string, width: string) {
  const cacheKey = `${key}:${width}`;
  const cached = variants.get(cacheKey);
  if (cached) return cached;
  const existing = pending.get(cacheKey);
  if (existing) return existing;
  if (pending.size >= 4) return null;

  const job = resize(key, mime, Number(width)).catch(() => null).then(result => {
    if (!result) return null;
    while (cachedBytes + result.length > cacheLimit || variants.size >= 256) {
      const oldest = variants.entries().next().value;
      if (!oldest) break;
      variants.delete(oldest[0]);
      cachedBytes -= oldest[1].length;
    }
    variants.set(cacheKey, result);
    cachedBytes += result.length;
    return result;
  }).finally(() => pending.delete(cacheKey));
  pending.set(cacheKey, job);
  return job;
}
