# Como repetir as provas

[Resultados](README.md) · [Comparações](comparacoes.md) · [Conciliação](conciliacao.md) · [Agenda e entrega](avisos.md)

## Limites do ensaio

A aplicação publicada foi usada para leitura. Os comandos abaixo são para clones descartáveis, sem usuários reais, integrações reais ou segredos do portal. O laboratório usou Node 24.24.0, Bun 1.4.5 para o lockfile, Vitest 4.1.11, PostgreSQL 17.12, PostgREST 16.8, Playwright 1.62.1, axe-core 4.14.1 e Google Chrome 158.0.8127.108 no mesmo Apple M5. Nenhuma instalação de laboratório entra no pacote do sistema.

O navegador usa sessões separadas e JWTs locais. Auth e Storage têm apenas os contratos necessários às migrações. PostgREST, PostgreSQL, RLS, funções, gatilhos e transações são reais. O script de navegador bloqueia requisições fora do adaptador local, salvo fontes do Google. O script de provedores [intercepta FCM e Google](../../../scripts/qa/providers.mjs) e executa a rota de trabalho autenticada com chave descartável.

## Código e builds

Rodar na raiz de uma cópia limpa com dependências do lockfile. A instalação preexistente no diretório de trabalho usava outra versão do Vitest. Para comparar em condições iguais foram feitos dois espelhos fora da árvore Git. Não editar `.env` no checkout nem executar estes exemplos no diretório publicado.

```sh
bun install --frozen-lockfile
node_modules/.bin/vitest run agenda Activity notifications commercial-dashboard pavilion-interior guided-sales terminology src/lib/commercial src/features/commercial-map/pavilionSalesProgress src/features/commercial-map/CommercialMapWorkspace --maxWorkers=3
node_modules/.bin/vitest run agenda Activity notifications commercial-dashboard commercial-map pavilion-interior guided-sales terminology commercial --maxWorkers=3
node_modules/.bin/vitest run --maxWorkers=3
node_modules/.bin/tsc --noEmit
node_modules/.bin/eslint .
node --test scripts/qa/commercial-compare.test.mjs
git diff --check ed5e50b
git diff --name-only --diff-filter=ACMR ed5e50b -- src scripts public/firebase-messaging-sw.js \
  | grep -E '\.(tsx?|mjs|js)$' | xargs node_modules/.bin/eslint
```

Para a interface, preparar dois diretórios temporários com `git archive ed5e50b` e `git archive HEAD`, cada um com o lockfile. **Somente dentro dos espelhos descartáveis**, substituir o ambiente por valores de ensaio. A URL em 55308 é um endereço virtual interceptado por [browser.mjs](../../../scripts/qa/browser.mjs). Os três arquivos de marca da feira foram servidos a partir dos caminhos estáticos de `src/assets/*.asset.json` em `public/__l5e/assets-v1` nos builds de validação.

```sh
printf '%s\n' 'VITE_SUPABASE_URL=http://127.0.0.1:55308' 'VITE_SUPABASE_PUBLISHABLE_KEY=local-test' > .env
bun install --frozen-lockfile
node_modules/.bin/vite build
node scripts/serve-commercial-map-build.mjs 4217
```

Manter o adaptador da base na porta 4216 e o atual na 4217. Os scripts de QA são sempre os da branch nova, inclusive quando medem a base. A inicialização direta por HTTP com esses valores pressupõe a ponte Playwright.

## Banco descartável

Os comandos de reprodução com os utilitários do PostgreSQL requerem um cluster exclusivo em `127.0.0.1:55627`, `pgcrypto` disponível, usuário local autorizado a criar bancos, papéis e funções. Usar as credenciais exclusivas do cluster. Nunca repassar um JWT ou URL do projeto. A execução registrada usou os mesmos arquivos SQL via driver `postgres` do repositório. O prefixo `indumoveis_`, o sufixo `_test`, a URL local e o marcador de laboratório são verificados pelos scripts. Usar nomes novos se uma prova precisar ser repetida.

