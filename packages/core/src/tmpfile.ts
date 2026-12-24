import { createWriteStream, createReadStream, promises as fs } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { randomUUID } from "crypto";
import { pipeline } from "stream/promises";
import type { Readable } from "stream";

/** Saves a stream to a temp file so uploaders that need the byte size up front can stream it again. Call cleanup() when done. */
export async function toTempFile(src: Readable) {
  const path = join(tmpdir(), `sp-${randomUUID()}`);
  await pipeline(src, createWriteStream(path));
  const size = (await fs.stat(path)).size;
  return { path, size, stream: () => createReadStream(path), cleanup: () => fs.unlink(path).catch(() => {}) };
}
