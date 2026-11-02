import { z } from "zod";

export const uploadInput = z.strictObject({
  bucket: z.enum([
    "avatars",
    "portfolio",
    "credentials",
    "service-media",
    "contract-files",
    "job-attachments",
    "dispute-evidence",
  ]),
  mime: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/csv",
    "video/mp4",
  ]),
  size: z
    .number()
    .int()
    .positive()
    .max(10 * 1024 * 1024),
  parentId: z.uuid().optional(),
  thumbnail: z.boolean().default(false),
});
export type UploadInput = z.infer<typeof uploadInput>;
const extensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/csv": "csv",
  "video/mp4": "mp4",
} as const;
export function uploadRule(input: UploadInput, userId: string, fileId: string) {
  const image = input.mime.startsWith("image/");
  const document = input.mime === "application/pdf";
  const scoped = [
    "service-media",
    "contract-files",
    "job-attachments",
    "dispute-evidence",
  ].includes(input.bucket);
  if (scoped && !input.parentId)
    return { errorKey: "errors.validation" } as const;
  if (
    (input.bucket === "avatars" && input.mime !== "image/webp") ||
    (["portfolio", "credentials", "service-media"].includes(input.bucket) &&
      !image &&
      !document) ||
    (input.bucket === "job-attachments" && input.mime === "video/mp4") ||
    (input.thumbnail && input.mime !== "image/webp")
  )
    return { errorKey: "errors.upload.wrongType" } as const;
  const maxMb =
    input.bucket === "avatars" || (input.bucket === "portfolio" && image)
      ? 2
      : ["portfolio", "credentials", "service-media"].includes(input.bucket)
        ? 5
        : 10;
  if (input.size > maxMb * 1024 * 1024)
    return { errorKey: "errors.upload.tooLarge", maxMb } as const;
  const root = scoped ? `${input.parentId!}/${userId}` : userId;
  const path =
    input.bucket === "avatars"
      ? `${userId}/avatar.webp`
      : `${root}/${input.bucket === "portfolio" ? `${input.parentId ?? fileId}/` : ""}${fileId}${input.thumbnail ? "-thumb" : ""}.${extensions[input.mime]}`;
  return { path, upsert: input.bucket === "avatars", maxMb } as const;
}
