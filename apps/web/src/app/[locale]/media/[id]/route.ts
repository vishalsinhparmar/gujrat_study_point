const types = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const headers = {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer'};

export async function GET(_request: Request, {params}: {params: Promise<{locale?: string; id: string}>}) {
  const {locale, id} = await params;
  const origin = process.env.CONTENT_API_ORIGIN;
  if (!origin || (locale !== undefined && !['en', 'gu'].includes(locale)) || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
    return new Response(null, {status: 404, headers});
  }
  try {
    const result = await fetch(new URL(`/api/v1/media/${id}`, origin), {
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(10_000)
    });
    const location = result.headers.get('location');
    if (result.status === 302 && location && URL.canParse(location)) {
      const target = new URL(location);
      if (target.protocol === 'https:' && !target.username && !target.password) {
        return new Response(null, {status: 302, headers: {...headers, Location: target.href}});
      }
    }
    const mime = result.headers.get('content-type') ?? '';
    if (result.status === 200 && types.includes(mime)) {
      const disposition = mime === 'application/pdf' ? 'attachment; filename="document.pdf"' : 'inline';
      return new Response(result.body, {headers: {...headers, 'Content-Type': mime, 'Content-Disposition': disposition}});
    }
    return new Response(null, {status: result.status === 404 ? 404 : 503, headers});
  } catch {
    return new Response(null, {status: 503, headers});
  }
}
