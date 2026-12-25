/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', has: [{ type: 'query', key: 'category' }], destination: '/browse' },
      ],
    };
  },
};

export default nextConfig;
