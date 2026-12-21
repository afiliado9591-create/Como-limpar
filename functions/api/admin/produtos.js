import { jsonResponse, verificarSessaoAdmin } from "../../_lib/auth.js";

async function sincronizarRespostas(db, produtoId, respostaIds) {
  await db
    .prepare("DELETE FROM resposta_produtos WHERE produto_id = ?")
    .bind(produtoId)
    .run();

  const ids = Array.isArray(respostaIds)
    ? [...new Set(respostaIds.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))]
    : [];

  for (let i = 0; i < ids.length; i++) {
    await db
      .prepare(
        `INSERT INTO resposta_produtos (resposta_id, produto_id, ordem)
         VALUES (?, ?, ?)`
      )
      .bind(ids[i], produtoId, i)
      .run();
  }
}

export async function onRequestGet(context) {
  const sessao = await verificarSessaoAdmin(context.request, context.env);
  if (!sessao) return jsonResponse({ error: "Não autorizado." }, 401);

  const { results } = await context.env.DB
    .prepare(
      `SELECT id, nome, imagem_url, link_afiliado, faixa_preco, descricao
       FROM produtos
       ORDER BY id DESC`
    )
    .all();

  const { results: links } = await context.env.DB
    .prepare("SELECT produto_id, resposta_id FROM resposta_produtos ORDER BY ordem ASC")
    .all();

  const mapa = new Map();
  for (const l of links || []) {
    if (!mapa.has(l.produto_id)) mapa.set(l.produto_id, []);
    mapa.get(l.produto_id).push(l.resposta_id);
  }

  const items = (results || []).map((row) => ({
    ...row,
    resposta_ids: mapa.get(row.id) || []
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

  const nome = (body?.nome || "").toString().trim();
  const linkAfiliado = (body?.link_afiliado || "").toString().trim();
  if (!nome || !linkAfiliado) {
    return jsonResponse({ error: "Nome e link de afiliado são obrigatórios." }, 400);
  }

  const res = await context.env.DB
    .prepare(
      `INSERT INTO produtos (nome, imagem_url, link_afiliado, faixa_preco, descricao)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(
      nome,
      (body?.imagem_url || "").toString().trim(),
      linkAfiliado,
      (body?.faixa_preco || "").toString().trim(),
      (body?.descricao || "").toString().trim()
    )
    .run();

  const id = res.meta?.last_row_id;
  if (id) {
    await sincronizarRespostas(context.env.DB, id, body?.resposta_ids);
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
  const nome = (body?.nome || "").toString().trim();
  const linkAfiliado = (body?.link_afiliado || "").toString().trim();
  if (!id || !nome || !linkAfiliado) {
    return jsonResponse({ error: "ID, nome e link de afiliado são obrigatórios." }, 400);
  }

  await context.env.DB
    .prepare(
      `UPDATE produtos
       SET nome = ?, imagem_url = ?, link_afiliado = ?, faixa_preco = ?, descricao = ?
       WHERE id = ?`
    )
    .bind(
      nome,
      (body?.imagem_url || "").toString().trim(),
      linkAfiliado,
      (body?.faixa_preco || "").toString().trim(),
      (body?.descricao || "").toString().trim(),
      id
    )
    .run();

  await sincronizarRespostas(context.env.DB, id, body?.resposta_ids);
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
    .prepare(`DELETE FROM resposta_produtos WHERE produto_id IN (${placeholders})`)
    .bind(...ids)
    .run();

  await context.env.DB
    .prepare(`DELETE FROM produtos WHERE id IN (${placeholders})`)
    .bind(...ids)
    .run();

  return jsonResponse({ ok: true, removidos: ids.length });
}
