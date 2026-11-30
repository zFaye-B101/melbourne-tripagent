import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  ...(process.env.TRIPAGENT_TARGET === 'github-pages' ? { output: 'export' as const } : {}),
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'upload.wikimedia.org',
      },
    ],
  },
};

export default nextConfig;
