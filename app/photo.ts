export async function readPhoto(
  file: File,
  onDevice: boolean,
  progress: (s: string) => void,
  upload: (image: string) => Promise<{ text: string; confidence: number }>,
) {
  if (
    file.size > 12000000 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error("Choose a JPEG, PNG or WebP up to 12 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("Unable to open this photo. Try another image.");
  });
  const canvas = document.createElement("canvas"),
    ratio = Math.min(1, 1700 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
  try {
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
  if (!onDevice)
    return upload(canvas.toDataURL("image/jpeg", 0.85).split(",")[1]);
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const root = location.origin + "/menu-ocr";
  let worker: import("tesseract.js").Worker | undefined,
    expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  async function recognize() {
    const engine = await createWorker("eng", OEM.LSTM_ONLY, {
      workerPath: root + "/worker.min.js",
      workerBlobURL: false,
      corePath: root,
      langPath: root,
      errorHandler: () => {},
      logger: (m) => {
        if (!expired && m.status === "recognizing text")
          progress("Reading menu · " + Math.round(m.progress * 100) + "%");
      },
    });
    if (expired) {
      await engine.terminate();
      throw Error();
    }
    worker = engine;
    await engine.setParameters({
      preserve_interword_spaces: "1",
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    });
    const { data } = await engine.recognize(canvas);
    return { text: data.text.trim(), confidence: data.confidence };
  }
  try {
    return await Promise.race([
      recognize(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(reject, 60000);
      }),
    ]);
  } catch {
    throw Error(
      "Device scan failed. Retry, choose server scanning or type the dishes. No photo was uploaded.",
    );
  } finally {
    expired = true;
    clearTimeout(timer);
    await worker?.terminate();
  }
}
