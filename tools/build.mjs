import { cp, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
const output = path.join(root, "_site");
// Only this known build directory is replaced; source and local files are retained.
if (path.dirname(output) !== path.resolve(root))
  throw new Error("Invalid build destination");
await rm(output, { recursive: true, force: true });
await mkdir(output);
for (const entry of [
  "index.html",
  "styles.css",
  "src",
  "assets",
  "vendor",
  "licenses",
  "THIRD_PARTY_NOTICES.md",
  ".nojekyll",
])
  await cp(path.join(root, entry), path.join(output, entry), {
    recursive: true,
  });
console.log(
  "Static site built in _site. No runtime server or API configuration.",
);
