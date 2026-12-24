// The application's file storage, in a folder on disk.
//
// Sales Studio stores recordings and screenshots through Cloudflare's R2 API.
// This class provides the part of that API the application uses (put, get
// with an optional byte range, delete) on top of a directory, so the same
// route handlers run unchanged on a plain server. The application keeps each
// file's content type in its database, so nothing but the bytes is stored.
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

type Range = { offset?: number; length?: number; suffix?: number };
type Body =
  | ArrayBuffer
  | ArrayBufferView
  | string
  | Blob
  | ReadableStream<Uint8Array>
  | null;

export class DiskBucket {
  private readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  /**
   * Maps an object key such as `ws_1/evidence/task_2/abc` to a file below the
   * root. Keys are built by the server from its own ids, but a key is still
   * refused if any part of it could step outside the root.
   */
  private file(key: string) {
    const parts = key.split("/");
    if (
      !key ||
      key.length > 1024 ||
      parts.some((p) => !p || p === "." || p === ".." || /[\\\0]/.test(p))
    )
      throw new Error("Invalid object key.");
    const target = path.join(this.root, ...parts.map(encodeURIComponent));
    if (!target.startsWith(this.root + path.sep))
      throw new Error("Invalid object key.");
    return target;
  }

  async put(key: string, value: Body) {
    const target = this.file(key);
    await mkdir(path.dirname(target), { recursive: true });
    // Write beside the target and rename, so a reader never sees half a file
    // and a crash never leaves one under the real name.
    const partial = `${target}.${randomUUID()}.partial`;
    try {
      await writeFile(partial, await bytes(value));
      await rename(partial, target);
    } catch (error) {
      await rm(partial, { force: true });
      throw error;
    }
    return { key, size: (await stat(target)).size };
  }

  async get(key: string, options?: { range?: Range }) {
    const target = this.file(key);
    const info = await stat(target).catch(() => null);
    if (!info?.isFile()) return null;
    const size = info.size;
    const range = options?.range;
    let offset = 0,
      length = size;
    if (range?.suffix !== undefined) {
      length = Math.min(Math.max(range.suffix, 0), size);
      offset = size - length;
    } else if (range) {
      offset = Math.min(Math.max(range.offset ?? 0, 0), size);
      length = Math.min(
        Math.max(range.length ?? size - offset, 0),
        size - offset,
      );
    }
    const read = async () => {
      if (!length) return new Uint8Array(0);
      if (offset === 0 && length === size) return readFile(target);
      const chunks: Buffer[] = [];
      for await (const chunk of createReadStream(target, {
        start: offset,
        end: offset + length - 1,
      }))
        chunks.push(chunk as Buffer);
      return Buffer.concat(chunks);
    };
    return {
      key,
      size,
      uploaded: info.mtime,
      range: { offset, length },
      httpMetadata: {},
      // Opened only when asked for, so a caller that reads the object another
      // way does not leave a file handle behind.
      get body() {
        if (!length)
          return new ReadableStream<Uint8Array>({ start: (c) => c.close() });
        return Readable.toWeb(
          createReadStream(target, { start: offset, end: offset + length - 1 }),
        ) as unknown as ReadableStream<Uint8Array>;
      },
      async arrayBuffer() {
        const data = await read();
        return data.buffer.slice(
          data.byteOffset,
          data.byteOffset + data.byteLength,
        ) as ArrayBuffer;
      },
      async text() {
        return Buffer.from(await read()).toString("utf8");
      },
    };
  }

  async delete(keys: string | string[]) {
    for (const key of Array.isArray(keys) ? keys : [keys])
      await rm(this.file(key), { force: true });
  }
}

async function bytes(value: Body): Promise<Uint8Array | string> {
  if (value === null) return new Uint8Array(0);
  if (typeof value === "string") return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value))
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  if (value instanceof Blob) return new Uint8Array(await value.arrayBuffer());
  return new Uint8Array(await new Response(value).arrayBuffer());
}
