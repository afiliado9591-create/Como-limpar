import { checarRateLimit, jsonResponse, normalizarTexto, obterIpCliente } from "../_lib/auth.js";

export async function onRequestPost(context) {
  const { request, env } = context;

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const pergunta = (body?.pergunta || "").toString().trim();
  const perguntaNorm = normalizarTexto(pergunta);

  if (!pergunta || pergunta.length < 3 || pergunta.length > 240 || !perguntaNorm) {
    return jsonResponse({ error: "Pergunta inválida." }, 400);
  }

  const ip = obterIpCliente(request);
  const limite = await checarRateLimit(
    env.DB,
    `pendente:${ip}`,
    "pendente",
    10,
    3600,
    0
  );

  if (!limite.permitido) {
    return jsonResponse(
      { error: "Muitas perguntas enviadas. Tenta novamente mais tarde." },
      429,
      { "Retry-After": String(limite.retryAfter || 60) }
    );
  }

  const agora = new Date().toISOString();
  const existente = await env.DB
    .prepare("SELECT id, quantidade FROM pendentes WHERE pergunta_norm = ?")
    .bind(perguntaNorm)
    .first();

  if (existente) {
    const novaQtd = (existente.quantidade || 1) + 1;
    await env.DB
      .prepare("UPDATE pendentes SET quantidade = ?, atualizado_em = ? WHERE id = ?")
      .bind(novaQtd, agora, existente.id)
      .run();

    return jsonResponse({ ok: true, id: existente.id, quantidade: novaQtd, deduplicado: true });
  }

  const res = await env.DB
    .prepare(
      `INSERT INTO pendentes (pergunta, pergunta_norm, quantidade, status, criado_em, atualizado_em)
       VALUES (?, ?, 1, 'pendente', ?, ?)`
    )
    .bind(pergunta, perguntaNorm, agora, agora)
    .run();

  return jsonResponse(
    { ok: true, id: res.meta?.last_row_id, quantidade: 1, deduplicado: false },
    201
  );
}
