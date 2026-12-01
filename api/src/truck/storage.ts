// D1 single-row storage (fallback without a Durable Object binding).
import { HttpError } from "../schema";
import { isPublicationJpeg } from "../meta-content";
import { CUSTOMER_ACTIONS, MAX_PHOTO, MEDIA_CACHE, PHOTO_CHUNKS_PER_QUERY, PHOTO_CHUNK_BYTES, READ_ONLY_ACTIONS, record, text, type ActionResult, type Payload, type TruckEnv, type TruckState } from "./core";
import { seedTruckState } from "./seed";
import { applyTruckAction, normalizeTruckState } from "./reducer";
import { checkCoupon, publicView, subscriptionFrom, trackedOrderIds } from "./public-view";
export interface WorkspaceRow { state_json: string; revision: number }
export type TruckDB = Pick<D1Database, "withSession">;
export async function readTruckState(db: TruckDB, now: string): Promise<TruckState> {
  const session = db.withSession("first-primary");
  let row = await session.prepare("SELECT state_json, revision FROM truck_workspace WHERE id = 1").first<WorkspaceRow>();
  if (!row) {
    const seed = seedTruckState(now);
    await session.prepare("INSERT OR IGNORE INTO truck_workspace (id, state_json, revision, updated_at) VALUES (1, ?, ?, ?)").bind(JSON.stringify(seed), seed.revision, now).run();
    row = await session.prepare("SELECT state_json, revision FROM truck_workspace WHERE id = 1").first<WorkspaceRow>();
  }
  if (!row) throw new HttpError("工作台資料尚未準備完成，請稍後重試。", 503);
  const state = normalizeTruckState(JSON.parse(row.state_json) as TruckState, now);
  state.revision = row.revision;
  return state;
}

/** Re-read and replay a pure transition on CAS conflict; never overwrite another order. */
export async function mutateTruckState(db: TruckDB, type: string, payload: unknown, now = new Date().toISOString()): Promise<ActionResult> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const before = await readTruckState(db, now);
    const next = applyTruckAction(before, type, payload, now);
    if (next.noop) return next;
    const saved = await db.withSession("first-primary").prepare("UPDATE truck_workspace SET state_json = ?, revision = ?, updated_at = ? WHERE id = 1 AND revision = ?")
      .bind(JSON.stringify(next.state), next.state.revision, now, before.revision).run();
    if (saved.meta.changes === 1) return next;
    // Randomised back-off spreads competing writers instead of retrying in lockstep.
    await new Promise(resolve => setTimeout(resolve, 15 + Math.random() * 40 * (attempt + 1)));
  }
  throw new HttpError("同時有其他操作正在儲存，請稍後重試。", 409);
}

/** Storage behind the HTTP contract: the Durable Object in production, the D1 row as a fallback. */
export interface TruckStore {
  read(): Promise<TruckState> | TruckState;
  mutate(type: string, payload: unknown, idempotencyKey: string | null): Promise<ActionResult> | ActionResult;
}
export function d1TruckStore(db: TruckDB): TruckStore {
  return { read: () => readTruckState(db, new Date().toISOString()), mutate: (type, payload) => mutateTruckState(db, type, payload) };
}
export const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,100}$/;

/**
 * GET  /api/truck/state            full merchant state
 * GET  /api/truck/public           customer view (?order=&member=)
 * POST /api/truck/actions          any workspace action
 * POST /api/truck/public/actions   customer actions only
 * GETs accept ?since=<revision> and answer 204 when nothing changed.
 */
