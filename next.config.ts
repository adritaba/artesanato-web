import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Gera .next/standalone, usado pela imagem Docker de produção.
  output: "standalone",
};

export default nextConfig;
