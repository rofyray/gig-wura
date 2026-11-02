import { expect, it } from "vitest";
import { uploadInput, uploadRule } from "./rules";
it("binds avatars and portfolio paths to the authenticated owner", () => {
  expect(
    uploadRule(
      uploadInput.parse({ bucket: "avatars", mime: "image/webp", size: 100 }),
      "owner",
      "file",
    ),
  ).toMatchObject({ path: "owner/avatar.webp", upsert: true });
  expect(
    uploadRule(
      uploadInput.parse({
        bucket: "portfolio",
        mime: "image/webp",
        size: 100,
        thumbnail: true,
      }),
      "owner",
      "file",
    ),
  ).toMatchObject({ path: "owner/file/file-thumb.webp", upsert: false });
});
it("enforces bucket-specific type and size limits and scoped parent IDs", () => {
  expect(
    uploadRule(
      uploadInput.parse({
        bucket: "portfolio",
        mime: "image/webp",
        size: 3 * 1024 * 1024,
      }),
      "u",
      "f",
    ),
  ).toMatchObject({ errorKey: "errors.upload.tooLarge", maxMb: 2 });
  expect(
    uploadRule(
      uploadInput.parse({
        bucket: "portfolio",
        mime: "application/pdf",
        size: 5 * 1024 * 1024,
      }),
      "u",
      "f",
    ),
  ).toMatchObject({ path: "u/f/f.pdf" });
  expect(
    uploadRule(
      uploadInput.parse({ bucket: "portfolio", mime: "video/mp4", size: 100 }),
      "u",
      "f",
    ),
  ).toMatchObject({ errorKey: "errors.upload.wrongType" });
  expect(
    uploadRule(
      uploadInput.parse({
        bucket: "contract-files",
        mime: "application/pdf",
        size: 100,
      }),
      "u",
      "f",
    ),
  ).toMatchObject({ errorKey: "errors.validation" });
  expect(
    uploadInput.safeParse({
      bucket: "data-exports",
      mime: "application/pdf",
      size: 100,
    }).success,
  ).toBe(false);
});
