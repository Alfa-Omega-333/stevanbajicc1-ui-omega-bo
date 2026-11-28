import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The local database engine ships a WebAssembly file that must not be bundled.
  serverExternalPackages: ['@electric-sql/pglite'],
  devIndicators: false,
  async headers() {
    return [
      {
        // The admin panel must never be shown inside another site's frame.
        source: '/admin/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'same-origin' },
        ],
      },
      {
        source: '/widget.js',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=300, stale-while-revalidate=86400' }],
      },
    ];
  },
};

export default nextConfig;
