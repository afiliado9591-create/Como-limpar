import {
  checarRateLimit,
  criarCookieSessao,
  jsonResponse,
  obterIpCliente
} from "../../_lib/auth.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const email = (body?.email || "").toString().trim().toLowerCase();
  const password = (body?.password || "").toString();

  const esperadoEmail = (env.ADMIN_EMAIL || "").trim().toLowerCase();
  const esperadoSenha = (env.ADMIN_PASSWORD || "").toString();
  const secret = env.SESSION_SECRET || "";

  if (!esperadoEmail || !esperadoSenha || !secret) {
    return jsonResponse({ error: "Configuração de autenticação incompleta no servidor." }, 500);
  }

  const ip = obterIpCliente(request);
  const limite = await checarRateLimit(
    env.DB,
    `login:${ip}`,
    "login",
    5,
    900,
    900
  );

  if (!limite.permitido) {
    return jsonResponse(
      { error: "Muitas tentativas de login. Tenta novamente em alguns minutos." },
      429,
      { "Retry-After": String(limite.retryAfter || 900) }
    );
  }

  const emailOk = email === esperadoEmail;
  let senhaOk = password.length === esperadoSenha.length;
  let diff = 0;
  for (let i = 0; i < Math.max(password.length, esperadoSenha.length); i++) {
    const a = i < password.length ? password.charCodeAt(i) : 0;
    const b = i < esperadoSenha.length ? esperadoSenha.charCodeAt(i) : 0;
    diff |= a ^ b;
  }
  senhaOk = senhaOk && diff === 0;

  if (!emailOk || !senhaOk) {
    return jsonResponse({ error: "E-mail ou senha inválidos." }, 401);
  }

  const cookie = await criarCookieSessao(secret, esperadoEmail);
  return jsonResponse({ ok: true }, 200, { "Set-Cookie": cookie });
}
