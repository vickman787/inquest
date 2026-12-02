import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  transpilePackages: ["@inquest/contracts", "@inquest/engine", "@inquest/ui"],
};

export default nextConfig;
