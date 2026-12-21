const COOKIE_NAME = "cl_admin_session";

export function normalizarTexto(str) {
  return (str || "")
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

function toBase64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(b64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacSign(secret, payload) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return toBase64Url(new Uint8Array(sig));
}

export async function criarCookieSessao(secret, email) {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 12; // 12h
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify({ email, exp })));
  const sig = await hmacSign(secret, payload);
  const token = `${payload}.${sig}`;
  return `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${60 * 60 * 12}`;
}

export function cookieLogout() {
  return `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

export function lerCookie(request, nome = COOKIE_NAME) {
  const cookieHeader = request.headers.get("Cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === nome) return part.slice(idx + 1).trim();
  }
  return "";
}

export async function verificarSessaoAdmin(request, env) {
  const secret = env.SESSION_SECRET;
  if (!secret) return null;
  const token = lerCookie(request, COOKIE_NAME);
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;

  const esperado = await hmacSign(secret, payload);
  if (sig.length !== esperado.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ esperado.charCodeAt(i);
  if (diff !== 0) return null;

  try {
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    if (env.ADMIN_EMAIL && data.email !== env.ADMIN_EMAIL.trim().toLowerCase()) return null;
    return data;
  } catch {
    return null;
  }
}

export function obterIpCliente(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export async function checarRateLimit(db, chave, tipo, maxTentativas, janelaSegundos, bloqueioSegundos = 0) {
  const agora = Math.floor(Date.now() / 1000);
  const row = await db
    .prepare("SELECT contador, janela_inicio, bloqueado_ate FROM rate_limits WHERE chave = ?")
    .bind(chave)
    .first();

  if (row && row.bloqueado_ate > agora) {
    return { permitido: false, retryAfter: row.bloqueado_ate - agora };
  }

  if (!row || agora - row.janela_inicio >= janelaSegundos) {
    await db
      .prepare(
        `INSERT INTO rate_limits (chave, tipo, contador, janela_inicio, bloqueado_ate)
         VALUES (?, ?, 1, ?, 0)
         ON CONFLICT(chave) DO UPDATE SET tipo = excluded.tipo, contador = 1, janela_inicio = excluded.janela_inicio, bloqueado_ate = 0`
      )
      .bind(chave, tipo, agora)
      .run();
    return { permitido: true };
  }

  const novoContador = row.contador + 1;
  const bloqueadoAte = novoContador > maxTentativas && bloqueioSegundos > 0 ? agora + bloqueioSegundos : 0;

  await db
    .prepare("UPDATE rate_limits SET contador = ?, bloqueado_ate = ? WHERE chave = ?")
    .bind(novoContador, bloqueadoAte, chave)
    .run();

  if (novoContador > maxTentativas) {
    return { permitido: false, retryAfter: bloqueioSegundos || janelaSegundos };
  }
  return { permitido: true };
}
