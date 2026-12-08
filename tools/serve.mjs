// Optional local preview for developers. GitHub Pages does not run this server.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".css": "text/css",
  ".txt": "text/plain",
};
createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const filename = path.resolve(
    root,
    "." +
      decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname),
  );
  if (
    !filename.startsWith(root) ||
    url.pathname.split("/").some((part) => part.startsWith("."))
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  try {
    if (!(await stat(filename)).isFile()) throw new Error();
    res.writeHead(200, {
      "Content-Type":
        types[path.extname(filename)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(await readFile(filename));
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(Number(process.env.PORT ?? 8021), "127.0.0.1", () =>
  console.log("Preview: http://127.0.0.1:" + (process.env.PORT ?? 8021)),
);
