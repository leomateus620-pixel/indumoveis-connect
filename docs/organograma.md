# Ecossistema · organograma institucional

## Composição e dados

`/ecossistema` é uma rota autenticada sem a moldura dos módulos operacionais. A cena carrega sob demanda. `AccessGate` e a permissão do destino são conferidos inclusive em links diretos. O servidor continua responsável pelo escopo e pelo acesso aos retratos.

A cena abre em uma única tela, sem paginação. A leitura começa na Presidência CCP e desce para a Presidência da Indumóveis, a Vice-Presidência, a Comissão Central e as áreas confirmadas. O eixo e a composição da Central dependem da edição consultada. O título de cada cargo vem do vínculo vigente. Na Administração, use a ficha da pessoa para a participação e a aba Organograma para confirmar ou encerrar relações de comando.

| Componente | Responsabilidade |
| --- | --- |
| `src/lib/api.ts`, `src/lib/ecosystem.ts` e `Identity` | Diretório autorizado da edição, dados normalizados por ID, miniatura privada na cena e retrato maior sob demanda na ficha. |
| `graph.ts` | Indexa pessoas e participações. `leadership` identifica os vínculos dos três cargos superiores. Somente `relations` permite ligar `office:<id do vínculo>` e `area:<id da comissão>`. Rejeita arestas inválidas, duplicadas, órfãs e cíclicas. |
| `layout.ts` | Calcula caixas a partir das métricas da fonte e da área disponível. Enquadra todas as áreas de uma vez. Compõe corredores laterais a partir da segunda fileira e armazena os IDs das relações em cada segmento compartilhado. |
| `Scene.tsx` e `ecosystem.css` | Botões e legendas em HTML, conectores em SVG sem interação, medalhões individuais ou coletivos, ícones por chave de área e tema isolado. |
| `EcosystemPage.tsx`, `Panels.tsx` e `viewport.ts` | Seleção, busca, filtros, ficha e câmera. O deslocamento aplica uma transformação comum à cena por quadro. A entrada termina em menos de 900 ms, pode ser interrompida e respeita movimento reduzido. |
| `useCaptureOrigin.ts` e rotas autenticadas | Origem interna reconhecida, usuário e posição no histórico. Ao fechar, recupera foco e rolagem quando a origem está disponível. Em acesso direto, volta ao Portal. |

A marca de coordenação posiciona a Central quando há uma única área coordenadora. Os ocupantes que já aparecem no eixo permanecem na ficha da Central. O eixo vertical fica sempre em metade da largura útil. A coluna de retratos reserva uma largura comum para separar os títulos à esquerda dos nomes à direita. A tesouraria titular e a suplente ficam em posições espelhadas abaixo da Central, sem linha de comando. Integrantes sem cargo lateral aparecem na ficha da Central, na busca e em Pessoas. O número de ocupantes não altera o alinhamento. Uma comissão com vários ocupantes apresenta o coletivo. A ficha reúne todos os vínculos da pessoa. A relação confirmada entre a Presidência CCP e a Presidência da Indumóveis liga os dois cargos no eixo. As presidências de entidades externas e as pessoas sem lotação ficam disponíveis na busca e em Pessoas, com filtros específicos. Ao fechar uma ficha fora do organograma, o foco retorna ao atalho de origem. O posicionamento visual e a associação a uma comissão não concedem permissões.

## Referências e decisões de desenho

A análise partiu de `indumoveis-connect@42dd8214` e da consulta somente para leitura a `expo-logistics-hub@7888aa9a`, em particular `docs/ecosystem-hierarchy-2026-10-12.md` e `src/features/alvorada/organizational`. A estrutura da cena, a medida das legendas, a navegação direcional, o desenho de trechos compartilhados e o relógio de entrada adaptam os conceitos de `OrganizationalEcosystem`, `organizationalLayout`, `OrganizationalNode`, `RelationshipLayer`, `useOrgGraphInteraction`, `useOrgViewport`, `presentationPlan` e `useOrgPresentation`. Controles, ficha e variantes de retrato foram comparados a `OrgControls`, `PersonDetailPanel`, `organizational-ecosystem.css` e `optimizedPortrait`.

A captura da Fenasoja e as duas páginas do estudo HTML orientaram o enquadramento, o eixo de retratos e as fileiras. As capturas anteriores mostraram o espaço ocupado pela navegação e pelo título. A referência editorial orientou a distância entre foto e legenda. A versão da Indumóveis usa marca oficial, fundo ameixa, curvas de cobre nas bordas, nomes em Plus Jakarta Sans e funções em Figtree. O movimento é nativo de CSS, SVG e DOM. Nenhuma nova biblioteca gráfica, imagem de referência ou relação deduzida do estudo entra na aplicação.

## Conferência de uso

