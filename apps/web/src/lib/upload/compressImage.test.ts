import { afterEach, expect, it, vi } from "vitest";
import { compressImage } from "./compressImage";
afterEach(() => vi.unstubAllGlobals());
it("rejects non-image MIME before decoding", async () => {
  const decode = vi.fn();
  vi.stubGlobal("createImageBitmap", decode);
  await expect(
    compressImage(
      new File(["not an image"], "file.pdf", { type: "application/pdf" }),
    ),
  ).rejects.toMatchObject({ errorKey: "errors.upload.wrongType" });
  expect(decode).not.toHaveBeenCalled();
});
it("rejects undecodable images without exposing decoder errors", async () => {
  vi.stubGlobal("createImageBitmap", () =>
    Promise.reject(new Error("decoder internal")),
  );
  await expect(
    compressImage(new File(["bad"], "file.png", { type: "image/png" })),
  ).rejects.toMatchObject({ errorKey: "errors.upload.failed" });
});
it("bounds decoded pixels and releases the decoded image on failure", async () => {
  const close = vi.fn();
  vi.stubGlobal("createImageBitmap", () =>
    Promise.resolve({ width: 10000, height: 10000, close }),
  );
  await expect(
    compressImage(new File(["image"], "file.png", { type: "image/png" })),
  ).rejects.toMatchObject({ errorKey: "errors.upload.tooLarge" });
  expect(close).toHaveBeenCalledOnce();
});
