// Browser only: downscale a photo before upload or display.

/** Longest side of an outfit photo, in px: the phone shrinks to this before upload, and the server keeps a photo this
 * size as it is (lib/photos.ts normaliseOutfitPhoto), so it is saved as a JPEG once, not twice (#9). 1568 keeps Claude's cost per photo low. */
export const OUTFIT_PHOTO_MAX_PX = 1568;

/** A JPEG data URL of `file`, at most `max` px on its longest side. */
export async function shrinkPhoto(file: File, max: number, quality: number): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}
