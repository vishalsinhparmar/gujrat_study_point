import type {NextConfig} from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ['@gsp/ui'],
  serverExternalPackages: ['@gsp/database'],
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        {key: 'X-Robots-Tag', value: 'noindex, nofollow'},
        {key: 'X-Frame-Options', value: 'DENY'},
        {key: 'X-Content-Type-Options', value: 'nosniff'},
        {key: 'Referrer-Policy', value: 'no-referrer'},
        {key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()'},
        {key: 'Cache-Control', value: 'private, no-store'}
      ]
    }];
  }
};

export default config;
