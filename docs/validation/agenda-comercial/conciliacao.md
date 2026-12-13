# Conciliação comercial por unidade

[Relatório](README.md) · [Dados do ensaio](evidencias/conciliacao.json) · [Comparações](comparacoes.md) · [Reprodução](roteiro.md)

**566 unidades conciliadas.** Na edição Indumóveis 2027, a situação de cada unidade coincidiu no mapa e na Dashboard. A comparação nas duas direções encontrou **zero faltantes, extras, duplicidades ou diferenças nos campos comuns**. As 27 unidades com dados de cadastro a revisar continuam visíveis nas duas superfícies. Elas não constituem divergência entre as fontes.

## Duas verificações com alcances distintos

1. **Publicação em leitura.** Em 13/12/2026 das 17h43 às 17h45 de São Paulo, a sessão administrativa existente consultou a edição ativa, todas as situações e segmentos. As respostas de `get_commercial_details`, `get_map_lots` e `get_commercial_overview` vieram de requisições separadas. Os 566 IDs coincidiram, com 68 grupos de venda, sem diferença de quantidade por venda e sem ausência de chave de desenho. O confronto por ID comparou todos os campos comuns, preservando à parte a chave opaca exclusiva do mapa. As leituras filtradas do P3 e os detalhes de duas vendas também coincidiram. Uma segunda consulta, das 20h22 às 20h23, confirmou os códigos das 12 esquinas pendentes, os 68 agrupamentos e as bases de área, preço e ocupação de cada segmento. A conferência dos valores por negócio foi feita em memória. A consulta HTTP não oferece o isolamento de uma transação única. Não foram gravadas alterações, exportados compradores ou publicados identificadores reais.
2. **Base isolada.** O [verificador](../../../scripts/qa/reconcile.mjs) confrontou nove recortes e cinco perfis na mesma transação `REPEATABLE READ READ ONLY` em 13/12/2026 às 23h12min20s UTC, snapshot `3624:3624:`. A edição sintética conserva as quantidades do inventário de teste. Contratos, preços negociados, compradores, usuários e chaves são fictícios. As referências 9xx identificam os contratos desta demonstração. A comparação das funções e das linhas de origem aconteceu nessa transação. A inspeção das telas foi independente, com o inventário estável.

## Inventário e pendências

As quantidades conferem na leitura publicada e na massa controlada. As colunas de mapa e lista usam IDs de unidades, e a coluna de vendas usa IDs de negócios distintos. Em todos os segmentos com inventário, reservas, negociações e bloqueios estavam zerados.

| Segmento | Base | Mapa | Lista | Vendidas | Disponíveis | Vendas | Sem área | Sem tabela | Livres sem tabela | IDs divergentes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| P1 | 15 | 15 | 15 | 10 | 5 | 10 | 0 | 0 | 0 | 0 |
| P3 | 142 | 142 | 142 | 78 | 64 | 14 | 0 | 0 | 0 | 0 |
| P8 | 7 | 7 | 7 | 6 | 1 | 1 | 1 | 1 | 1 | 0 |
| P12 | 254 | 254 | 254 | 246 | 8 | 17 | 0 | 0 | 0 | 0 |
| P13 | 80 | 80 | 80 | 31 | 49 | 7 | 2 | 2 | 2 | 0 |
| P14 | 0 | 0 | 0 | — | — | 0 | 0 | 0 | 0 | 0 |
| Área externa | 52 | 52 | 52 | 23 | 29 | 17 | 0 | 8 | 0 | 0 |
| Salão do Automóvel | 16 | 16 | 16 | 4 | 12 | 2 | 0 | 16 | 12 | 0 |
| **Edição** | 566 | 566 | 566 | 398 | 168 | 68 | 3 | 27 | 15 | 0 |

- Os cinco interiores com inventário somam 371 vendidas em 498. Os dois segmentos externos somam 27 em 68. A edição tem 398 vendidas em 566, ou **70,3%**. O P14 aparece como “Sem inventário comercial confirmado”, sem taxa de ocupação. O P8 contém os códigos 01, 03, 04, 05, 06, 07 e 08.
- O filtro de situação se aplica ao explorador. Ao selecionar o P3 e clicar em “Disponíveis”, a lista mostra 64 disponíveis de 142. O indicador continua em 78 vendidos de 142. Os [oito cenários da Dashboard](evidencias/dashboard-fluxos.json) verificam escopo, retorno, foco, busca, ordenação, pendências, toque e acesso.
- As 15 disponíveis sem preço pertencem às 27 sem preço de tabela. Há 12 classificações de esquina em validação. A relação nominal fica no ambiente restrito. A [consulta administrativa](../../../scripts/qa/consulta-comercial.sql) produz `review` para cadastro e `differences` para divergências, com ID e nome do campo. A consulta não troca o perfil e não retornou linhas para os quatro perfis sem administração.

## Cobertura e composição no laboratório

Valores de teste em reais. A tabela abaixo registra a massa de validação. Ela não serve como demonstrativo financeiro. O traço representa ausência de base conhecida. O zero de taxas no P8 é conhecido.

