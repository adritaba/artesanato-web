import { getStorage, isValidKey, storageDriver } from "@/lib/storage";
import { reportError } from "@/lib/monitoring";

const CONTENT_TYPE: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  avif: "image/avif",
};

/** Serve as fotos gravadas pelo armazenamento (src/lib/storage.ts), seja disco ou bucket S3. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  if (!storageDriver()) return new Response(null, { status: 404 });

  const key = (await params).key.join("/");
  const type = CONTENT_TYPE[key.split(".").pop()?.toLowerCase() ?? ""];
  if (!isValidKey(key) || !type) return new Response(null, { status: 404 });

  let file: Uint8Array | null;
  try {
    file = await getStorage().get(key);
  } catch (err) {
    await reportError(err, { area: "storage.get", severity: "warning", extra: { key } });
    return new Response(null, { status: 502 });
  }
  if (!file) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": type,
      // Cada upload tem nome único: o conteúdo de uma URL nunca muda.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