```sh
export PGHOST=127.0.0.1 PGPORT=55627 PGUSER=postgres
export QA_SIGNING_KEY="$(openssl rand -hex 32)"
export QA_EVIDENCE="$PWD/artifacts.local/agenda-comercial/after"
export QA_APP=http://127.0.0.1:4217
export MAP_CHROMIUM_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
export PLAYWRIGHT_MODULE='/caminho/absoluto/do/laboratorio/node_modules/playwright'
export QA_AXE_PATH='/caminho/absoluto/do/laboratorio/node_modules/axe-core/axe.min.js'

createdb indumoveis_base_test
export INDUMOVEIS_QA_DB=postgres://postgres@127.0.0.1:55627/indumoveis_base_test
node scripts/qa/bootstrap.mjs
for name in sql history race visual agenda identity perf
do
  createdb --template=indumoveis_base_test "indumoveis_${name}_test"
done
```

O [bootstrap](../../../scripts/qa/bootstrap.mjs) aplicou 58 migrações em ordem. Os dois arquivos de 03/12/2026 de vendas históricas e de registros comerciais são duplicados das definições em Drizzle e ficam de fora. Os novos arquivos seguem o diário Drizzle, de 0013 a 0015. O bootstrap não faz parte da instalação em produção.

Os cinco verificadores SQL exigem uma base recém-migrada, sem a carga histórica abaixo. Os dois verificadores com concorrência e importação usam bancos próprios.

```sh
for check in commercial-analytics guided-sales guided-sales-privacy pavilion-1-pricing pavilion-3
do
  psql -X -v ON_ERROR_STOP=1 -d indumoveis_sql_test -f "scripts/verify-$check.sql"
done
HISTORICAL_SALES_TEST_DB=postgres://postgres@127.0.0.1:55627/indumoveis_history_test node scripts/verify-historical-sales.mjs
GUIDED_SALES_TEST_DB=postgres://postgres@127.0.0.1:55627/indumoveis_race_test node scripts/verify-guided-sales-concurrency.mjs
```

O ajuste no [verificador comercial](../../../scripts/verify-commercial-analytics.sql) preserva o teste de denominador nulo no P14. A planta do P3 tem 142 unidades e 710 m² comerciais nesta sequência. Os verificadores legados de precificação e das plantas que pressupõem inventário ou numeração anterior exigem sua base histórica correspondente. Não contam como aprovados nesta execução.

### Dados para o navegador

```sh
for name in visual agenda identity perf
do
  INDUMOVEIS_QA_DB="postgres://postgres@127.0.0.1:55627/indumoveis_${name}_test" node scripts/qa/prepare.mjs
done
```

[prepare.mjs](../../../scripts/qa/prepare.mjs) parte da [massa de inventário](../mapa-vendas/estoque-teste.json) e cria vendas com nomes fictícios e valores controlados pelos caminhos de importação. Cria perfis de administração, comercial, sem papel, consulta e operação, e redireciona o relógio **apenas nas funções do clone**. A função abaixo escolhe a conexão dos scripts. Iniciar um PostgREST por clone, em terminais próprios com a mesma chave e as variáveis do laboratório.

```sh
selecionar_banco_indumoveis() {
  export INDUMOVEIS_QA_DB="postgres://postgres@127.0.0.1:55627/indumoveis_${1}_test"
  export QA_REST="http://127.0.0.1:$2"
}
servir_banco_indumoveis() {
  selecionar_banco_indumoveis "$1" "$2"
  PGRST_DB_URI="$INDUMOVEIS_QA_DB" PGRST_DB_ANON_ROLE=anon PGRST_DB_SCHEMAS=public \
    PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT="$2" PGRST_JWT_SECRET="$QA_SIGNING_KEY" postgrest
}
# Executar separadamente em três terminais
servir_banco_indumoveis agenda 55310
servir_banco_indumoveis visual 55311
servir_banco_indumoveis identity 55312
```

### Provas funcionais

