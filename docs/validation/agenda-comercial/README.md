# Indumóveis · Agenda, comercial e mapa

[Antes e depois no Chrome](comparacoes.md) · [Amanhã em duas contas](avisos.md) · [Conciliação por segmento](conciliacao.md) · [Como repetir](roteiro.md) · [Critérios iniciais](criterios.md)

Revisão de 13/12/2026 sobre `main` em `ed5e50b`. A publicação foi consultada pela sessão administrativa existente. Os números da edição ativa, os papéis e os vínculos continuam vindo do servidor. Toda gravação, transição, importação, tentativa de entrega e troca de edição ocorreu no laboratório. As capturas e os ensaios desta revisão usam pessoas, empresas, contratos e valores negociados fictícios. O relatório nominal de cadastro e a conferência dos valores reais foram mantidos em ambiente restrito.

| [Agenda](comparacoes.md#semana) | [Dashboard](comparacoes.md#dashboard) | [Ficha da venda](comparacoes.md#p3-vendido) |
| --- | --- | --- |
| [![Semana, carga e participantes](imagens/390-semana-depois.webp)](imagens/390-semana-depois.webp) | [![Contratado, unidades e área](imagens/390-dashboard-depois.webp)](imagens/390-dashboard-depois.webp) | [![Unidade 90 e conjunto 88 a 91](imagens/390-p3-vendido-depois.webp)](imagens/390-p3-vendido-depois.webp) |

## O que mudou no caminho principal

**Agenda.** A [semana](../../../src/components/app/AgendaPeriod.tsx) mostra sete dias, carga, próxima atividade e contagens no fuso da edição. Escolher um dia recorta a [programação](../../../src/components/app/AgendaProgram.tsx). Enter expande um único resumo. O detalhe completo mantém histórico e link direto. Sem eventos, a grade, o painel e a linha do tempo continuam utilizáveis. O [editor comum](../../../src/components/app/ActivityDialog.tsx) abre na data, permite escolher Amanhã, distingue pessoas de comissões e pesquisa vínculos sem pedir ID. A recuperação de avisos é por aparelho e o acesso é revalidado antes de cada tentativa.

**Comercial.** Os [indicadores](../../../src/features/commercial-dashboard/DashboardMetrics.tsx) ligam contratos, ocupação, disponibilidade e área às origens. A [matriz](../../../src/features/commercial-dashboard/DashboardCharts.tsx) usa escala de 0 a 100% e mantém os demais setores para comparação. O segmento vale para a página. A situação vale só para a lista. O [explorador](../../../src/features/commercial-dashboard/CommercialDashboard.tsx) mantém as abas, o recorte e os links diretos. Busca, ordenação e paginação permanecem locais ao abrir detalhes. As pendências levam aos IDs correspondentes e o histórico conta transições registradas.

**Mapa.** A [ficha compartilhada](../../../src/features/commercial-map/CommercialUnitSummary.tsx) mostra o preço e a área da unidade livre ou comprador, conjunto e total da venda autorizada. A [faixa de códigos](../../../src/features/commercial-map/SoldGroupMembers.tsx) separa segmentos e conserva lacunas e zeros. A [composição](../../../src/features/guided-sales/CommercialSaleFacts.tsx) preserva a ficha completa nos demais usos. As três entradas usam os contêineres do [parque](../../../src/features/commercial-map/CommercialMapWorkspace.tsx), do [P3](../../../src/features/pavilion-interior/Pavilion3Experience.tsx) e dos [outros interiores](../../../src/features/pavilion-interior/PavilionInterior.tsx). O contraste entre o contorno de venda e a seleção e o espaço para a folha móvel foram verificados sobre o desenho existente.

O defeito de buscar 23 e continuar vendo 90 foi reproduzido ao entrar no P3 **pelo parque**. A URL avançava e o estado de retorno podia manter a seleção anterior. O [roteamento do mapa](../../../src/routes/_authenticated/mapa.tsx) agora preserva a origem no histórico do roteador. O campo identifica um rascunho. Enter e botão confirmam a escolha e atualizam ficha, endereço e desenho. [Captura do 23](imagens/parque-p3-23.webp).

## Resultado da validação

Node 24.24.0 e Vitest 4.1.11 em dois espelhos do lockfile. As três suítes se sobrepõem. [Comandos, pré-condições e versões](roteiro.md).

| Verificação | Base | Branch |
| --- | ---: | ---: |
| Vitest focado | 280/280 em 35 arquivos | 311/311 em 41 |
| Vitest ampliado | 668/668 em 91 arquivos | 704/704 em 98 |
| Vitest completo | — | 813/813 em 119 |
| Comparador de inventário via Node | — | 3/3 |
| TypeScript e build de produção | Passaram | Passaram |
| ESLint dos arquivos alterados | — | 107 sem ocorrências |
| ESLint global | 4.147 erros e 16 avisos | 3.995 erros e 16 avisos |

A falha relatada em `parkSnapshot.test.ts:65` não se repetiu em nenhuma das duas versões fixadas. A asserção e os dados de geometria foram preservados. O [lint global](evidencias/lint-diff.json) segue falhando por formatação em arquivos preexistentes. A comparação por arquivo, posição, regra e mensagem não detectou novas ocorrências. O build ainda aponta pacotes grandes, uso obsoleto de `inputValidator` em documentos, a importação dinâmica de criptografia já importada estaticamente e a preferência de divisão de código do empacotador.

- **Banco.** As 58 migrações foram aplicadas no PostgreSQL descartável. Passaram os verificadores de análise comercial, venda guiada, privacidade, preço do P1, P3, venda histórica e concorrência. A [conciliação](conciliacao.md) encontrou zero diferenças por ID em 566 unidades. A prova negativa identificou as duas trocas que se compensavam nos totais.
- **Sessão.** [Cache com React Query](../../../src/lib/commercial-cache.test.tsx) verifica edição, conta, permissões, segmento, apresentação e invalidação das quatro famílias comerciais e da Agenda. [Trocas no Chrome](evidencias/sessao.json) passaram sem exibir valores da conta anterior. As leituras usam [api.ts](../../../src/lib/api.ts) e `AbortSignal`. O detalhe da venda é solicitado sob demanda e reaproveitado por 30 segundos no escopo autorizado.
- **Interface.** [150 capturas](evidencias/dimensoes.json) em 390 × 844, 768 × 1024, 1366 × 768, 1470 × 741 e 1920 × 1080, incluindo 32 com zoom nativo de 200% nas duas larguras intermediárias de desktop. Zero excesso horizontal de página. Nas sete combinações de janela e zoom do mapa externo, a seleção projetada ficou sobre o canvas e respondeu pelo mesmo ID. [Tratamento de erro e nome extenso](evidencias/recuperacao.json).
- **Acessibilidade.** [axe-core](evidencias/acessibilidade.json) registrou zero violações automáticas em 16 estados de desktop e celular. A revisão das regras inconclusivas levou à correção dos nomes de grupos, do contraste do contador selecionado e da devolução do foco. O [ensaio complementar](../../../scripts/qa/accessibility.mjs) mediu 7,90 para 1 nesse contador, pelo menos 8,77 para 1 no valor e na composição sobre o gradiente e mais de 6 para 1 nos códigos das plantas do P3 e P8. O diálogo reteve o foco com Tab e Shift+Tab. Os registros incluem os itens que o axe não decide sozinho. A revisão cobriu teclado, toque emulado e redução de movimento. Não houve certificação formal nem teste em telefone físico.

## Desempenho no mesmo equipamento

Chrome 158.0.8127.108, Apple M5 de dez núcleos, janela 1470 × 741, movimento ativo, build de produção e dados de laboratório. O [ensaio](../../../scripts/qa/bench.mjs) descarta duas interações de aquecimento e guarda 12 por ação e versão. Das 96 medidas, todas atingiram o estado esperado. Os tempos usam o evento até a alteração do DOM e o quadro seguinte aproximado com `requestAnimationFrame` e `setTimeout`. São medidas locais, sem equivalência direta com INP de campo.

| Ação | p75 DOM antes → depois | p75 quadro antes → depois |
| --- | ---: | ---: |
| Dezembro ↔ janeiro | 18 → 20 ms | 29 → 32 ms |
| Filtrar unidade 142 no P3 | 26 → 26 ms | 36 → 31 ms |
| Confirmar 23 ↔ 90 | 16 → 16 ms | 32 → 30 ms |
| Agenda ↔ Dashboard | 16 → 30 ms | 32 → 44 ms |

O p75 do quadro aumentou 3 ms na troca de mês e 12 ms na navegação entre páginas. O máximo após a mudança foi 46 ms. Na volta à Agenda, a consulta da equipe levou de 3 a 5 ms. A troca repetida de ficha passou de seis chamadas de leitura comercial no intervalo medido para zero, com o cache aquecido. [Amostras da base](evidencias/benchmark-antes.json) e [da branch](evidencias/benchmark-depois.json).

Para a **primeira abertura**, cada medição usa um novo contexto do navegador. São seis amostras por rota e versão depois de uma de aquecimento. A coluna do valor mede desde o início da navegação até o quadro com o valor no DOM. Na base, alguns desses valores exigiam rolagem. A duração da RPC inclui o trajeto local até o PostgREST. Os percentis são independentes.

| Rota | p75 até o valor antes → depois | p75 da RPC antes → depois |
| --- | ---: | ---: |
| Dashboard da edição | 3.428 → 1.176 ms | 2.287 → 29 ms |
| Dashboard do P3 | 1.924 → 1.173 ms | 795 → 18 ms |
| Venda 934/2027 no P3 | 1.258 → 1.234 ms | 44 → 22 ms |

O maior custo era recalcular a projeção comercial para várias vendas. A versão nova reutiliza os IDs autorizados e agrupa os vínculos da edição uma vez. [Dentro do banco](evidencias/tempos-sql.json), a comparação alternada de 0006 com 0015 na mesma transação passou de 956,1 para 18,2 ms no consolidado e de 483,6 para 8,0 ms no P3. Os campos antigos coincidiram nos nove recortes dessa massa. Os tempos da publicação dependem do banco e da rede reais.

## Referências de interação

As capturas e o guia visual recebidos orientaram a hierarquia, os tons dos pavilhões e o contraste do vinho com a ação em vermelho. A pesquisa partiu de [Libraries.dev](https://libraries.dev/) e [seu repositório](https://github.com/Jakubantalik/Libraries.dev). Período e seleção foram estudados em [Arc UI](https://uiarc.dev/), [Kobra](https://kobra.systems/) e [Ark UI](https://ark-ui.com/docs/components/date-picker). A ordem de leitura dos indicadores e o destaque de uma série foram comparados com [BoardUI](https://www.boardui.com/), [HorizonX](https://horizonx.so/), [EvilCharts](https://evilcharts.com/) e [Bencho](https://bencho.dev/). A troca de estado dos controles e a expansão seguiram referências de [Transitions](https://transitions.dev/), [beUI](https://beui.dev/) e [affectUI](https://www.affectui.com/components/segmented-control). A implementação usa os componentes e fontes do portal, Lucide e CSS local, sem dependência nova de execução.

## Antes de integrar

1. Aplicar em homologação, na ordem do diário Drizzle, [0013](../../../drizzle/migrations/0013_agenda_people_and_origins.sql), [0014](../../../drizzle/migrations/0014_agenda_push_delivery.sql) e [0015](../../../drizzle/migrations/0015_commercial_scope.sql). Validar no mesmo ciclo a versão nova do processador de avisos. Evitar concorrência entre a implementação antiga e a fila nova durante a troca.
2. Executar a [consulta administrativa de leitura](../../../scripts/qa/consulta-comercial.sql) e conferir o resumo e o acesso com os papéis configurados no ambiente. Manter o detalhamento nominal restrito.
3. Verificar o job autenticado, a janela de 60 minutos, o registro do aparelho e os recibos reais de teste. As provas de FCM e Google usaram provedores simulados. O [registro de homologação](../../../IMPOSSIBLE.md) discrimina o que falta comprovar.

A revisão não realizou merge, implantação, alteração no banco publicado nem envio para dispositivos reais.
