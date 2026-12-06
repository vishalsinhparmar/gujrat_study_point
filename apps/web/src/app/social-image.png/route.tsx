import {ImageResponse} from 'next/og';

export const dynamic = 'force-static';

export function GET() {
  return new ImageResponse(
    <div style={{display: 'flex', width: '100%', height: '100%', flexDirection: 'column',
      justifyContent: 'center', padding: 88, background: '#F8F5ED', color: '#382A22', borderTop: '18px solid #8B302D'}}>
      <div style={{display: 'flex', fontSize: 32, color: '#8B302D'}}>INDEPENDENT EDUCATIONAL PUBLICATION</div>
      <div style={{display: 'flex', fontSize: 88, lineHeight: 1.08, fontWeight: 700, maxWidth: 980, marginTop: 28}}>
        Gujarati Study Point
      </div>
      <div style={{display: 'flex', fontSize: 34, marginTop: 32}}>Knowledge · Education · Careers</div>
    </div>,
    {width: 1200, height: 630, headers: {'Cache-Control': 'public, max-age=3600'}}
  );
}
