import { isValidKey, readLocalFile, storageDriver } from "@/lib/storage";

const CONTENT_TYPE: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  avif: "image/avif",
};

/** Serve as fotos gravadas pelo driver "local" (src/lib/storage.ts). */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  if (storageDriver() !== "local") return new Response(null, { status: 404 });

  const key = (await params).key.join("/");
  const type = CONTENT_TYPE[key.split(".").pop()?.toLowerCase() ?? ""];
  if (!isValidKey(key) || !type) return new Response(null, { status: 404 });

  const file = await readLocalFile(key);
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
