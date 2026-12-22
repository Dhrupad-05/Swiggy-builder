import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
const resolve = createRequire(import.meta.url).resolve;
const target = "public/menu-ocr";
mkdirSync(target, { recursive: true });
function asset(pkg, path, filename = path.split("/").pop()) {
  const root = dirname(resolve(pkg + "/package.json"));
  copyFileSync(join(root, path), join(target, filename));
}
asset("tesseract.js", "dist/worker.min.js");
for (const variant of ["lstm", "simd-lstm"])
  asset("tesseract.js-core", "tesseract-core-" + variant + ".wasm.js");
asset("@tesseract.js-data/eng", "4.0.0_best_int/eng.traineddata.gz");
