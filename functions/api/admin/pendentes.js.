import { jsonResponse, normalizarTexto, verificarSessaoAdmin } from "../../_lib/auth.js";

export async function onRequestGet(context) {
  const sessao = await verificarSessaoAdmin(context.request, context.env);
  if (!sessao) return jsonResponse({ error: "Não autorizado." }, 401);

  const { results } = await context.env.DB
    .prepare(
      `SELECT id, pergunta, pergunta_norm, quantidade, status, criado_em, atualizado_em
       FROM pendentes
       ORDER BY quantidade DESC, atualizado_em DESC`
    )
    .all();

  return jsonResponse({ items: results || [] });
}

export async function onRequestPost(context) {
  const sessao = await verificarSessaoAdmin(context.request, context.env);
  if (!sessao) return jsonResponse({ error: "Não autorizado." }, 401);

  let body;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const id = Number(body?.id);
  const titulo = (body?.titulo || "").toString().trim();
  const respostaVoz = (body?.resposta_voz || "").toString().trim();

  if (!id || !titulo || !respostaVoz) {
    return jsonResponse({ error: "Campos obrigatórios em falta." }, 400);
  }

  const agora = new Date().toISOString();
  const superficie = (body?.superficie || "").toString().trim();
  const sujeira = (body?.sujeira || "").toString().trim();
  const naoFazer = (body?.nao_fazer || "").toString().trim();
  const sinonimos = (body?.sinonimos || normalizarTexto(titulo)).toString().trim();

  const res = await context.env.DB
    .prepare(
      `INSERT INTO respostas (titulo, superficie, sujeira, resposta_voz, nao_fazer, sinonimos, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(titulo, superficie, sujeira, respostaVoz, naoFazer, sinonimos, agora)
    .run();

  await context.env.DB
    .prepare("DELETE FROM pendentes WHERE id = ?")
    .bind(id)
    .run();

  return jsonResponse({ ok: true, resposta_id: res.meta?.last_row_id });
}

export async function onRequestDelete(context) {
  const sessao = await verificarSessaoAdmin(context.request, context.env);
  if (!sessao) return jsonResponse({ error: "Não autorizado." }, 401);

  let body;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ error: "JSON inválido." }, 400);
  }

  const ids = Array.isArray(body?.ids)
    ? body.ids.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0)
    : [];

  if (!ids.length) {
    return jsonResponse({ error: "Nenhum ID válido informado." }, 400);
  }

  const placeholders = ids.map(() => "?").join(",");
  await context.env.DB
    .prepare(`DELETE FROM pendentes WHERE id IN (${placeholders})`)
    .bind(...ids)
    .run();

  return jsonResponse({ ok: true, removidos: ids.length });
}
