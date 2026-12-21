import { jsonResponse, normalizarTexto } from "../_lib/auth.js";

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const qRaw = (url.searchParams.get("q") || "").trim();
  const qNorm = normalizarTexto(qRaw);

  if (!qNorm) {
    return jsonResponse({ items: [], total: 0 });
  }

  const tokens = qNorm.split(" ").filter((t) => t.length >= 2);
  const { results } = await env.DB
    .prepare(
      `SELECT id, titulo, superficie, sujeira, resposta_voz, nao_fazer, sinonimos, atualizado_em
       FROM respostas
       ORDER BY atualizado_em DESC`
    )
    .all();

  const items = results || [];

  const scored = items
    .map((row) => {
      const tituloNorm = normalizarTexto(row.titulo);
      const supNorm = normalizarTexto(row.superficie);
      const sujNorm = normalizarTexto(row.sujeira);
      const sinNorm = normalizarTexto(row.sinonimos);
      const vozNorm = normalizarTexto(row.resposta_voz);

      let score = 0;
      if (tituloNorm === qNorm) score += 100;
      if (tituloNorm.includes(qNorm)) score += 60;
      if (sinNorm.includes(qNorm)) score += 50;
      if (`${supNorm} ${sujNorm}`.trim() === qNorm) score += 45;

      for (const tk of tokens) {
        if (tituloNorm.includes(tk)) score += 20;
        if (sinNorm.includes(tk)) score += 15;
        if (supNorm.includes(tk) || sujNorm.includes(tk)) score += 12;
        if (vozNorm.includes(tk)) score += 5;
      }

      return { row, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  const ids = scored.map((x) => x.row.id);
  const produtosPorResposta = new Map();

  if (ids.length > 0) {
    const placeholders = ids.map(() => "?").join(",");
    const { results: links } = await env.DB
      .prepare(
        `SELECT rp.resposta_id, p.id, p.nome, p.imagem_url, p.link_afiliado, p.faixa_preco, p.descricao
         FROM resposta_produtos rp
         JOIN produtos p ON p.id = rp.produto_id
         WHERE rp.resposta_id IN (${placeholders})
         ORDER BY rp.ordem ASC, p.id ASC`
      )
      .bind(...ids)
      .all();

    for (const l of links || []) {
      if (!produtosPorResposta.has(l.resposta_id)) {
        produtosPorResposta.set(l.resposta_id, []);
      }
      produtosPorResposta.get(l.resposta_id).push({
        id: l.id,
        nome: l.nome,
        imagem_url: l.imagem_url,
        link_afiliado: l.link_afiliado,
        faixa_preco: l.faixa_preco,
        descricao: l.descricao
      });
    }
  }

  const out = scored.map(({ row, score }) => ({
    ...row,
    score,
    produtos: produtosPorResposta.get(row.id) || []
  }));

  return jsonResponse({ query: qRaw, total: out.length, items: out });
}