```sh
selecionar_banco_indumoveis agenda 55310
node --experimental-transform-types scripts/qa/agenda.mjs
node --experimental-transform-types scripts/qa/notification-cases.mjs
node scripts/qa/dashboard.mjs
node scripts/qa/mapa.mjs
node scripts/qa/reconcile.mjs
node scripts/qa/mixed.mjs

selecionar_banco_indumoveis identity 55312
node scripts/qa/week-fixture.mjs
node scripts/qa/volume.mjs
node scripts/qa/session.mjs

selecionar_banco_indumoveis visual 55311
node scripts/qa/week-fixture.mjs
node scripts/qa/agenda-navigation.mjs
node scripts/qa/rendered.mjs
node scripts/qa/resilience.mjs
node scripts/qa/accessibility.mjs
node scripts/qa/capture.mjs
SIZES=1366x768,768x1024,1920x1080 LABEL=resolucoes node scripts/qa/capture.mjs
ZOOM=1 SIZES=1470x741,1366x768 LABEL=zoom ONLY='^(agenda-vazia|semana|dashboard|disponiveis|externo|p1|p8|p3-vendido|p3-livre)$' node scripts/qa/capture.mjs
```

Em outro terminal no espelho isolado do build novo, verifique os [marcadores do parque](evidencias/marcadores.json) com a massa própria do script. Essa prova usa um conjunto distinto para incluir ocupações extremas e pavilhões sem estoque.

```sh
MAP_BASE_URL=http://127.0.0.1:4217 MAP_ARTIFACT_DIR="$QA_EVIDENCE/progress" node scripts/commercial-map-sales-progress-validation.mjs
```

O zoom é ajustado no próprio Chrome em perfis temporários. A tela e o uso do toque em 390 × 844 são emulados. A aba em 390 × 490 testa a altura restante do teclado. A captura do mapa registra se o ponto da unidade ainda responde no canvas.

### Desempenho

```sh
INDUMOVEIS_QA_DB=postgres://postgres@127.0.0.1:55627/indumoveis_perf_test node scripts/qa/bench-sql.mjs
selecionar_banco_indumoveis visual 55311
PHASE=after node scripts/qa/bench.mjs
```

Para a base, usar a cópia da massa de teste com o corpo de `get_commercial_details` da migração 0006. O ensaio de navegador final usou dois clones irmãos com os mesmos IDs comerciais, carga semanal e papéis. Identifique as duas instâncias por porta. A demonstração pública usou 55316 para a base e 55315 para a versão nova. No exemplo acima a versão nova usa 55311. Para recriar a base, clone o banco visual com o PostgREST desse clone desligado, antes de abrir conexões. Execute o bloco de restauração **somente na cópia local descartável**. Mantenha as demais bases intactas.

```sh
createdb --template=indumoveis_visual_test indumoveis_anterior_test
selecionar_banco_indumoveis anterior 55316
node --input-type=module <<'JS'
import { db, assertSandbox } from "./scripts/qa/isolated.mjs"
import { readFileSync } from "node:fs"
try {
  await assertSandbox()
  if (!process.env.INDUMOVEIS_QA_DB.endsWith("/indumoveis_anterior_test")) throw new Error("Clone incorreto")
  const sql = readFileSync("drizzle/migrations/0006_commercial_sale_records.sql", "utf8")
  const start = sql.indexOf("create or replace function public.get_commercial_details(")
  const end = sql.indexOf("end $$;", start)
  if (start < 0 || end < start) throw new Error("Definição da função não localizada")
  await db.unsafe(sql.slice(start, end + 7))
} finally { await db.end() }
JS
# Em outro terminal com as mesmas variáveis, servir_banco_indumoveis anterior 55316
export QA_APP=http://127.0.0.1:4216
export QA_EVIDENCE="$PWD/artifacts.local/agenda-comercial/before"
PHASE=before node scripts/qa/capture.mjs
PHASE=before node scripts/qa/bench.mjs
```

O comparador de SQL alterna a ordem das versões 0006 e 0015 na mesma transação. Cria apenas funções auxiliares no esquema de teste, compara o conteúdo que existia antes e confirma o rollback. O comparador de inventário usa uma transação independente de **somente leitura**. A [consulta portátil](../../../scripts/qa/consulta-comercial.sql) não requer o laboratório e usa a identidade já autenticada. Os outros ensaios dependem do laboratório.

Encerrar os adaptadores HTTP, os processos PostgREST e o cluster de ensaio. Preservar apenas relatórios autorizados. Os arquivos com sufixo `-privada.json` devem permanecer em pasta de acesso restrito.
