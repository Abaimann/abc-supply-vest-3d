/** @type {import('next').NextConfig} */
const nextConfig = {
  compress: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  async headers() {
    const immutableCache = [
      {
        key: 'Cache-Control',
        value: 'public, max-age=31536000, immutable',
      },
    ];
    return [
      { source: '/models/:path*', headers: immutableCache },
      { source: '/draco/:path*', headers: immutableCache },
      { source: '/thumbs/:path*', headers: immutableCache },
      { source: '/examples/:path*', headers: immutableCache },
      { source: '/brand/:path*', headers: immutableCache },
    ];
  },
  async redirects() {
    return [
      { source: '/index.html', destination: '/', permanent: false },
      { source: '/mockup.html', destination: '/mockup', permanent: false },
      { source: '/pembayaran.html', destination: '/pembayaran', permanent: false },
    ];
  },
};

export default nextConfig;
