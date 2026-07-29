import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow Server Actions invoked from a GitHub Codespace's port-forwarded
  // hostname. The Codespace proxy sets x-forwarded-host to a
  // `*.app.github.dev` URL while the request Origin stays `localhost:3000`;
  // without this allow-list, Next.js rejects the action as a possible
  // CSRF. Safe to keep in dev and in Railway deployments behind a custom
  // domain — narrow the list to your real domain in production.
  experimental: {
    serverActions: {
      allowedOrigins: ["*.app.github.dev", "localhost:3000"],
    },
  },
};

export default nextConfig;
