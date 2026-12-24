import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Development logs would otherwise print what staff submit, including new passwords
  logging: { serverFunctions: false },
  // Netlify sets NETLIFY only while building, so its value is fixed into the build here
  env: { HOST_BADGE: process.env.NETLIFY ? "1" : "" },
  cacheComponents: true,
  partialPrefetching: true,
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
