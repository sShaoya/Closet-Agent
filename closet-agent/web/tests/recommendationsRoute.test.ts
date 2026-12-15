// GET /api/recommendations/:file — serves a recommended outfit's collage, on a temporary data folder.
import { describe, expect, it } from "vitest";
import { makeDataDir } from "./helpers/tempData";

process.env.CLOSET_DATA_DIR = makeDataDir(); // read when lib/paths loads, so import after this line
const { GET } = await import("@/app/api/recommendations/[file]/route");
const { saveRecommendationCollage } = await import("@/lib/storage");

const get = (file: string) => GET(new Request(`http://x/api/recommendations/${file}`), { params: Promise.resolve({ file }) });

describe("GET /api/recommendations/:file", () => {
  it("serves a saved collage as a JPEG", async () => {
    const name = await saveRecommendationCollage(Buffer.from("jpeg bytes"), "2026-12-09");
    const res = await get(name);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(await res.text()).toBe("jpeg bytes");
  });

  it("is 404 for a missing collage or a name that isn't one", async () => {
    expect((await get("2026-12-09-0000beef.jpg")).status).toBe(404);
    expect((await get("..%2Fcloset.db")).status).toBe(404);
    expect((await get("../closet.db")).status).toBe(404);
  });
});
