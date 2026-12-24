import { readdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
let paths = [
  "/",
  ...readdirSync("dist", { recursive: true })
    .filter((f) => f !== "assets" && f !== "sw.js")
    .map((f) => "/" + f.replaceAll("\\", "/")),
];
let hash = createHash("sha256");
for (const f of paths.slice(1)) hash.update(readFileSync("dist" + f));
writeFileSync(
  "dist/sw.js",
  'const cache="immersion-' +
    hash.digest("hex").slice(0, 16) +
    '", paths=' +
    JSON.stringify(paths) +
    ";\n" +
    readFileSync("public/sw.js", "utf8"),
);
