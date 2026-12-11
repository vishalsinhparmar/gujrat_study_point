import {BrandMark} from '@gsp/ui';
import {ImageResponse} from 'next/og';

export const dynamic = 'force-static';

export function GET() {
  return new ImageResponse(
    <div style={{display: 'flex', width: 144, height: 144, padding: 12, background: '#F8F5ED'}}>
      <BrandMark/>
    </div>,
    {width: 144, height: 144}
  );
}