export async function serveTruckApi(request: Request, store: TruckStore, options: { realtimeUrl?: string | null } = {}): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  try {
    const isPublic = path === "/api/truck/public" || path === "/api/truck/public/actions";
    if (request.method === "GET" && (path === "/api/truck/state" || path === "/api/truck/public")) {
      const state = await store.read();
      const since = url.searchParams.get("since");
      if (since !== null && Number(since) === state.revision) return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
      const body: Record<string, unknown> = { success: true, state: isPublic ? publicView(state, subscriptionFrom(url)) : state };
      if (options.realtimeUrl) body.realtime = options.realtimeUrl;
      return json(body);
    }
    if (request.method === "POST" && (path === "/api/truck/actions" || path === "/api/truck/public/actions")) {
      let payload: Payload;
      try { payload = record(JSON.parse(new TextDecoder().decode(await bodyBytes(request, 128 * 1024)))); } catch (error) { if (error instanceof HttpError) throw error; throw new HttpError("操作資料不是有效的 JSON。", 400); }
      const type = text(payload.type, "操作類型", 60);
      if (isPublic && !CUSTOMER_ACTIONS.has(type)) throw new HttpError("顧客頁面無法執行這項操作。", 403);
      if (READ_ONLY_ACTIONS.has(type)) return json({ success: true, result: checkCoupon(await store.read(), payload.payload) });
      const key = request.headers.get("idempotency-key");
      const outcome = await store.mutate(type, payload.payload, key && IDEMPOTENCY_KEY.test(key) ? key : null);
      if (!isPublic) return json({ success: true, state: outcome.state, result: outcome.result });
      const ids = subscriptionFrom(url);
      const orderId = record(outcome.result.order).id;
      const memberId = record(outcome.result.member).id;
      const tracked = typeof orderId === "string" ? [orderId, ...trackedOrderIds(ids.order)].join(",") : ids.order;
      const view = publicView(outcome.state, { order: tracked, member: typeof memberId === "string" ? memberId : ids.member });
      return json({ success: true, state: view, result: outcome.result });
    }
    return json({ success: false, error: "找不到工作台 API。" }, 404);
  } catch (error) {
    return errorResponse(error, path);
  }
}

export function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}
export function errorResponse(error: unknown, path: string): Response {
  if (error instanceof HttpError) return json({ success: false, error: error.message }, error.status);
  console.error(JSON.stringify({ event: "truck.error", path, message: error instanceof Error ? error.message : String(error) }));
  return json({ success: false, error: "工作台暫時無法儲存，請稍後重試。" }, 500);
}
export async function bodyBytes(request: Request, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > limit) throw new HttpError("上傳資料超過大小限制。", 413);
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const chunk = await reader.read(); if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) { await reader.cancel(); throw new HttpError("上傳資料超過大小限制。", 413); }
      chunks.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let position = 0;
  for (const chunk of chunks) { bytes.set(chunk, position); position += chunk.length; }
  return bytes;
}
export async function uploadForm(request: Request, contentType: string): Promise<FormData> {
  const limit = MAX_PHOTO + 65536;
  const declared = request.headers.get("content-length");
  try {
    if (declared !== null && Number.isFinite(Number(declared))) {
      // The runtime enforces the declared length, so the body can be parsed in place (one copy instead of two).
      if (Number(declared) > limit) throw new HttpError("上傳資料超過大小限制。", 413);
      return await request.formData();
    }
    return await new Response(await bodyBytes(request, limit), { headers: { "content-type": contentType } }).formData();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError("圖片上傳格式不正確。", 400);
  }
}
export async function uploadPhoto(request: Request, env: TruckEnv): Promise<Response> {
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) throw new HttpError("請使用表單上傳圖片。", 400);
  const form = await uploadForm(request, contentType);
  const file = form.get("file");
  if (!file || typeof file === "string" || !file.size) throw new HttpError("請選擇圖片檔案。", 400);
  if (file.size > MAX_PHOTO) throw new HttpError("圖片大小不能超過 5 MB。", 413);
  const allowed: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const extension = allowed[file.type];
  if (!extension) throw new HttpError("僅支援 JPEG、PNG 或 WebP 圖片。", 400);
  const photo = new Uint8Array(await file.arrayBuffer());
  const png = photo.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => photo[index] === byte);
  const jpeg = photo.length >= 3 && photo[0] === 255 && photo[1] === 216 && photo[2] === 255;
  const webp = photo.length >= 12 && new TextDecoder().decode(photo.slice(0, 4)) === "RIFF" && new TextDecoder().decode(photo.slice(8, 12)) === "WEBP";
  if (!(file.type === "image/png" && png || file.type === "image/jpeg" && jpeg || file.type === "image/webp" && webp)) throw new HttpError("圖片內容與檔案格式不符。", 400);
  if (new URL(request.url).searchParams.get("publish") === "1" && (file.type !== "image/jpeg" || !isPublicationJpeg(photo))) {
    throw new HttpError("發布版本需使用 1080 × 1080 的 JPEG。", 400);
  }
  const key = `${crypto.randomUUID()}.${extension}`;
  const createdAt = new Date().toISOString();
  if (env.BUCKET) {
    await env.BUCKET.put(`truck-media/${key}`, photo, { httpMetadata: { contentType: file.type }, customMetadata: { createdAt } });
  } else {
    const chunkCount = Math.ceil(photo.byteLength / PHOTO_CHUNK_BYTES);
    const statements = [env.DB.prepare("INSERT INTO truck_media (id, content_type, size, chunk_count, created_at) VALUES (?, ?, ?, ?, ?)").bind(key, file.type, photo.byteLength, chunkCount, createdAt)];
    for (let index = 0; index < chunkCount; index++) {
      const body = photo.slice(index * PHOTO_CHUNK_BYTES, (index + 1) * PHOTO_CHUNK_BYTES);
      statements.push(env.DB.prepare("INSERT INTO truck_media_chunks (media_id, chunk_index, body) VALUES (?, ?, ?)").bind(key, index, body.buffer));
    }
    // D1 batches are transactional: readers never see a partial uploaded image.
    await env.DB.batch(statements);
  }
  return json({ success: true, url: `/api/truck/media/${key}` });
}

