import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@27group/shared-types'],
  experimental: {
    typedRoutes: true,
  },
};

export default nextConfig;
