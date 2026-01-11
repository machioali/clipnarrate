import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  images: {
    // "domains" is deprecated in Next 15 – use "remotePatterns" instead.
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
        // Adjust port/pathname if your images are served elsewhere
      },
    ],
  },
  webpack: (config, { dev }) => {
    if (dev) {
      config.cache = false
    }
    return config
  },
};

export default nextConfig;
