// cropToPerson must not lose detail: the crop keeps the photo's own pixels, with no extra JPEG save in between (#9:
// the person in the collage was blurry because the photo was re-saved as JPEG several times). The person model is
// faked, so this needs neither the model file nor a real person.
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

const SIZE = 320; // the model's output is 320 x 320
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, default: { ...fs, existsSync: () => true } }; // "the model file is there"
});
vi.mock("onnxruntime-node", () => {
  // "Person" everywhere except the top-left corner (a mask needs some contrast): the crop is the whole photo.
  const pred = new Float32Array(SIZE * SIZE).fill(1);
  pred[0] = 0;
  const session = { inputNames: ["in"], outputNames: ["out"], run: async () => ({ out: { data: pred } }) };
  return { InferenceSession: { create: async () => session }, Tensor: class {} };
});

const { cropToPerson } = await import("@/lib/cutout");

/** A JPEG full of fine detail (random noise), like the texture of clothes: extra JPEG saves would change it. */
async function detailedJpeg(width: number, height: number): Promise<Buffer> {
  const noise = Buffer.alloc(width * height * 3);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.floor(Math.random() * 256);
  return sharp(noise, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 88 })
    .toBuffer();
}

describe("cropToPerson", () => {
  it("returns the photo's own pixels, not a re-saved JPEG", async () => {
    const photo = await detailedJpeg(300, 400);
    const crop = await cropToPerson(photo);
    expect(crop).not.toBeNull();
    const got = await sharp(crop!).raw().toBuffer({ resolveWithObject: true });
    const want = await sharp(photo).rotate().raw().toBuffer({ resolveWithObject: true });
    expect([got.info.width, got.info.height]).toEqual([want.info.width, want.info.height]);
    expect(got.data.equals(want.data)).toBe(true);
  });
});
