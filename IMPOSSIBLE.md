# IMPOSSIBLE.md

Registro de verificações pendentes. Repetir a prova quando a infraestrutura de homologação estiver disponível.

---

## [2026-12-13] Recebimento físico do aviso da Agenda

- **Status:** `OPEN`
- **Diagnosis:** `missing-check`
- **Model / Harness:** Codex, Node 24.24.0, PostgreSQL 17.12, PostgREST 16.8 e Chrome com Playwright
- **Goal:** Confirmar o aceite pelo FCM de homologação, a chegada ao aparelho de teste de B e a abertura da mesma atividade. Verificar a sincronização opcional em uma conta Google controlada.
- **Prompt used:**
  > Criar hoje para amanhã com A, incluir B e verificar o aviso de inclusão e o lembrete de 60 minutos. Usar provedores simulados nos testes automáticos e fazer o ensaio físico somente com conta e aparelho controlados em homologação.
- **Context:** Base `ed5e50b`. Job `/api/public/jobs/notifications`, fila `agenda_push_deliveries`, worker web e `scripts/qa/agenda.mjs`. A publicação foi consultada em modo de leitura. Não foram identificados aparelho e credenciais de homologação destinados a este ensaio.
- **Failing check:** O teste `node --experimental-transform-types scripts/qa/agenda.mjs` confirma persistência, fila, recuperação de falha, aceite simulado e clique na aba. O resultado `physicalDelivery` permanece “não ensaiada”. Faltam um recibo real do FCM, o registro visual do aparelho e a leitura do evento no calendário externo de teste.
- **Next time, try:** Em homologação, associar e registrar o aparelho de B, executar o cron autenticado na inclusão e na janela de 60 minutos, conciliar o recibo com a linha aceita e abrir o aviso com a aba em segundo plano. Conferir o mesmo ID na sessão de B. Conferir criação, ajuste e remoção em calendário Google de teste, se conectado. Anexar horários e evidências sem tokens ou dados pessoais, revogar o dispositivo de ensaio e encerrar o registro. A dependência é o ambiente de teste.