export async function d1Photo(env: TruckEnv, key: string): Promise<Response> {
  const session = env.DB.withSession("first-primary");
  const media = await session.prepare("SELECT content_type, size, chunk_count, created_at FROM truck_media WHERE id = ?").bind(key)
    .first<{ content_type: string; size: number; chunk_count: number; created_at: string }>();
  if (!media) throw new HttpError("找不到圖片。", 404);
  let next = 0;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (next >= media.chunk_count) { controller.close(); return; }
        const end = Math.min(next + PHOTO_CHUNKS_PER_QUERY, media.chunk_count);
        const rows = await session.prepare("SELECT chunk_index, body FROM truck_media_chunks WHERE media_id = ? AND chunk_index >= ? AND chunk_index < ? ORDER BY chunk_index")
          .bind(key, next, end).all<{ chunk_index: number; body: number[] | ArrayBuffer }>();
        if (rows.results.length !== end - next) throw new Error("Stored image chunk is missing.");
        for (const row of rows.results) controller.enqueue(new Uint8Array(row.body));
        next = end;
      } catch (error) { controller.error(error); }
    }
  });
  return new Response(stream, { headers: {
    "content-type": media.content_type, "content-length": String(media.size),
    "cache-control": MEDIA_CACHE, "x-content-type-options": "nosniff",
    etag: `"d1-${key}"`, "last-modified": new Date(media.created_at).toUTCString()
  } });
}

/** Reads an uploaded photo into memory (OCR input). */
export async function readTruckMedia(env: TruckEnv, url: string): Promise<{ bytes: Uint8Array; contentType: string }> {
  const key = url.match(/^\/api\/truck\/media\/([a-f0-9-]{36}\.(?:jpg|png|webp))$/)?.[1];
  if (!key) throw new HttpError("請先上傳圖片。", 400);
  if (env.BUCKET) {
    const object = await env.BUCKET.get(`truck-media/${key}`);
    if (object) return { bytes: new Uint8Array(await object.arrayBuffer()), contentType: object.httpMetadata?.contentType || "image/jpeg" };
  }
  const response = await d1Photo(env, key);
  return { bytes: new Uint8Array(await response.arrayBuffer()), contentType: response.headers.get("content-type") || "image/jpeg" };
}

