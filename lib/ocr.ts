import { spawn } from "node:child_process";
import { check, Issue } from "./model";
let running = false;
export async function scan(image: unknown) {
  check(
    typeof image === "string" && image.length > 20 && image.length < 3500000,
    "Select a smaller menu photo.",
  );
  check(!running, "Another menu is being scanned. Try again shortly.");
  running = true;
  try {
    return await new Promise((resolve, reject) => {
      const env: NodeJS.ProcessEnv = { NODE_ENV: process.env.NODE_ENV };
      for (const key of [
        "PATH",
        "HOME",
        "SystemRoot",
        "ProgramFiles",
        "TESSERACT_CMD",
        "TESSDATA_PREFIX",
        "TEMP",
        "TMP",
        "LANG",
      ])
        if (process.env[key]) Object.assign(env, { [key]: process.env[key] });
      const child = spawn(
        process.env.OCR_PYTHON || "python",
        ["scripts/menu_ocr.py"],
        { env, timeout: 23000, stdio: ["pipe", "pipe", "ignore"] },
      );
      const fail = () =>
        reject(
          new Issue(
            "Could not scan. Check Python, Pillow and Tesseract or enter the menu manually.",
          ),
        );
      let out = "";
      child.stdout.on("data", (d) => (out += d));
      child.on("error", fail);
      child.on("close", (code) => {
        if (code) return fail();
        try {
          resolve(JSON.parse(out));
        } catch {
          fail();
        }
      });
      child.stdin.on("error", fail);
      child.stdin.end(Buffer.from(image, "base64"));
    });
  } finally {
    running = false;
  }
}