- `/` abre a busca. Setas percorrem os nós. Enter ou Espaço abre a ficha. Home reenquadra. Esc fecha primeiro a sobreposição, depois a seleção e por fim a experiência.
- `area`, `person` e `people` preservam links internos. Uma seleção fora do escopo retorna ao conjunto. O controle Pessoas oferece leitura textual. A apresentação também passa à lista quando o tamanho do texto ou a altura impedem um encaixe seguro.
- A Agenda abre no contexto da seleção. Criar uma atividade exige seguir o fluxo próprio da Agenda. A navegação pelo organograma não salva atividades, distribui tarefas ou notifica participantes.

## Evidência local

Ensaio em Chrome com Vite e PostgREST locais, cópia autorizada da edição e variantes privadas de retratos. As capturas anteriores em 1536 × 819 e 1280 × 720 tinham dados parciais de 30 pessoas, 18 retratos e 25 áreas. A rodada final usou 33 pessoas, 21 retratos, 25 áreas, 32 vínculos e 27 relações de comando. Foram confirmados os três ocupantes do eixo, cinco integrantes na Central e os 24 ramos. As imagens e a comparação visual ficam restritas, fora do Git.

| Janela | Distribuição dos ramos | Elementos simultâneos |
| --- | ---: | ---: |
| 1536 × 819, 1460 × 890, 1440 × 900, 1280 × 720 e 1024 × 768 | 8 × 3 | 30 |
| 768 × 1024 | 6 × 4 | 30 |
| 390 × 844 e 360 × 800 | 4 × 6 | 30 |

A composição inclui quatro níveis no eixo, dois cargos laterais da Central e 24 áreas ramificadas. O rodapé conta as 30 pessoas representadas sem duplicar participações. O diretório mantém 33 pessoas, incluindo duas presidências externas e uma pessoa sem lotação. A cena usa legendas abreviadas quando o texto integral não cabe. O nome acessível, a busca e a ficha preservam a grafia completa. No celular a ficha abre abaixo do item escolhido e a câmera se desloca para preservar sua visibilidade.

O teste de alinhamento mediu dez janelas, incluindo as oito da tabela e as larguras ímpares de 1365 e 361 px. Os quatro retratos ou símbolos do eixo e os quatro conectores verticais tiveram desvio de 0 px em relação ao centro. As duas colunas de texto também ficaram alinhadas. A diferença entre as distâncias dos dois medalhões laterais ao eixo ficou abaixo de 0,02 px. A ficha com cinco integrantes foi aberta a 1460, 390 e 360 px. Foi possível consultar uma integrante sem ícone próprio, reencontrá-la na busca e recarregar a ficha.

O levantamento de caixas nas oito janelas encontrou zero cruzamentos dos segmentos com textos ou retratos alheios, zero cortes de legenda e zero controles da barra abaixo de 44 px. A revisão ajustou os retratos coletivos, o foco de retorno e a câmera no celular. Em 360 × 800 foram verificados o encontro do eixo com a barra, a separação dos aros e legendas, o zoom a 195%, o toque na última área e a volta ao enquadramento.

Foram exercitados a passagem do Portal e da Agenda para a cena e o retorno ao atalho, Comercialização → ficha → Agenda → voltar em desktop e nos dois celulares simulados, Protocolo sem e-mail, Tecnologia sem foto, busca sem acento, filtros de entidades e de pessoas sem lotação com foco restaurado, ID inválido, setas, Esc, arraste, zoom, reenquadramento e texto a 200%. O perfil sem permissão recebeu o aviso de acesso restrito sem consultar `get_ecosystem`.

`npx vitest run src/features/ecosystem/layout.test.ts src/lib/ecosystem.test.ts` passou nos 27 testes, incluindo 23 cenários sintéticos de grafo e geometria. Cobrem diretório vazio com 22 áreas, mais de 60 unidades, múltiplas participações, liderança incompleta, arestas inválidas, nomes longos, enquadramento integral e redução de espaço. Tipos com `tsc --noEmit` e ESLint dos arquivos da cena e rotas passaram.

### Medição de interação

Na rodada final em 1440 × 900, o Chrome sem interface completou 16 ciclos de abertura e fechamento com 32 seleções. O teste aguardou o primeiro quadro da ficha antes de fechar cada seleção. O p95 entre clique e quadro foi de 41,1 ms e o máximo foi de 41,7 ms. O arraste ficou próximo de 60 quadros/s no trecho medido. Na abertura observada, o primeiro nó apareceu em 290 ms a partir do acionamento, a consulta local levou 5 ms e as miniaturas locais responderam entre 290 e 294 ms após o acionamento.

A medição inicial permitia fechar a ficha antes do registro do quadro e apresentou valores isolados de 485,4 e 1.595,7 ms. A série final sincronizou cada fechamento com o quadro correspondente para evitar medir a abertura seguinte.

Após coleta de lixo nos ciclos 1, 6, 11 e 16, a contagem permaneceu em um documento, entre 451 e 455 nós e 215 ouvintes. A memória JavaScript medida passou por 13,75, 14,64, 14,98 e 15,19 MB. A elevação merece acompanhamento em sessões longas. Não houve série equivalente de desempenho anterior, teste de rede de produção, leitor de tela em hardware ou pinça em dispositivo físico. Esses números descrevem apenas o laboratório local.
