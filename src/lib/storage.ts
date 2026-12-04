import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";
import { env } from "@/lib/env";

/**
 * Armazenamento de arquivos (fotos dos produtos e banners).
 * - "local": disco (UPLOADS_DIR). Em produção só serve com um volume, que prende o app a uma máquina.
 * - "s3": bucket compatível com S3 (Cloudflare R2), privado. Funciona com várias máquinas.
 *
 * Nos dois casos a URL pública é /uploads/<chave>, servida por src/app/uploads/[...key]/route.ts.
 * Assim as URLs gravadas no banco não dependem do driver e o next/image continua otimizando as fotos.
 */
export interface Storage {
  /** Grava o arquivo e devolve o endereço público para usar em <img>/next/image. */
  put(key: string, data: Uint8Array, contentType: string): Promise<{ url: string }>;
  delete(key: string): Promise<void>;
  /** Lê o arquivo. null se não existir. */
  get(key: string): Promise<Uint8Array | null>;
}

export class StorageNotConfiguredError extends Error {
  constructor() {
    super("Armazenamento de fotos não configurado (defina STORAGE_DRIVER).");
  }
}

/** Chaves aceitas: segmentos simples separados por "/", sem "..", ex.: products/12/abc.webp */
const KEY_RE = /^[a-z0-9-]+(\/[a-z0-9-]+)*\.[a-z0-9]+$/i;

export function isValidKey(key: string): boolean {
  return KEY_RE.test(key) && !key.includes("..");
}

function assertKey(key: string) {
  if (!isValidKey(key)) throw new Error(`Chave de arquivo inválida: ${key}`);
}

const publicUrl = (key: string) => `/uploads/${key}`;

// ---------------------------------------------------------------------------
// Driver local
// ---------------------------------------------------------------------------

function localPath(key: string): string {
  assertKey(key);
  return path.join(path.resolve(env().UPLOADS_DIR), ...key.split("/"));
}

const localStorage: Storage = {
  async put(key, data) {
    const file = localPath(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
    return { url: publicUrl(key) };
  },
  async delete(key) {
    await rm(localPath(key), { force: true });
  },
  async get(key) {
    try {
      return await readFile(localPath(key));
    } catch {
      return null;
    }
  },
};

// ---------------------------------------------------------------------------
// Driver S3 (Cloudflare R2)
// ---------------------------------------------------------------------------

const S3_TIMEOUT_MS = 15_000;

export class S3Error extends Error {
  constructor(op: string, key: string, status: number, body: string) {
    super(`S3 ${op} ${key}: HTTP ${status} ${body.slice(0, 300)}`);
  }
}

export function createS3Storage(config: {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}): Storage {
  const client = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    service: "s3",
    region: config.region,
  });
  // Path-style (endpoint/bucket/chave): é o que o R2 usa na API S3.
  const base = `${config.endpoint.replace(/\/+$/, "")}/${encodeURIComponent(config.bucket)}`;
  const objectUrl = (key: string) => {
    assertKey(key);
    return `${base}/${key}`;
  };
  const send = (url: string, init: RequestInit) =>
    client.fetch(url, { ...init, signal: AbortSignal.timeout(S3_TIMEOUT_MS) });

  return {
    async put(key, data, contentType) {
      const res = await send(objectUrl(key), {
        method: "PUT",
        body: new Uint8Array(data), // cópia com ArrayBuffer próprio (o tipo BodyInit exige)
        headers: { "Content-Type": contentType, "Content-Length": String(data.byteLength) },
      });
      if (!res.ok) throw new S3Error("PUT", key, res.status, await res.text());
      return { url: publicUrl(key) };
    },
    async delete(key) {
      const res = await send(objectUrl(key), { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new S3Error("DELETE", key, res.status, await res.text());
    },
    async get(key) {
      const res = await send(objectUrl(key), { method: "GET" });
      if (res.status === 404) return null;
      if (!res.ok) throw new S3Error("GET", key, res.status, await res.text());
      return new Uint8Array(await res.arrayBuffer());
    },
  };
}

let s3: Storage | undefined;

function s3Storage(): Storage {
  if (!s3) {
    const e = env(); // o env() já exige as S3_* quando STORAGE_DRIVER=s3
    s3 = createS3Storage({
      endpoint: e.S3_ENDPOINT!,
      bucket: e.S3_BUCKET!,
      accessKeyId: e.S3_ACCESS_KEY_ID!,
      secretAccessKey: e.S3_SECRET_ACCESS_KEY!,
      region: e.S3_REGION,
    });
  }
  return s3;
}

// ---------------------------------------------------------------------------

export function storageDriver(): "local" | "s3" | null {
  const { STORAGE_DRIVER } = env();
  if (STORAGE_DRIVER) return STORAGE_DRIVER;
  // Em dev, disco local por padrão. Em produção, exigir escolha explícita: no Fly.io o disco
  // do container é apagado a cada deploy.
  return process.env.NODE_ENV === "production" ? null : "local";
}

export function getStorage(): Storage {
  const driver = storageDriver();
  if (driver === "local") return localStorage;
  if (driver === "s3") return s3Storage();
  throw new StorageNotConfiguredError();
}
