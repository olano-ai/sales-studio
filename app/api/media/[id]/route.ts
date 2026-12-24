import { z } from "zod";
import {
  context,
  record,
  bucket,
  checkOrigin,
  responseError,
  HttpError,
  now,
} from "@/lib/server";
export const dynamic = "force-dynamic";
const MAX_PART = 4 * 1024 * 1024;
type Part = {
  part: number;
  bytes: number;
  mime: string;
  object_key: string;
};
export async function PUT(
  request: Request,
  {
    params,
  }: {
    params: Promise<{
      id: string;
    }>;
  },
) {
  try {
    checkOrigin(request);
    const c = await context();
    const session = await record(c, (await params).id, "session");
    if (!session.consent)
      throw new HttpError(403, "Recording permission is required.");
    const url = new URL(request.url);
    const channel = z
      .enum(["video", "audio"])
      .parse(url.searchParams.get("channel") || "video");
    const part = z
      .number()
      .int()
      .min(0)
      .max(300)
      .parse(Number(url.searchParams.get("part")));
    const mime = (request.headers.get("Content-Type") || "").split(";")[0];
    if (
      ![
        "video/webm",
        "video/mp4",
        "audio/webm",
        "audio/mp4",
        "audio/mpeg",
        "audio/wav",
        "audio/ogg",
      ].includes(mime)
    )
      throw new HttpError(
        415,
        "Please upload an MP4, WebM, MP3, WAV, or Ogg recording.",
      );
    const old = await c.db
      .prepare(
        "SELECT bytes FROM media_parts WHERE session_id=? AND workspace_id=? AND channel=? AND part=?",
      )
      .bind(session.id, c.workspace.id, channel, part)
      .first();
    if (old) return Response.json({ saved: true, duplicate: true });
    if (session.status === "saved")
      throw new HttpError(409, "This recording is already saved.");
    const reader = request.body?.getReader();
    if (!reader) throw new HttpError(400, "No recording was received.");
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_PART) {
        await reader.cancel();
        throw new HttpError(413, "Upload this recording in smaller parts.");
      }
      chunks.push(value);
    }
    if (!length) throw new HttpError(400, "The recording part was empty.");
    const data = new Uint8Array(length);
    let off = 0;
    for (const chunk of chunks) {
      data.set(chunk, off);
      off += chunk.byteLength;
    }
    if (part === 0) {
      const ebml =
        data[0] === 0x1a &&
        data[1] === 0x45 &&
        data[2] === 0xdf &&
        data[3] === 0xa3;
      const ftyp = String.fromCharCode(...data.slice(4, 8)) === "ftyp";
      const riff = String.fromCharCode(...data.slice(0, 4)) === "RIFF";
      const ogg = String.fromCharCode(...data.slice(0, 4)) === "OggS";
      const mp3 =
        String.fromCharCode(...data.slice(0, 3)) === "ID3" ||
        (data[0] === 255 && (data[1] & 224) === 224);
      if (!ebml && !ftyp && !riff && !ogg && !mp3)
        throw new HttpError(
          415,
          "The file does not appear to be a supported recording.",
        );
    }
    const total = await c.db
      .prepare(
        "SELECT COALESCE(SUM(bytes),0) as total FROM media_parts WHERE session_id=?",
      )
      .bind(session.id)
      .first<{
        total: number;
      }>();
    if ((total?.total || 0) + length > 120 * 1024 * 1024)
      throw new HttpError(
        413,
        "This prototype supports up to 120MB per recording, including audio.",
      );
    const key = `${c.workspace.id}/${session.id}/${channel}/${part}`;
    await bucket().put(key, data, { httpMetadata: { contentType: mime } });
    await c.db
      .prepare(
        "INSERT OR IGNORE INTO media_parts (id,workspace_id,session_id,channel,part,bytes,mime,object_key) VALUES (?,?,?,?,?,?,?,?)",
      )
      .bind(
        `${session.id}_${channel}_${part}`,
        c.workspace.id,
        session.id,
        channel,
        part,
        length,
        mime,
        key,
      )
      .run();
    return Response.json(
      { saved: true, bytes: length },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof z.ZodError)
      return Response.json(
        { error: "Invalid recording upload." },
        { status: 422 },
      );
    return responseError(e);
  }
}
export async function GET(
  request: Request,
  {
    params,
  }: {
    params: Promise<{
      id: string;
    }>;
  },
) {
  try {
    const c = await context();
    const session = await record(c, (await params).id, "session");
    if (!session.consent)
      throw new HttpError(403, "Permission for this recording was withdrawn.");
    const channel =
      new URL(request.url).searchParams.get("channel") === "audio"
        ? "audio"
        : "video";
    const { results: parts } = await c.db
      .prepare(
        "SELECT part,bytes,mime,object_key FROM media_parts WHERE session_id=? AND workspace_id=? AND channel=? ORDER BY part",
      )
      .bind(session.id, c.workspace.id, channel)
      .all<Part>();
    if (!parts.length)
      throw new HttpError(404, "No recording is saved for this session.");
    const total = parts.reduce((s, p) => s + p.bytes, 0);
    let start = 0,
      end = total - 1;
    const range = request.headers.get("range");
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2]))
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${total}` },
        });
      if (match[1]) {
        start = Number(match[1]);
        if (match[2]) end = Math.min(Number(match[2]), total - 1);
      } else start = Math.max(0, total - Number(match[2]));
      if (start > end || start >= total)
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${total}` },
        });
    }
    const store = bucket();
    let cursor = 0;
    const spans = parts
      .map((p) => {
        const x = { ...p, offset: cursor };
        cursor += p.bytes;
        return x;
      })
      .filter((p) => p.offset <= end && p.offset + p.bytes > start);
    let index = 0;
    let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          while (!cancelled) {
            if (!reader) {
              const p = spans[index++];
              if (!p) {
                controller.close();
                return;
              }
              const offset = Math.max(0, start - p.offset),
                length = Math.min(
                  p.bytes - offset,
                  end - p.offset - offset + 1,
                );
              const object = await store.get(p.object_key, {
                range: { offset, length },
              });
              if (!object) throw new Error("Missing part");
              reader = object.body.getReader();
            }
            const value = await reader.read();
            if (value.done) {
              reader.releaseLock();
              reader = null;
              continue;
            }
            controller.enqueue(value.value);
            return;
          }
        } catch (e) {
          controller.error(e);
        }
      },
      async cancel() {
        cancelled = true;
        await reader?.cancel();
      },
    });
    const headers: Record<string, string> = {
      "Content-Type": parts[0].mime,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    };
    if (range) headers["Content-Range"] = `bytes ${start}-${end}/${total}`;
    return new Response(stream, { status: range ? 206 : 200, headers });
  } catch (e) {
    return responseError(e);
  }
}
