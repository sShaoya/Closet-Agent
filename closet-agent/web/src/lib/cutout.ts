// Crop an outfit photo to the person: trim away the background around them, keeping the real background
// right next to them (no cut-out). The person is located locally with U²-Netp (u2netp.onnx, 4.6 MB, Apache-2.0, from the
// rembg project), so the photo isn't sent anywhere for this step. Preprocessing follows rembg's u2net session.
// Why the small model: the larger u2net_human_seg needs about 1.8 GB of memory per run, more than the cloud container's
// 1 GB (it was killed while making a collage); u2netp needs about 650 MB and cropped our test photos as well or better.
import path from "node:path";
import fs from "node:fs";
import * as ort from "onnxruntime-node";
import sharp, { type Channels } from "sharp";

const MODEL_PATH = path.join(process.cwd(), ".models", "u2netp.onnx");
const SIZE = 320; // model input is 320x320
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];
const MARGIN = 0.06; // background kept around the person, as a share of their height (or width)

let session: Promise<ort.InferenceSession> | null = null;
const getSession = () => (session ??= ort.InferenceSession.create(MODEL_PATH));

/** Person mask (0-255), same size as the photo. `pixels`: the photo as raw 3-channel sRGB pixels. */
async function personMask(pixels: Buffer, width: number, height: number, channels: Channels): Promise<Buffer> {
  const { data } = await sharp(pixels, { raw: { width, height, channels } })
    .resize(SIZE, SIZE, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let max = 1;
  for (const v of data) if (v > max) max = v;
  const input = new Float32Array(3 * SIZE * SIZE);
  for (let p = 0; p < SIZE * SIZE; p++) {
    for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + p] = (data[p * 3 + c] / max - MEAN[c]) / STD[c];
  }
  const s = await getSession();
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });
  const pred = out[s.outputNames[0]].data as Float32Array; // first output: [1, 1, 320, 320]
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < SIZE * SIZE; i++) {
    lo = Math.min(lo, pred[i]);
    hi = Math.max(hi, pred[i]);
  }
  // Normalise to 0-1, then sharpen: weak "maybe person" areas become fully transparent (no faint ghosts of
  // background objects), confident ones fully opaque; only the band in between stays soft for smooth edges.
  const LOW = 0.2,
    HIGH = 0.8;
  const mask = Buffer.alloc(SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const v = (pred[i] - lo) / (hi - lo || 1);
    mask[i] = Math.round(Math.min(1, Math.max(0, (v - LOW) / (HIGH - LOW))) * 255);
  }
  return sharp(mask, { raw: { width: SIZE, height: SIZE, channels: 1 } })
    .resize(width, height, { fit: "fill", kernel: "lanczos3" })
    .extractChannel(0) // sharp would otherwise output 3 channels
    .raw()
    .toBuffer();
}

/** The photo cropped to the person plus a margin of their own background, as a lossless PNG (the collage saves the
 * only JPEG: each JPEG save loses detail, #9); null if no person is found (or the model isn't installed), so callers
 * can fall back to the original photo. */
export async function cropToPerson(photo: Buffer): Promise<Buffer | null> {
  if (!fs.existsSync(MODEL_PATH)) {
    console.warn(`cutout: model missing at ${MODEL_PATH}; using the original photo`);
    return null;
  }
  // Raw pixels: a plain .toBuffer() would re-save the photo as a JPEG (quality 80)
  const upright = await sharp(photo).rotate().removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = upright.info; // channels: 3 (sRGB, no alpha)
  const mask = await personMask(upright.data, width, height, channels);

  // Bounding box of clearly-person pixels
  let x0 = width,
    y0 = height,
    x1 = -1,
    y1 = -1,
    count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] > 128) {
        count++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (count < width * height * 0.02) return null; // no clear person: keep the original photo

  const m = Math.round(MARGIN * Math.max(x1 - x0, y1 - y0)); // keep a little background around the person
  const left = Math.max(0, x0 - m),
    top = Math.max(0, y0 - m);
  const region = { left, top, width: Math.min(width, x1 + m + 1) - left, height: Math.min(height, y1 + m + 1) - top };

  return sharp(upright.data, { raw: { width, height, channels } })
    .extract(region)
    .png({ compressionLevel: 1 }) // lossless; fast to write, and it only lives until the collage is made
    .toBuffer();
}