/** Photo upload and download stay in the stateless Worker; returns null for any other path. */
export async function handleTruckMedia(request: Request, env: TruckEnv): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  const isPhoto = path === "/api/truck/photo";
  const isMedia = path.startsWith("/api/truck/media/");
  if (!isPhoto && !isMedia) return null;
  try {
    if (isPhoto && request.method === "POST") return await uploadPhoto(request, env);
    if (isMedia && request.method === "GET") {
      const key = path.slice("/api/truck/media/".length);
      if (!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(key)) throw new HttpError("找不到圖片。", 404);
      if (env.BUCKET) {
        const object = await env.BUCKET.get(`truck-media/${key}`, { onlyIf: request.headers });
        if (!object) throw new HttpError("找不到圖片。", 404);
        const headers = new Headers({ "cache-control": MEDIA_CACHE, "x-content-type-options": "nosniff" });
        object.writeHttpMetadata(headers); headers.set("etag", object.httpEtag);
        if (!("body" in object)) return new Response(null, { status: 304, headers });
        return new Response(object.body, { headers });
      }
      // Keys are random and never rewritten, so a matching validator is always still current.
      const etag = `"d1-${key}"`;
      if ((request.headers.get("if-none-match") || "").split(",").some(value => value.trim().replace(/^W\//, "") === etag)) {
        return new Response(null, { status: 304, headers: { etag, "cache-control": MEDIA_CACHE } });
      }
      return await d1Photo(env, key);
    }
    return json({ success: false, error: "找不到工作台 API。" }, 404);
  } catch (error) {
    return errorResponse(error, path);
  }
}

/** D1-only fallback (no Durable Object binding): same HTTP contract, without realtime or idempotency. */
export async function handleTruckRequest(request: Request, env: TruckEnv): Promise<Response> {
  return await handleTruckMedia(request, env) ?? await serveTruckApi(request, d1TruckStore(env.DB));
}

export const MEDIA_REFERENCE = /\/api\/truck\/media\/([a-f0-9-]{36}\.(?:jpg|png|webp))/g;
export function referencedMediaKeys(state: TruckState): Set<string> {
  return new Set([...JSON.stringify(state).matchAll(MEDIA_REFERENCE)].map(match => match[1] as string));
}
/**
 * Removes uploads that are over a day old and referenced by no workspace (every truck's keys are passed in).
 * Bounded per run (20 D1 images = 40 statements) to stay under the Free plan's per-invocation query limit.
 */
export async function cleanupTruckMedia(env: TruckEnv, keep: Set<string> | TruckState, now = Date.now()): Promise<number> {
  const referenced = keep instanceof Set ? keep : referencedMediaKeys(keep);
  const cutoff = new Date(now - 86400000);
  let removed = 0;
  if (env.BUCKET) {
    const listed = await env.BUCKET.list({ prefix: "truck-media/", limit: 500 });
    const stale = listed.objects.filter(object => object.uploaded < cutoff && !referenced.has(object.key.slice("truck-media/".length))).map(object => object.key);
    if (stale.length) await env.BUCKET.delete(stale);
    removed += stale.length;
  }
  try {
    const rows = await env.DB.prepare("SELECT id FROM truck_media WHERE created_at < ? ORDER BY created_at LIMIT 200").bind(cutoff.toISOString()).all<{ id: string }>();
    const stale = rows.results.map(row => row.id).filter(id => !referenced.has(id)).slice(0, 20);
    if (stale.length) {
      await env.DB.batch(stale.flatMap(id => [
        env.DB.prepare("DELETE FROM truck_media_chunks WHERE media_id = ?").bind(id),
        env.DB.prepare("DELETE FROM truck_media WHERE id = ?").bind(id)
      ]));
    }
    removed += stale.length;
  } catch (error) {
    // truck_media only exists where migration 0004 ran (D1-backed photo storage).
    if (!(error instanceof Error && /no such table/i.test(error.message))) throw error;
  }
  return removed;
}
