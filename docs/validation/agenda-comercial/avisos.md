# A atividade de amanhã

[Relatório](README.md) · [Comparações](comparacoes.md) · [Roteiro](roteiro.md) · [Registro da jornada](evidencias/agenda-compartilhada.json)

**Uma atividade, duas sessões autorizadas e seis versões.** O relógio de teste começa no domingo, 13/12/2026, às 16h de São Paulo. Os perfis, os dispositivos e os provedores são de teste. As escritas passaram pelo aplicativo, pelo PostgREST e pelas funções do PostgreSQL isolado.

| A cria para segunda-feira | B encontra a atividade e abre a mesma referência |
| --- | --- |
| [![Formulário de A para amanhã](imagens/amanha-a.webp)](imagens/amanha-a.webp) | [![Detalhes na sessão de B](imagens/aberta-b.webp)](imagens/aberta-b.webp) |

## O que ficou gravado

- A, com administração, criou **Montagem dos expositores**, dia 14/12 das 09h às 10h. A foi a responsável principal e B entrou por atribuição direta. O servidor gravou `3a1d9346-3f21-4048-abde-a1c71a5ebe40` uma vez. `start_at` e `due_at` coincidem às 12h UTC. `end_at` é 13h UTC.
- B, do comercial, voltou à aba, encontrou o registro, abriu por Enter e recarregou. Uma sessão nova abriu `/agenda?activity=3a1d9346-3f21-4048-abde-a1c71a5ebe40`. C, sem papel, teve a rota bloqueada e nenhuma linha pela política de leitura. O controle atual usa permissões de módulo e a privacidade do vínculo. Participar de uma atividade não concede acesso à edição.
- A e B editaram a mesma versão. O servidor rejeitou o segundo salvamento defasado, o texto permaneceu no formulário e B recarregou explicitamente. B assumiu a responsabilidade principal sem novo aviso de inclusão. A atividade ficou aberta nas versões 1 a 3, concluída na 4, reaberta na 5 e cancelada na 6.
- A [prova de sessão](evidencias/sessao.json) repetiu uma gravação após falha com a mesma chave, tentou o clique duplo, abriu a atividade oculta pela busca e alternou edição e conta. Na saída, a inscrição da aba foi removida e o aparelho registrado foi revogado.

| Edição concorrente na sessão de B | Consulta de C sem permissão |
| --- | --- |
| [![Preservação da edição após conflito](imagens/conflito-b.webp)](imagens/conflito-b.webp) | [![C sem acesso à Agenda](imagens/acesso-c.webp)](imagens/acesso-c.webp) |

## O que saiu da fila

| Etapa | Observado no laboratório |
| --- | --- |
| Inclusão no domingo | Um evento `added` para B. A não recebe a própria inclusão. Dois processos concorreram e o provedor simulado respondeu 503 para um dos dois aparelhos de B. Só esse aparelho voltou à fila. Três tentativas produziram dois recibos. |
| Segunda, 07h59 | Nenhum lembrete. Faltavam 61 minutos. |
| 08h00 | Dois destinatários elegíveis, A e B, com três aparelhos. Uma execução foi interrompida depois de iniciar a tentativa e antes de chamar o provedor. Os dois demais aparelhos tiveram aceite. |
| 08h03 | A concessão expirada foi retomada. O processo antigo não pôde sobrescrever o resultado. Quatro tentativas produziram três recibos de lembrete. As entregas já aceitas permaneceram intactas. |
| Aba e abertura | O navegador recebeu uma mensagem injetada na interface do SDK com a aba visível. O clique abriu o ID persistido. Uma nova sessão de B também abriu o destino do lembrete. Os testes do worker cobrem a aba em segundo plano. |
| Google | A fila independente gerou uma criação e uma exclusão no provedor simulado. A elegibilidade é reavaliada com o vínculo vigente. |
| Aparelho físico | Sem ensaio com conta, credenciais e aparelho de homologação. Não há recibo de provedor real, confirmação de exibição física nem leitura de uma agenda Google externa. [Verificação pendente](../../../IMPOSSIBLE.md). |

| Mensagem simulada na aba de B | Destino do lembrete na nova sessão |
| --- | --- |
| [![Notificação com a aba visível](imagens/aviso-aba-b.webp)](imagens/aviso-aba-b.webp) | [![Detalhe após abrir o lembrete](imagens/lembrete-b.webp)](imagens/lembrete-b.webp) |

## Regras e recuperação

