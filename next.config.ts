import type { NextConfig } from "next";

// No container de depuração (docker-compose.debug.yml) os arquivos vêm do Windows e
// o Linux não recebe avisos de mudança; NEXT_WATCH_POLL_MS liga a verificação periódica.
const pollIntervalMs = Number(process.env.NEXT_WATCH_POLL_MS) || undefined;

// No container de depuração, o código compilado vai para .next-docker/ (pasta compartilhada
// com o Windows), para o VS Code achar os source maps. Fora dele, continua em .next/.
const distDir = process.env.NEXT_DIST_DIR || undefined;

const nextConfig: NextConfig = {
  // Gera .next/standalone, usado pela imagem Docker de produção.
  output: "standalone",
  ...(distDir ? { distDir } : {}),
  ...(pollIntervalMs ? { watchOptions: { pollIntervalMs } } : {}),
  // Só vale para `next dev`: permite abrir o servidor de dev pelo túnel https
  // (cloudflared), usado para testar webhooks e o retorno automático do Mercado Pago.
  allowedDevOrigins: ["*.trycloudflare.com"],
  experimental: {
    // Upload de fotos pelo painel (Server Action): várias fotos de celular de até 10 MB cada.
    // O padrão do Next é 1 MB. Cada foto é validada e reduzida em src/lib/product-images.ts.
    serverActions: { bodySizeLimit: "40mb" },
  },
};

export default nextConfig;
