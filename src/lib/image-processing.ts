import sharp from "sharp";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // por arquivo, antes do processamento
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic", "image/heif"];
const ACCEPTED = new Set(ACCEPTED_IMAGE_TYPES);

export class ImageUploadError extends Error {}

export type ResizeSpec =
  /** Reduz para caber num quadrado de `maxSide` px, sem cortar. */
  | { fit: "inside"; maxSide: number }
  /** Recorta ao centro na proporção exata `width`×`height` (banners). */
  | { fit: "cover"; width: number; height: number };

/**
 * Normaliza uma imagem enviada pelo painel: corrige a rotação, redimensiona, converte para WebP
 * e descarta os metadados (EXIF), que em fotos de celular podem incluir a localização GPS.
 */
export async function processUploadedImage(file: File, spec: ResizeSpec): Promise<Uint8Array> {
  if (!ACCEPTED.has(file.type)) {
    throw new ImageUploadError(`"${file.name}": formato não aceito (use JPG, PNG, WebP, AVIF ou HEIC).`);
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new ImageUploadError(`"${file.name}": arquivo maior que 10 MB.`);
  }
  try {
    const resize =
      spec.fit === "inside"
        ? { width: spec.maxSide, height: spec.maxSide, fit: "inside" as const, withoutEnlargement: true }
        : { width: spec.width, height: spec.height, fit: "cover" as const, position: "centre" };
    const out = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 60_000_000 })
      .rotate()
      .resize(resize)
      .webp({ quality: 82 })
      .toBuffer();
    return new Uint8Array(out);
  } catch {
    throw new ImageUploadError(`"${file.name}": não foi possível ler a imagem.`);
  }
}
