/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: [
      "@tanstack/react-query",
      "zustand",
      "dexie",
      "fuse.js"
    ]
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === "production"
  },
  // Ensure the service worker under public/ is served verbatim
  output: 'standalone'
};

export default nextConfig;

