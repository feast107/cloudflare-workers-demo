import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const distDir = path.join(root, "dist");

await rm(distDir, { recursive: true, force: true });
await mkdir(distDir, { recursive: true });
await cp(publicDir, distDir, { recursive: true });

const buildInfo = {
  builtAt: new Date().toISOString(),
  commit: process.env.WORKERS_CI_COMMIT_SHA ?? "local",
  branch: process.env.WORKERS_CI_BRANCH ?? "local",
};
await writeFile(
  path.join(distDir, "build-info.json"),
  `${JSON.stringify(buildInfo, null, 2)}\n`,
  "utf8"
);

console.log(`Built static assets into ${distDir}`);
