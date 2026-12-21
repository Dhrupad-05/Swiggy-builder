import sharp from "sharp";
import { createWorker, PSM } from "tesseract.js";
import eng from "@tesseract.js-data/eng";
let busy = false;
export async function scan(buffer) {
  if (busy)
    throw Object.assign(Error("Another scan is running. Try again shortly."), {
      status: 429,
    });
  busy = true;
  let worker, timer;
  try {
    const img = sharp(buffer, { limitInputPixels: 16000000, failOn: "error" });
    const meta = await img.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format) || meta.pages > 1)
      throw Error();
    const input = await img
      .rotate()
      .flatten({ background: "#fff" })
      .resize({ width: 1800, height: 2200, fit: "inside" })
      .grayscale()
      .normalize()
      .png()
      .toBuffer();
    worker = await createWorker("eng", 1, {
      langPath: eng.langPath,
      gzip: true,
      cacheMethod: "none",
      errorHandler: () => {},
    });
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: "1",
    });
    const { data } = await Promise.race([
      worker.recognize(input),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error()), 45000);
      }),
    ]);
    return {
      text: data.text.trim().slice(0, 4000),
      confidence: Math.round(data.confidence),
    };
  } catch {
    throw Object.assign(
      Error(
        "Could not read that image. Try a smaller, clear PNG, JPEG or WebP, or enter the menu manually.",
      ),
      { status: 422 },
    );
  } finally {
    clearTimeout(timer);
    busy = false;
    await worker?.terminate();
  }
}