Na base, duas reservas de lembrete seguidas de interrupção deixaram zero envios e zero reservas recuperáveis na segunda chamada. Além disso, B recebia “Responsável inválido” ao editar a lista existente, pois a leitura de papéis só revelava parte da equipe. A [migração 0013](../../../drizzle/migrations/0013_agenda_people_and_origins.sql) limita a projeção de pessoas, valida a origem por nome ou código sob as políticas do invocador e serializa criações com a mesma chave. A edição mantém `p_expected_version` e o registro de versões na transação de `save_activity`.

A [migração 0014](../../../drizzle/migrations/0014_agenda_push_delivery.sql) grava a intenção por perfil, canal e aparelho na transação da reserva. O [processador](../../../src/lib/notifications/process.server.ts) prepara os destinatários e consome lotes com `SKIP LOCKED` e concessões de dois minutos. Um evento processado significa que a fila foi preparada. Só o recibo do provedor permite a transição de uma entrega para `accepted`. As reservas antigas já consumidas não são reenviadas.

- Inclusão usa o novo participante. Mudanças incluem criador e responsáveis atuais, sem repetição e sem o autor da mudança. Uma comissão sozinha não inscreve os integrantes. Os marcadores de transação preservam a diferença entre regravar e acrescentar um nome.
- A janela de lembrete é de 60 minutos para início futuro de atividade aberta, inclusive para o autor elegível. O início faz parte da chave. Dia inteiro usa a meia-noite local. Atividade sem data fica fora. Não foi criada uma antecedência de 24 horas.
- Antes do envio são revalidados acesso, estado, destinatário, horário e titularidade do dispositivo. Oito [casos adicionais](evidencias/avisos-casos.json) cobrem a chave simultânea, reatribuição, remoção de B após enfileirar, mudança de hora nos dois lados da janela, encerramento, transferência ou revogação do dispositivo e perda de acesso. A fila terminou sem entregas em processamento ou em espera.
- A [integração FCM](../../../src/lib/notifications/fcm.server.ts) diferencia falha de transporte, resposta transitória e erro terminal. Recuo exponencial com variação, `Retry-After` e limite de seis tentativas para respostas transitórias. Só a indicação específica `UNREGISTERED` revoga um token ainda não atualizado. [Códigos do FCM](https://firebase.google.com/docs/cloud-messaging/error-codes) e [recomendação de repetição](https://firebase.google.com/docs/cloud-messaging/scale-fcm).
- Não há transação distribuída entre FCM e PostgreSQL. Se o provedor aceitar e a resposta se perder antes do registro, uma repetição pode chegar ao aparelho. A entrega usa uma etiqueta estável para reduzir duplicação visual. O [worker](../../../public/firebase-messaging-sw.js) e a aba tratam a abertura, seguindo o [modelo de recebimento web](https://firebase.google.com/docs/cloud-messaging/web/receive-messages).

## Da semana à edição

[Agenda](../../../src/routes/_authenticated/_app/agenda.tsx), [período](../../../src/components/app/AgendaPeriod.tsx), [programação](../../../src/components/app/AgendaProgram.tsx) e [editor](../../../src/components/app/ActivityDialog.tsx) usam as mesmas fontes em [api.ts](../../../src/lib/api.ts). Uma aba ativa consulta as atividades a cada 30 segundos e ao recuperar o foco. A chave isola edição e sessão. O salvamento invalida as consultas. A [prova com 1.002 registros](evidencias/volume.json) chegou à segunda página, incluiu os 90 minutos do item final e abriu seu detalhe.

O [seletor semanal](../../../src/lib/agenda-week.ts) filtra o conteúdo autorizado antes de recortar o período de segunda até a próxima segunda, com limite final exclusivo. Usa o fuso da edição, com fallback `America/Sao_Paulo`. Deduplica por origem e ID. Duas atividades de 09h a 10h e 09h30 a 11h, um dia inteiro e uma atividade sem fim somam **quatro compromissos e 2h30 programadas**, com dois sem duração. Não se exibe uma segunda métrica de tempo ocupado. Domingo às 23h30 até segunda às 00h30 contribui 30 minutos para cada semana. Um fim à meia-noite não toca o dia seguinte. Os [testes](../../../src/lib/agenda-week.test.ts) incluem mudança de fuso sazonal, fim de mês e cancelamento.

A [navegação no Chrome](evidencias/navegacao-agenda.json) cobriu as três visões vazias, 31/01 para 29/02 em ano bissexto, o próximo período filtrado, expansão e Escape, dia inteiro, tarefa sem data e rodapé com 390 × 490 disponíveis. Em 60 movimentos com Tab e Shift+Tab, o foco permaneceu dentro do editor. Escape devolveu o foco ao botão de criação. Uma falha de vistorias [mantém a programação parcial](imagens/falha-vistorias.webp) e permite repetir a fonte.
