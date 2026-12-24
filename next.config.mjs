/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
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
