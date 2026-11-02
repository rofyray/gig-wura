"use client";
import { compressImage, ImageUploadError } from "@/lib/upload/compressImage";
import { createClient } from "@/lib/supabase/browser";
async function send(
  file: File,
  bucket: "avatars" | "portfolio" | "credentials",
  parentId?: string,
  thumbnail = false,
) {
  const response = await fetch("/api/uploads/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucket,
      mime: file.type,
      size: file.size,
      ...(parentId ? { parentId } : {}),
      thumbnail,
    }),
  });
  const result = (await response.json()) as {
    ok: boolean;
    path?: string;
    token?: string;
    errorKey?: string;
  };
  if (!response.ok || !result.ok || !result.path || !result.token)
    throw new ImageUploadError("errors.upload.failed");
  const upload = await createClient()
    .storage.from(bucket)
    .uploadToSignedUrl(result.path, result.token, file, {
      contentType: file.type,
    });
  if (upload.error) throw new ImageUploadError("errors.upload.failed");
  return result.path;
}
export async function uploadProfileFile(
  file: File,
  bucket: "avatars" | "portfolio" | "credentials",
  parentId?: string,
) {
  if (file.type === "application/pdf" && bucket !== "avatars") {
    if (file.size > 5 * 1024 * 1024)
      throw new ImageUploadError("errors.upload.tooLarge");
    return { path: await send(file, bucket, parentId), kind: "pdf" as const };
  }
  const compressed = await compressImage(file);
  const path = await send(compressed.image, bucket, parentId);
  const thumb_path =
    bucket === "portfolio"
      ? await send(compressed.thumbnail, bucket, parentId, true)
      : undefined;
  return {
    path,
    kind: "image" as const,
    w: compressed.width,
    h: compressed.height,
    ...(thumb_path ? { thumb_path } : {}),
  };
}
export function mediaUrl(bucket: "avatars" | "portfolio", path: string) {
  return createClient().storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
