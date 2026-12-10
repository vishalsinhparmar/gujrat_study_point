import {inlineMediaKey, maxMediaBytes, readMedia} from '@gsp/database';
import {database} from '@/lib/database';
import {scope} from '@/lib/editorial';
import {uuidPattern} from '@/lib/editorial-input';
import {currentUser} from '@/lib/session';

export async function GET(_request: Request, {params}: {params: Promise<{id: string}>}) {
  const user = await currentUser();
  const {id} = await params;
  const missing = () => new Response(null, {status: 404, headers: {'Cache-Control': 'private, no-store'}});
  if (!user || !uuidPattern.test(id)) return missing();
  const db = database();
  const asset = await db.mediaAsset.findFirst({where: {id, sizeBytes: {lte: maxMediaBytes}}});
  const owner = asset?.storageKey.match(inlineMediaKey)?.[1];
  if (!asset || !owner || !await db.content.findFirst({where: {id: owner, ...scope(user)}, select: {id: true}})) return missing();
  try {
    const file = await readMedia(asset.storageKey, asset.mimeType);
    const headers = {'Content-Type': asset.mimeType, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'};
    if (file.location) {
      const upstream = await fetch(file.location, {cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000)});
      return upstream.ok ? new Response(upstream.body, {headers}) : missing();
    }
    return new Response(Uint8Array.from(file.bytes!), {headers});
  } catch { return missing(); }
}
