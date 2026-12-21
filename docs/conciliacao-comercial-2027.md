# Conciliação comercial de 2027

Guia complementar a [Ecossistema e conciliação](ecossistema-conciliacao.md) e ao [Financeiro Operacional](financeiro-operacional.md).

## Leituras

A seleção usa a edição ativa, segmento, ID e vínculo da geometria ou revisão da planta. A pesquisa aceita códigos sem o zero à esquerda. Não junte espaços pelo número isolado. A visão de inventário calcula a tabela e a função `commercial_sale_block` verifica a elegibilidade para negociar. A ficha usa `get_reconciled_lots`, também chamado pelo Dashboard Comercial. O negócio procede de `get_reconciled_sale`. As gravações de venda guiada passam pela prévia no servidor. A política e a revisão física permanecem independentes.

O controle só é projetado para quem possui o acesso financeiro e comercial administrativo do mapa. Cada linha identificada por edição, SHA-256, aba e linha aparece uma vez na soma e na seção de controle do CSV. O filtro parcial mantém o orçamento conjunto fora do subtotal. A comparação exige todas as tabelas individuais. Divergência com o cadastro, tarifa ausente e restrição comercial aparecem separadamente. O histórico do espaço mantém os rateios técnicos. J e N só são identificados com o negócio de origem após validar a correspondência da linha e de todos os membros.

A cobertura cartográfica continua até 68. O código externo 69 consta em conciliação sem vínculo, com I nula e simulação isolada, até a individualização comercial e geométrica. A outra referência intermediária registra uma sobreposição no P13. Nenhuma delas concede disponibilidade. No P8, validar a planta, a ocupação e a metragem.

## Execução por etapas

1. Compare a identidade do projeto, a edição, a política vigente, exceções, hashes e revisões. Refaça a conferência do arquivo privado E–N, inclusive zeros, cache de fórmulas e chaves de venda. Uma nova fonte exige revisão.
2. Aplique 0025 e 0026 pelo executor Drizzle do projeto. Confira cada SHA-256 e o timestamp do journal. As migrações instalam as proteções sem importar dados.
3. Pelo executor proprietário autenticado, leia `commercial_2027_review_v` e confira `changes` por ID. Escolha somente linhas íntegras e revisadas. Uma divergência de revisão humana impede o processamento da linha. Preserve a prévia em armazenamento privado. Prepare um UUID de execução novo e um objeto que mapeie cada linha conferida ao token lido.
4. Chame `reconcile_commercial_2027` com a edição, a execução e esses tokens. O banco trava a edição, revalida cada grupo e grava as revisões pelo mesmo caminho interno do RPC de revisão física. A autoria administrativa contém o usuário da sessão e o UUID da execução. Uma falha de linha reverte o grupo e devolve o erro. Confira o retorno de todas as linhas, inclusive as ausentes.
5. Para cada lacuna documental, use `reconcile_control_evidence_2027` sem o último parâmetro, confira a prévia e só então repita com o token retornado. A fonte e a versão da planta têm de coincidir. Valores e IDs privados permanecem fora do repositório.
6. Repita as leituras e confirme zero gravações previstas. Compare contagens e assinaturas de operações, status, espaços, vínculos, preços históricos, permissões e pagamentos. Reabra as fichas e o CSV com e sem acesso financeiro após a atualização da aplicação.

```sql
select source_row, ready, token, writes, changes
from public.commercial_2027_review_v where edition_id = $1 order by source_row;
-- Usar exclusivamente os tokens da prévia já conferida.
select public.reconcile_commercial_2027($1, $2, $3::jsonb);
select count(*), bool_and(ready), sum(writes)
from public.commercial_2027_review_v where edition_id = $1;
```

As confirmações formais de esquina preservam o valor de tabela já publicado onde existia. Uma cobrança nova exige evidência do alcance da tarifa. A função `resolve_commercial_hold` requer administração, escrita em mapa, comercial e financeiro, política, hash de geometria, revisão esperada e documento. No conflito de área do par, exige a confirmação individual de ambas as medições. A tabela do Salão depende de regra aprovada por classe. A simulação de uma tarifa não a publica.

## Compensação

Quando for necessário desfazer uma classificação, capture a prévia **atual** de todo o grupo. Verifique execução, autor, estado físico, política e operações posteriores. Passe novos tokens, outro UUID de execução e o UUID da execução a compensar como quarto argumento. O RPC acrescenta uma revisão com a observação original. Só aceita membros com a primeira revisão da execução indicada. Preserva confirmações de mesma classe, recusa revisões posteriores e não apaga o histórico.

```sql
select public.reconcile_commercial_2027($1, $2, $3::jsonb, $4);
```

Se uma referência documental for substituída, preserve o registro e faça migração compensatória para retirar da projeção apenas a chave e execução afetadas, depois de verificar os campos originais e a nova fonte. Para recuar a interface, preserve as proteções de preço e de baixa. Evite restaurar uma visão que permita venda sem preço. O roteiro financeiro detalha a suspensão dos lançamentos.

## Ensaios locais

Use apenas PostgreSQL local descartável. Execute `node scripts/qa/bootstrap.mjs` e `node scripts/qa/eco-commercial.mjs` com `INDUMOVEIS_QA_DB` local. Os testes exercitam mudança concorrente de fonte, compensação, classificação, autorizações independentes, usuários mascarados e parciais. Verifique ainda `scripts/verify-historical-sales.mjs` e `scripts/verify-guided-sales-concurrency.mjs` com as variáveis locais indicadas nos scripts. O ensaio financeiro usa outra base.
