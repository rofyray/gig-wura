const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;

export class ImageUploadError extends Error {
  constructor(
    readonly errorKey:
      | "errors.upload.wrongType"
      | "errors.upload.tooLarge"
      | "errors.upload.failed",
  ) {
    super(errorKey);
  }
}

function encode(
  bitmap: ImageBitmap,
  longestSide: number,
): Promise<{ blob: Blob; width: number; height: number }> {
  const ratio = Math.min(
    1,
    longestSide / Math.max(bitmap.width, bitmap.height),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
  const context = canvas.getContext("2d");
  if (!context) throw new ImageUploadError("errors.upload.failed");
  // Decode and redraw strips EXIF; white flattens transparent PNGs consistently.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.type !== "image/webp")
          reject(new ImageUploadError("errors.upload.failed"));
        else resolve({ blob, width: canvas.width, height: canvas.height });
      },
      "image/webp",
      0.8,
    );
  });
}

export async function compressImage(file: File) {
  if (!IMAGE_TYPES.has(file.type))
    throw new ImageUploadError("errors.upload.wrongType");
  if (file.size > 20 * 1024 * 1024)
    throw new ImageUploadError("errors.upload.tooLarge");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ImageUploadError("errors.upload.failed");
  }
  try {
    if (
      !bitmap.width ||
      !bitmap.height ||
      bitmap.width * bitmap.height > 40_000_000
    )
      throw new ImageUploadError("errors.upload.tooLarge");
    let longestSide = 1600;
    let encoded = await encode(bitmap, longestSide);
    // Highly detailed images may need smaller dimensions to meet the upload cap.
    while (encoded.blob.size > MAX_OUTPUT_BYTES && longestSide > 400) {
      longestSide = Math.max(400, Math.floor(longestSide * 0.8));
      encoded = await encode(bitmap, longestSide);
    }
    if (encoded.blob.size > MAX_OUTPUT_BYTES)
      throw new ImageUploadError("errors.upload.tooLarge");
    const thumbnail = await encode(bitmap, 400);
    if (thumbnail.blob.size > MAX_OUTPUT_BYTES)
      throw new ImageUploadError("errors.upload.tooLarge");
    return {
      image: new File([encoded.blob], "image.webp", { type: "image/webp" }),
      thumbnail: new File([thumbnail.blob], "image-thumb.webp", {
        type: "image/webp",
      }),
      width: encoded.width,
      height: encoded.height,
    };
  } finally {
    bitmap.close();
  }
}
