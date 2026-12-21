// Dedicated empty local cluster. The race requires committed synthetic data.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { db } from "./isolated.mjs";
try {
  const [marker] =
    await db`select current_database() db,(select count(*) from _test_migrations) files,
   (select count(*) from public.contracts) contracts,(select id from public.editions where is_active) ed`;
  assert.equal(marker.db, "indumoveis_finance_test");
  assert(Number(marker.files) > 0 && Number(marker.contracts) === 0, "Use a base de ensaio vazia");
  const sql = await readFile(new URL("finance.sql", import.meta.url), "utf8");
  const stop = new Error("Fim do ensaio");
  await assert.rejects(
    db.begin(async (t) => {
      await t`set local plpgsql.check_asserts=on`;
      await t.unsafe(sql);
      throw stop;
    }),
    (err) => err === stop,
  );
  console.log("Financeiro · cronograma, desconto integral, atraso, permissões e preservação OK");
  const actor = randomUUID(),
    buyer = randomUUID(),
    sale = randomUUID(),
    contract = randomUUID(),
    installment = randomUUID();
  await db.begin(async (t) => {
    await t`insert into auth.users(id) values(${actor})`;
    await t`insert into user_roles(user_id,role) values(${actor},'financeiro')`;
    await t`insert into companies(id,legal_name,trade_name) values(${buyer},'Concorrência','Concorrência')`;
    await t`insert into deals(id,edition_id,company_id,status,total_cents) values(${sale},${marker.ed},${buyer},'contratada',10000)`;
    await t`insert into contracts(id,edition_id,company_id,deal_id,total_cents,status,signed_at) values(${contract},${marker.ed},${buyer},${sale},10000,'assinado',now())`;
    await t`insert into installments(id,edition_id,contract_id,number,due_date,amount_cents)
       values(${installment},${marker.ed},${contract},1,current_date,10000)`;
  });
  const receive = () =>
    db.begin(async (t) => {
      await t`set local role authenticated`;
      await t`select set_config('request.jwt.claim.sub',${actor},true)`;
      await t`select finance_receive_installment(${marker.ed},${installment},${randomUUID()},current_date-1,0,9000,1000,null,null)`;
      await t`select pg_sleep(0.1)`;
    });
  const results = await Promise.allSettled([receive(), receive()]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(results.find((r) => r.status === "rejected").reason.code, "40001");
  const [actual] =
    await db`select sum(p.amount_cents)::int received,sum(l.discount_cents)::int discount
     from payments p join finance_receipt_log l on l.payment_id=p.id where p.installment_id=${installment}`;
  assert.equal(actual.received, 9000);
  assert.equal(actual.discount, 1000);
  console.log("Financeiro · duas baixas simultâneas, um recebimento e um desconto OK");
} finally {
  await db.end();
}
