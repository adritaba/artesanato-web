import { afterEach, describe, expect, it, vi } from "vitest";
import { createS3Storage, S3Error } from "@/lib/storage";

const config = {
  endpoint: "https://conta.r2.cloudflarestorage.com/",
  bucket: "fotos",
  accessKeyId: "AKID",
  secretAccessKey: "SECRET",
  region: "auto",
};

function mockFetch(response: () => Response) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- só para tipar mock.calls
  const fn = vi.fn(async (..._args: [RequestInfo | URL, RequestInit?]) => response());
  vi.stubGlobal("fetch", fn);
  return fn;
}

const requestOf = (fn: ReturnType<typeof mockFetch>) => fn.mock.calls[0][0] as Request;

afterEach(() => vi.unstubAllGlobals());

describe("driver S3", () => {
  it("grava com path-style, assinatura e devolve a URL /uploads", async () => {
    const fetch = mockFetch(() => new Response(null, { status: 200 }));
    const { url } = await createS3Storage(config).put("products/1/a.webp", new Uint8Array([1, 2, 3]), "image/webp");

    expect(url).toBe("/uploads/products/1/a.webp");
    const req = requestOf(fetch);
    expect(req.method).toBe("PUT");
    expect(req.url).toBe("https://conta.r2.cloudflarestorage.com/fotos/products/1/a.webp");
    expect(req.headers.get("content-type")).toBe("image/webp");
    expect(req.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=AKID\/\d{8}\/auto\/s3\//);
  });

  it("get devolve null para 404 e os bytes quando existe", async () => {
    mockFetch(() => new Response(null, { status: 404 }));
    expect(await createS3Storage(config).get("products/1/a.webp")).toBeNull();

    mockFetch(() => new Response(new Uint8Array([9, 8]), { status: 200 }));
    expect(Array.from((await createS3Storage(config).get("products/1/a.webp"))!)).toEqual([9, 8]);
  });

  it("delete ignora 404, mas falha em outros erros", async () => {
    mockFetch(() => new Response(null, { status: 404 }));
    await expect(createS3Storage(config).delete("banners/x.webp")).resolves.toBeUndefined();

    mockFetch(() => new Response("AccessDenied", { status: 403 }));
    await expect(createS3Storage(config).delete("banners/x.webp")).rejects.toBeInstanceOf(S3Error);
  });

  it("recusa chaves inválidas sem chamar o bucket", async () => {
    const fetch = mockFetch(() => new Response(null, { status: 200 }));
    await expect(createS3Storage(config).get("../segredo.txt")).rejects.toThrow(/inválida/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