| Segmento | m² vendidos / conhecidos | Com preço | Tabela bruta | Tabela disponível | Espaços | Taxas | Contratado |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| P1 | 687,85 / 1.203,62 | 15 / 15 | 132.000,00 | 51.000,00 | 99.200,00 | 2.750,00 | 101.950,00 |
| P3 | 390,00 / 710,00 | 142 / 142 | 188.150,00 | 84.800,00 | 97.200,00 | 5.340,00 | 102.540,00 |
| P8 | 394,70 / 394,70 | 6 / 7 | 114.463,00 | — | 67.500,00 | 0,00 | 67.500,00 |
| P12 | 824,00 / 848,00 | 254 / 254 | 228.960,00 | 6.480,00 | 212.191,08 | 4.606,00 | 216.797,08 |
| P13 | 136,00 / 352,00 | 78 / 80 | 158.400,00 | 97.200,00 | 52.310,00 | 3.000,00 | 55.310,00 |
| P14 | — | — | — | — | — | — | — |
| Área externa | 4.949,00 / 11.212,00 | 44 / 52 | 174.746,00 | 113.105,00 | 83.205,24 | 17.534,00 | 100.739,24 |
| Salão do Automóvel | 908,00 / 3.632,00 | 0 / 16 | — | — | 20.120,00 | 520,00 | 20.640,00 |
| **Edição** | 8.289,55 / 18.352,32 | 539 / 566 | 996.719,00 | 352.585,00 | 631.726,32 | 33.750,00 | 665.476,32 |

A medição cobre 563 de 566 unidades e a área vendida corresponde a 45,2% da conhecida. No P3, os 1.155 m² declarados descrevem o edifício. Os 710 m² medidos descrevem a oferta comercial. O potencial disponível de R$ 352.585,00 abrange 153 das 168 unidades livres. O aplicativo e as consultas de controle concordaram no consolidado, no P3 e na Área externa. A conferência dos valores de referência ficou em material restrito.

**Recebimentos.** A consulta administrativa ao Financeiro e a conferência das funções explicaram as somas nulas. No cenário isolado sem parcelas, baixas ou negociações, as contagens ficaram em zero e as somas `receivedCents`, `openCents` e `negotiatingCents` ficaram nulas. O contratado vem da venda. Recebido vem de baixas e o saldo em aberto vem das parcelas abertas, descontando as baixas. A [migração 0015](../../../drizzle/migrations/0015_commercial_scope.sql) fornece as contagens para distinguir falta de registros, zero e acesso restrito.

## Como testar o que os totais não mostram

- A fonte de controle combina `commercial_lot_facts_v`, `space_status_v`, `commercial_sale_records_v`, membros, políticas e referências de preço. A chave de comparação é edição e `space_id`. O comparador verifica situação, segmento, código, vínculo de desenho, área, preço, fonte, pendências, venda ativa, ocupantes, composição e agrupamento. Ele usa centavos inteiros e soma as áreas na precisão decimal da origem. A [prova negativa](../../../scripts/qa/commercial-compare.test.mjs) troca os estados de `a` e `b`. Os totais continuam iguais, mas a saída acusa `status` nos dois IDs. A prova também detecta um campo protegido a mais e distingue preço zero de ausência.
- A [leitura das telas](evidencias/telas.json) conferiu as 23 páginas de unidades, as seis páginas de vendas, as oito linhas da matriz, as cinco plantas, 68 polígonos e 68 etiquetas externas na alternativa 2D. Foram 498 ambientes internos com 503 partes, incluindo cinco multipartes. Nenhum desenho sem correspondência ou espaço fora do inventário no ensaio. Um polígono adicional de um mesmo ambiente não cria estoque.
- A autorização foi conferida na função e na interface. Administração acessou a edição e os detalhes. Comercial, consulta e operação viram a projeção permitida das 566 unidades, sem acesso à Dashboard ou à ficha comercial privada. O mapa pode sinalizar uma venda e seu grupo opaco onde a lista restrita sinaliza indisponibilidade. Nenhum grupo usou o ID do negócio como chave. Sem papel, as consultas protegidas foram negadas. A matriz atual concede todos os módulos à administração. A variação de Dashboard administrativa com campos ocultos foi testada por componentes, separadamente da prova real de RLS.
- A [prova de venda mista](evidencias/mista.json) usou o código 23 no P3 e no P13. Com `complete_scope` falso, `attributed_cents` atribuiu R$ 1.100,01 e R$ 2.000,02, respectivamente. `mixedDealsExcluded` sinaliza contratos com taxas não alocadas. Os R$ 310,03 de taxas entraram uma vez no consolidado de R$ 3.410,06. O teste cobriu ocupantes do P8, cancelamento, nova venda, as cinco situações, reserva de valor zero, navegação entre ambientes e reversão da transação.
- A evolução usa unidades com transição em `deal_events` e o fuso da edição. A origem histórica não gera uma assinatura no dia da importação. A massa inicial tem 68 vendas e zero datas de transição contabilizadas. O [cenário com eventos](imagens/historico-misto.webp) validou três datas, leitura por teclado e tabela.

## Vendas conferidas entre mapa e Dashboard

| Referência | Seleção | Área do conjunto | Espaços | Taxas | Total contratual |
| --- | --- | ---: | ---: | ---: | ---: |
| [934/2027](comparacoes.md#p3-vendido) | P3 · 90 entre 88–91 | 20 m² | R$ 4.840,00 | R$ 570,00 | R$ 5.410,00 |
| [924/2027](comparacoes.md#externo) | Área externa · 36 entre 35–36 | 454 m² | R$ 6.105,28 | R$ 1.210,00 | R$ 7.315,28 |

As duas vendas apresentavam pendência documental. No P3, a tabela da unidade é R$ 1.325,00 e a do conjunto é R$ 5.300,00. Na Área externa, a unidade mede 227 m². A referência de R$ 4.086,00 é de controle individual. A esquina está em validação. Os nomes das empresas nas imagens são fictícios. A [jornada de mapa](evidencias/mapa-fluxos.json) inclui ainda o preço fixo do P1, a venda coletiva do P8, 34 unidades no P12, o P13, o Salão, o carrinho e a volta ao mesmo canvas.
