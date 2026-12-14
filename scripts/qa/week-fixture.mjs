import assert from "node:assert/strict";
import { db, profiles as users, checkRest, sign, assertSandbox } from "./isolated.mjs";
await assertSandbox();
const api = await checkRest();
const [{ id: ed }] = await db`select id from editions where is_active`;
try {
  const [a, b, , d, e] = users.map((x) => x.id);
  const [{ id: category }] =
    await db`select id from activity_categories where name='Infraestrutura e Operações'`;
  const [{ id: commission }] =
    await db`select id from commissions where name like '%Comercializa%' limit 1`;
  const data = [
    ["Abertura dos portões técnicos", "14T08:00", "14T08:45", "Portão 3", [a, d]],
    ["Conferência da planta e circulação", "14T09:30", "14T11:00", "Pavilhão 3", [b, a]],
    ["Entrega das credenciais", "14T14:00", null, "Secretaria", [d, e]],
    ["Visita técnica à área externa", "15T10:00", "15T11:30", "Rua Uruguai", [a, e, b]],
    ["Revisão das instalações elétricas", "16T09:00", "16T11:00", "Pavilhão 8", [e]],
    ["Alinhamento com as comissões", "16T10:30", "16T11:15", "Auditório", [a, b, e, d]],
    ["Prazo para envio de materiais", "17T00:00", null, null, [e, d], true],
    ["Inspeção das rotas de acesso", "18T14:30", "18T16:00", "Portão 3", [a, e]],
    ["Montagem da sinalização", "20T23:30", "21T00:30", "Área externa", [b, e]],
    ["Confirmar transportes", null, null, null, [a]],
  ];
  for (const [i, [title, s, f, l, team, allDay = false]] of data.entries()) {
    let body = {
      p_activity_id: null,
      p_edition_id: ed,
      p_title: title,
      p_description: "Confirmar os acessos da equipe e registrar os pontos de atenção.",
      p_kind: "tarefa",
      p_category_id: category,
      p_start_local: s && "2026-12-" + s,
      p_end_local: f && "2026-12-" + f,
      p_all_day: allDay,
      p_location: l,
      p_primary_assignee: team[0],
      p_assignee_ids: team,
      p_commission_ids: i === 1 ? [commission] : [],
      p_related_type: null,
      p_related_id: null,
      p_expected_version: 0,
      p_idempotency_key: "qa-agenda-" + i,
    };
    const response = await fetch(api + "/rpc/save_activity", {
      method: "POST",
      headers: { Authorization: "Bearer " + sign(a), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.ok(response.ok, "Falha na atividade de teste " + i + " (" + response.status + ")");
  }
  assert.equal(
    Number((await db`select count(*) n from activities where edition_id=${ed}`)[0].n),
    data.length,
  );
  console.log("Semana de teste pronta", data.length);
} finally {
  await db.end();
}
