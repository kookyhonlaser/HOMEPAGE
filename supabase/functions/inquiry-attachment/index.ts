import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const adminId = Deno.env.get("INQUIRY_ADMIN_ID") ||
  "3be6094d-994e-4f8a-95db-7eb0cf602e32";
const db = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const bucket = "inquiry-attachments";
const maxBytes = 5 * 1024 * 1024;
const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

function cors(req: Request): Headers {
  const origin = req.headers.get("origin") || "";
  const allowed = /^https:\/\/(www\.)?kooky\.co\.kr$/.test(origin) ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return new Headers({
    ...(allowed ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Cache-Control": "no-store",
  });
}

function json(req: Request, status: number, body: unknown): Response {
  const headers = cors(req);
  headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify(body), { status, headers });
}

async function clientHash(req: Request): Promise<string> {
  const ip = (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const hash = await crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode(serviceKey + ":" + ip),
  );
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}

function matchesSignature(type: string, bytes: Uint8Array): boolean {
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v);
  if (type === "application/pdf") return [37, 80, 68, 70, 45].every((v, i) => bytes[i] === v);
  return false;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== "POST") return json(req, 405, { error: "Method not allowed" });
  const origin = req.headers.get("origin");
  if (origin && !cors(req).has("Access-Control-Allow-Origin")) {
    return json(req, 403, { error: "허용되지 않은 요청입니다." });
  }
  try {
    if ((Number(req.headers.get("content-length")) || 0) > maxBytes + 65536) {
      return json(req, 413, { error: "파일은 5MB 이하여야 합니다." });
    }
    if ((req.headers.get("content-type") || "").includes("application/json")) {
      const body = await req.json();
      if (body.action === "available") {
        const { error } = await db.from("inquiry_attachment_files").select("inquiry_code", { head: true }).limit(1);
        return json(req, 200, { available: !error });
      }
      if (!["info", "download", "scan"].includes(body.action) || typeof body.code !== "string" ||
        !body.code || body.code.length > 80) {
        return json(req, 400, { error: "잘못된 요청입니다." });
      }
      const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: userData, error: userError } = await db.auth.getUser(token);
      if (userError || userData.user?.id !== adminId) {
        return json(req, 403, { error: "관리자 권한이 필요합니다." });
      }
      const viewer = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: 'Bearer ' + token } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const state = await viewer.rpc('kh_scan_state', { p_code: body.code });
      if (state.error) return json(req, 403, { error: '관리자 인증을 확인하세요.' });
      if (body.action === 'download' && state.data !== 'checked') {
        return json(req, 403, { error: '검사를 통과한 파일만 다운로드할 수 있습니다.' });
      }
      const { data: file, error: lookupError } = await db.from("inquiry_attachment_files")
        .select("object_path, original_name").eq("inquiry_code", body.code).maybeSingle();
      if (lookupError) throw lookupError;
      if (!file) return json(req, 200, { found: false });
      if (body.action === "info") return json(req, 200, { found: true, name: file.original_name });
      const { data: signed, error: signedError } = await db.storage.from(bucket)
        .createSignedUrl(file.object_path, 60, { download: file.original_name });
      if (signedError) throw signedError;
      return json(req, 200, { found: true, url: signed.signedUrl, name: file.original_name });
    }

    const { data: allowed, error: limitError } = await db.rpc(
      "consume_inquiry_attachment_attempt", { p_client_hash: await clientHash(req) },
    );
    if (limitError) throw limitError;
    if (!allowed) return json(req, 429, { error: "잠시 후 다시 시도해 주세요." });

    const form = await req.formData();
    const file = form.get("file");
    const code = String(form.get("code") || "").trim();
    const password = String(form.get("password") || "");
    if (!(file instanceof File) || !extensions[file.type] || file.size < 1 ||
      file.size > maxBytes || !code || code.length > 80 || !password || password.length > 256) {
      return json(req, 400, { error: "첨부 파일 또는 접수 정보를 확인해 주세요." });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!matchesSignature(file.type, bytes)) {
      return json(req, 400, { error: "파일 형식을 확인해 주세요." });
    }
    const { data: checked, error: checkError } = await db.rpc("check_inquiry_reply", {
      p_public_code: code,
      p_customer_password: password,
    });
    const inquiry = Array.isArray(checked) ? checked[0] : checked;
    if (checkError || !inquiry || inquiry.public_code !== code) {
      return json(req, 403, { error: "접수 정보를 확인할 수 없습니다." });
    }
    const { data: existing, error: existingError } = await db.from("inquiry_attachment_files")
      .select("inquiry_code").eq("inquiry_code", code).maybeSingle();
    if (existingError) throw existingError;
    if (existing) return json(req, 200, { ok: true });
    const path = crypto.randomUUID() + "." + extensions[file.type];
    const { error: uploadError } = await db.storage.from(bucket).upload(path, bytes, {
      contentType: file.type, upsert: false,
    });
    if (uploadError) throw uploadError;
    const name = file.name.replace(/[\u0000-\u001f\u007f/\\]/g, "_").slice(0, 180) || path;
    const { error: insertError } = await db.from("inquiry_attachment_files").insert({
      inquiry_code: code, object_path: path, original_name: name,
      content_type: file.type, byte_size: file.size,
    });
    if (insertError) {
      await db.storage.from(bucket).remove([path]);
      if (insertError.code === "23505") return json(req, 409, { error: "첨부 파일이 이미 저장되었습니다." });
      throw insertError;
    }
    return json(req, 200, { ok: true });
  } catch (_) {
    return json(req, 500, { error: "첨부 파일 처리 중 오류가 발생했습니다." });
  }
});
