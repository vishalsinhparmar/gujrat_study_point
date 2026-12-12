import {mkdir, readFile, unlink, writeFile} from 'node:fs/promises';
import {isAbsolute, join} from 'node:path';

const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const mediaKey = new RegExp(`^(?:${uuid}-)?${uuid}\\.(pdf|jpg|png|webp)$`, 'i');
export const inlineMediaKey = new RegExp(`^(${uuid})-${uuid}\\.(jpg|png|webp)$`, 'i');
export const inlineMediaPath = new RegExp(`^/media/(${uuid})$`, 'i');
export const maxMediaBytes = 8 * 1024 * 1024;

export function mediaType(bytes: Buffer) {
  if (bytes.subarray(0, 5).toString('ascii') === '%PDF-') return {mime: 'application/pdf', extension: 'pdf'};
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return {mime: 'image/jpeg', extension: 'jpg'};
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return {mime: 'image/png', extension: 'png'};
  if (bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP') {
    return {mime: 'image/webp', extension: 'webp'};
  }
  return null;
}

export function mediaStorageMode() {
  const {MEDIA_S3_ENDPOINT, MEDIA_S3_BUCKET, MEDIA_S3_ACCESS_KEY_ID, MEDIA_S3_SECRET_ACCESS_KEY, MEDIA_LOCAL_DIR} = process.env;
  if ([MEDIA_S3_ENDPOINT, MEDIA_S3_BUCKET, MEDIA_S3_ACCESS_KEY_ID, MEDIA_S3_SECRET_ACCESS_KEY].some(Boolean)) {
    if (!MEDIA_S3_ENDPOINT || !MEDIA_S3_BUCKET || !MEDIA_S3_ACCESS_KEY_ID || !MEDIA_S3_SECRET_ACCESS_KEY) return null;
    if (!URL.canParse(MEDIA_S3_ENDPOINT)) return null;
    const endpoint = new URL(MEDIA_S3_ENDPOINT);
    return endpoint.protocol === 'https:' && !endpoint.username && !endpoint.password ? 'bucket' : null;
  }
  return MEDIA_LOCAL_DIR && isAbsolute(MEDIA_LOCAL_DIR) ? 'local' : null;
}

async function bucket() {
  const sdk = await import('@aws-sdk/client-s3');
  return {
    sdk,
    Bucket: process.env.MEDIA_S3_BUCKET!,
    client: new sdk.S3Client({
      endpoint: process.env.MEDIA_S3_ENDPOINT,
      region: process.env.MEDIA_S3_REGION || 'auto',
      credentials: {accessKeyId: process.env.MEDIA_S3_ACCESS_KEY_ID!, secretAccessKey: process.env.MEDIA_S3_SECRET_ACCESS_KEY!}
    })
  };
}

function safeMode(key: string) {
  if (!mediaKey.test(key)) throw new Error('Invalid media key.');
  const mode = mediaStorageMode();
  if (!mode) throw new Error('Media storage is unavailable.');
  return mode;
}

export async function storeMedia(key: string, data: Buffer, mime: string) {
  if (safeMode(key) === 'local') {
    const dir = process.env.MEDIA_LOCAL_DIR!;
    await mkdir(dir, {recursive: true});
    await writeFile(join(dir, key), data, {flag: 'wx'});
    return;
  }
  const {sdk, Bucket, client} = await bucket();
  try {
    await client.send(new sdk.PutObjectCommand({Bucket, Key: key, Body: data, ContentType: mime}));
  } finally { client.destroy(); }
}

export async function removeMedia(key: string) {
  if (safeMode(key) === 'local') {
    await unlink(join(process.env.MEDIA_LOCAL_DIR!, key));
    return;
  }
  const {sdk, Bucket, client} = await bucket();
  try { await client.send(new sdk.DeleteObjectCommand({Bucket, Key: key})); }
  finally { client.destroy(); }
}

export async function readMedia(key: string, mime: string) {
  const mimeByExtension: Record<string, string> = {pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp'};
  if (mimeByExtension[key.slice(key.lastIndexOf('.') + 1)] !== mime) throw new Error('Invalid media type.');
  if (safeMode(key) === 'local') return {bytes: await readFile(join(process.env.MEDIA_LOCAL_DIR!, key))};
  const {sdk, Bucket, client} = await bucket();
  try {
    const {getSignedUrl} = await import('@aws-sdk/s3-request-presigner');
    const command = new sdk.GetObjectCommand({Bucket, Key: key, ResponseContentType: mime,
      ResponseContentDisposition: mime === 'application/pdf' ? 'attachment; filename="document.pdf"' : 'inline'});
    return {location: await getSignedUrl(client, command, {expiresIn: 60})};
  } finally { client.destroy(); }
}
