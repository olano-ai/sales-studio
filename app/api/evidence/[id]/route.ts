import {
  context,
  record,
  updateRecord,
  bucket,
  checkOrigin,
  HttpError,
  responseError,
  id,
} from "@/lib/server";
export const dynamic = "force-dynamic";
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
    const c = await context(),
      task = await record(c, (await params).id, "task");
    if ((task.evidence || []).length >= 5)
      throw new HttpError(
        422,
        "You can attach up to five screenshots to a follow-up.",
      );
    const mime = request.headers.get("Content-Type") || "";
    if (!["image/png", "image/jpeg", "image/webp"].includes(mime))
      throw new HttpError(415, "Choose a PNG, JPEG, or WebP screenshot.");
    const r = request.body?.getReader();
    if (!r) throw new HttpError(400, "No screenshot was received.");
    let length = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const v = await r.read();
      if (v.done) break;
      length += v.value.length;
      if (length > 5 * 1024 * 1024) {
        await r.cancel();
        throw new HttpError(413, "Please use a screenshot smaller than 5MB.");
      }
      chunks.push(v.value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    chunks.forEach((x) => {
      bytes.set(x, offset);
      offset += x.length;
    });
    const valid =
      (bytes[0] === 137 &&
        bytes[1] === 80 &&
        bytes[2] === 78 &&
        bytes[3] === 71) ||
      (bytes[0] === 255 && bytes[1] === 216) ||
      (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...bytes.slice(8, 12)) === "WEBP");
    if (!valid)
      throw new HttpError(415, "This file does not appear to be an image.");
    const eid = id(),
      key = `${c.workspace.id}/evidence/${task.id}/${eid}`;
    await bucket().put(key, bytes, { httpMetadata: { contentType: mime } });
    try {
      await updateRecord(c, task, {
        evidence: [...(task.evidence || []), { id: eid, key, mime }],
      });
    } catch (e) {
      await bucket().delete(key);
      throw e;
    }
    return Response.json({ saved: true });
  } catch (e) {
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
    const c = await context(),
      task = await record(c, (await params).id, "task");
    const eid = new URL(request.url).searchParams.get("file");
    const evidence = (task.evidence || []).find((e: any) => e.id === eid);
    if (!evidence)
      throw new HttpError(404, "This screenshot is not available.");
    const object = await bucket().get(evidence.key);
    if (!object) throw new HttpError(404, "This screenshot is not available.");
    return new Response(object.body, {
      headers: {
        "Content-Type": evidence.mime,
        "Content-Length": String(object.size),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return responseError(e);
  }
}
