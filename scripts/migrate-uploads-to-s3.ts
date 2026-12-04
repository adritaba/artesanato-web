/**
 * Copia as fotos (produtos e banners) do armazenamento local para o bucket S3 (Cloudflare R2),
 * com as MESMAS chaves. As URLs no banco (/uploads/<chave>) não mudam.
 *
 * Uso: pnpm storage:migrate -- <origem> [--dry-run]
 *   origem = URL do site que serve as fotos hoje (ex.: https://artesanato-web.fly.dev)
 *            ou uma pasta local (ex.: uploads)
 *
 * Variáveis, lidas de .env.r2 (fora do Git):
 *   DATABASE_URL (banco cujas fotos serão copiadas), S3_ENDPOINT, S3_BUCKET,
 *   S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_REGION (opcional, padrão "auto").
 *
 * Pode rodar quantas vezes quiser: arquivos já copiados são gravados de novo, iguais.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "drizzle-orm";
import { db, pool } from "../src/db";
import { createS3Storage, isValidKey } from "../src/lib/storage";

const CONTENT_TYPE: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  avif: "image/avif",
};

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Defina ${name}.`);
  return v;
}

async function listKeys(): Promise<string[]> {
  const { rows } = await db.execute<{ url: string }>(sql`
    select url from product_images
    union select desktop_image_url from banners
    union select mobile_image_url from banners where mobile_image_url is not null
  `);
  const keys = rows
    .map((r) => r.url)
    .filter((u) => u.startsWith("/uploads/"))
    .map((u) => u.slice("/uploads/".length));
  const invalid = keys.filter((k) => !isValidKey(k));
  if (invalid.length) console.warn(`Ignorando ${invalid.length} chave(s) inválida(s):`, invalid);
  return [...new Set(keys.filter(isValidKey))].sort();
}

/** "fetch failed" esconde o motivo em err.cause (ex.: ECONNRESET, timeout de conexão). */
function describe(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = err.cause instanceof Error ? ` (${(err.cause as NodeJS.ErrnoException).code ?? err.cause.message})` : "";
  return `${err.message}${cause}`;
}

/** Tenta algumas vezes: falhas de rede passageiras não devem derrubar a cópia de um arquivo. */
async function withRetry<T>(label: string, fn: () => Promise<T>, attempts = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i >= attempts || (err as { final?: boolean }).final) throw err;
      console.warn(`  ...  ${label}: ${describe(err)}; tentando de novo (${i + 1}/${attempts})`);
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

async function readSource(source: string, key: string): Promise<Uint8Array> {
  if (/^https?:\/\//.test(source)) {
    return withRetry(key, async () => {
      const res = await fetch(`${source.replace(/\/+$/, "")}/uploads/${key}`, { signal: AbortSignal.timeout(30_000) });
      // 404 é definitivo (arquivo não existe na origem); 5xx pode ser passageiro.
      if (res.status === 404) throw Object.assign(new Error("origem respondeu HTTP 404"), { final: true });
      if (!res.ok) throw new Error(`origem respondeu HTTP ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    });
  }
  return readFile(path.join(path.resolve(source), ...key.split("/")));
}

async function main() {
  const args = process.argv.slice(2).filter((a) => a !== "--");
  const dryRun = args.includes("--dry-run");
  const source = args.find((a) => !a.startsWith("--"));
  if (!source) throw new Error("Informe a origem: URL do site (https://...) ou pasta local.");

  const storage = createS3Storage({
    endpoint: required("S3_ENDPOINT"),
    bucket: required("S3_BUCKET"),
    accessKeyId: required("S3_ACCESS_KEY_ID"),
    secretAccessKey: required("S3_SECRET_ACCESS_KEY"),
    region: process.env.S3_REGION || "auto",
  });

  const keys = await listKeys();
  console.log(`${keys.length} arquivo(s) referenciados no banco. Origem: ${source}${dryRun ? " (simulação)" : ""}`);

  let copied = 0;
  const failed: string[] = [];
  for (const key of keys) {
    try {
      const data = await readSource(source, key);
      if (!dryRun) {
        const type = CONTENT_TYPE[key.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";
        await withRetry(`${key} (gravar no bucket)`, async () => {
          await storage.put(key, data, type);
          const back = await storage.get(key);
          if (!back || back.byteLength !== data.byteLength) throw new Error("conferência falhou (tamanho diferente)");
        });
      }
      copied++;
      console.log(`  ok   ${key} (${Math.round(data.byteLength / 1024)} KB)`);
    } catch (err) {
      failed.push(key);
      console.error(`  ERRO ${key}: ${describe(err)}`);
    }
  }

  console.log(`\n${dryRun ? "Encontrados na origem" : "Copiados e conferidos"}: ${copied}. Com erro: ${failed.length}.`);
  if (failed.length) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
