import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";

/**
 * Armazenamento de arquivos (fotos dos produtos).
 * Hoje só existe o driver "local" (disco). Um driver S3 (Neon Object Storage, Cloudflare R2)
 * pode ser acrescentado aqui com a mesma interface, sem mudar quem usa.
 */
export interface Storage {
  /** Grava o arquivo e devolve o endereço público para usar em <img>/next/image. */
  put(key: string, data: Uint8Array, contentType: string): Promise<{ url: string }>;
  delete(key: string): Promise<void>;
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

function localPath(key: string): string {
  if (!isValidKey(key)) throw new Error(`Chave de arquivo inválida: ${key}`);
  return path.join(path.resolve(env().UPLOADS_DIR), ...key.split("/"));
}

const localStorage: Storage = {
  async put(key, data) {
    const file = localPath(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
    return { url: `/uploads/${key}` }; // servido por src/app/uploads/[...key]/route.ts
  },
  async delete(key) {
    await rm(localPath(key), { force: true });
  },
};

/** Lê um arquivo do disco (driver local). null se não existir. */
export async function readLocalFile(key: string): Promise<Buffer | null> {
  try {
    return await readFile(localPath(key));
  } catch {
    return null;
  }
}

export function storageDriver(): "local" | null {
  const { STORAGE_DRIVER } = env();
  if (STORAGE_DRIVER) return STORAGE_DRIVER;
  // Em dev, disco local por padrão. Em produção, exigir escolha explícita: no Fly.io o disco
  // do container é apagado a cada deploy, então "local" só serve com um volume montado.
  return process.env.NODE_ENV === "production" ? null : "local";
}

export function getStorage(): Storage {
  if (storageDriver() === "local") return localStorage;
  throw new StorageNotConfiguredError();
}
