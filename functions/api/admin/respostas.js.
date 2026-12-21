import { jsonResponse, verificarSessaoAdmin } from "../../_lib/auth.js";

async function sincronizarProdutos(db, respostaId, produtoIds) {
  await db
    .prepare("DELETE FROM resposta_produtos WHERE resposta_id = ?")
    .bind(respostaId)
    .run();

  const ids = Array.isArray(produtoIds)
    ? [...new Set(produtoIds.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))]
    : [];

  for (let i = 0; i < ids.length; i++) {
    await db
      .prepare(
        `INSERT INTO resposta_produtos (resposta_id, produto_id, ordem)
         VALUES (?, ?, ?)`
      )
      .bind(respostaId, ids[i], i)
      .run();
  }
}

export async function onRequestGet(context) {
  const sessao = await verificarSessaoAdmin(context.request, context.env);
  if (!sessao) return jsonResponse({ error: "Não autorizado." }, 401);

  const { results } = await context.env.DB
    .prepare(
      `SELECT id, titulo, superficie, sujeira, resposta_voz, nao_fazer, sinonimos, atualizado_em
       FROM respostas
       ORDER BY atualizado_em DESC, id DESC`
    )
    .all();

  const { results: links } = await context.env.DB
    .prepare("SELECT resposta_id, produto_id FROM resposta_produtos ORDER BY ordem ASC")
    .all();

  const mapa = new Map();
  for (const l of links || []) {
    if (!mapa.has(l.resposta_id)) mapa.set(l.resposta_id, []);
    mapa.get(l.resposta_id).push(l.produto_id);
  }

  const items = (results || []).map((row) => ({
    ...row,
    produto_ids: mapa.get(row.id) || []
  }));

  return jsonResponse({ items });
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

  const titulo = (body?.titulo || "").toString().trim();
  const respostaVoz = (body?.resposta_voz || "").toString().trim();
  if (!titulo || !respostaVoz) {
    return jsonResponse({ error: "Título e resposta são obrigatórios." }, 400);
  }

  const agora = new Date().toISOString();
  const res = await context.env.DB
    .prepare(
      `INSERT INTO respostas (titulo, superficie, sujeira, resposta_voz, nao_fazer, sinonimos, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      titulo,
      (body?.superficie || "").toString().trim(),
      (body?.sujeira || "").toString().trim(),
      respostaVoz,
      (body?.nao_fazer || "").toString().trim(),
      (body?.sinonimos || "").toString().trim(),
      agora
    )
    .run();

  const id = res.meta?.last_row_id;
  if (id) {
    await sincronizarProdutos(context.env.DB, id, body?.produto_ids);
  }

  return jsonResponse({ ok: true, id }, 201);
}

export async function onRequestPut(context) {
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
    return jsonResponse({ error: "ID, título e resposta são obrigatórios." }, 400);
  }

  const agora = new Date().toISOString();
  await context.env.DB
    .prepare(
      `UPDATE respostas
       SET titulo = ?, superficie = ?, sujeira = ?, resposta_voz = ?, nao_fazer = ?, sinonimos = ?, atualizado_em = ?
       WHERE id = ?`
    )
    .bind(
      titulo,
      (body?.superficie || "").toString().trim(),
      (body?.sujeira || "").toString().trim(),
      respostaVoz,
      (body?.nao_fazer || "").toString().trim(),
      (body?.sinonimos || "").toString().trim(),
      agora,
      id
    )
    .run();

  await sincronizarProdutos(context.env.DB, id, body?.produto_ids);
  return jsonResponse({ ok: true, id });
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
    .prepare(`DELETE FROM resposta_produtos WHERE resposta_id IN (${placeholders})`)
    .bind(...ids)
    .run();

  await context.env.DB
    .prepare(`DELETE FROM respostas WHERE id IN (${placeholders})`)
    .bind(...ids)
    .run();

  return jsonResponse({ ok: true, removidos: ids.length });
}
