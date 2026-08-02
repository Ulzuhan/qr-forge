import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Necesario para que better-sqlite3 no se bundlee (es nativo)
  serverExternalPackages: ["better-sqlite3"],
  turbopack: {
    root: "/opt/projects/qr-forge",
  },
};

export default nextConfig;
