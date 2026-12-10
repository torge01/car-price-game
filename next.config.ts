import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The start-screen mosaic is made by the admin page and routes from our own car picture (src/server/mosaic/render.ts).
  outputFileTracingIncludes: {
    "/api/admin/**": ["./public/mosaic/car.webp"],
    "/admin": ["./public/mosaic/car.webp"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
