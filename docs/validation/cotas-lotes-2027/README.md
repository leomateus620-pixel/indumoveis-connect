# Cotas dos lotes externos · Indumóveis 2027

A frente acompanha a Rua Brasil. Na vista superior fica acima do 45 e abaixo do 59. O tracejado da lateral começa na divisa esquerda da prancha. O dourado identifica a seleção. Abra cada imagem em tamanho natural para conferir os terminais e a área no centro.

| Vista | Lote 45 · quadra J | Lote 59 · quadra L |
| --- | --- | --- |
| Superior | [![45 superior](45-superior.jpg)](45-superior.jpg) | [![59 superior](59-superior.jpg)](59-superior.jpg) |
| Oblíqua | [![45 oblíqua](45-obliqua.jpg)](45-obliqua.jpg) | [![59 oblíqua](59-obliqua.jpg)](59-obliqua.jpg) |
| 3D | [![45 em 3D](45-3d.jpg)](45-3d.jpg) | [![59 em 3D](59-3d.jpg)](59-3d.jpg) |
| Sem seleção e sem ficha | [![45 sem ficha](45-sem-ficha.jpg)](45-sem-ficha.jpg) | [![59 sem ficha](59-sem-ficha.jpg)](59-sem-ficha.jpg) |

## Celular com a ficha aberta

| Lote | Superior | Oblíqua | 3D |
| --- | --- | --- | --- |
| 45 | [![45 superior no celular](45-celular.jpg)](45-celular.jpg) | [![45 oblíqua no celular](45-celular-obliqua.jpg)](45-celular-obliqua.jpg) | [![45 em 3D no celular](45-celular-3d.jpg)](45-celular-3d.jpg) |
| 59 | [![59 superior no celular](59-celular.jpg)](59-celular.jpg) | [![59 oblíqua no celular](59-celular-obliqua.jpg)](59-celular-obliqua.jpg) | [![59 em 3D no celular](59-celular-3d.jpg)](59-celular-3d.jpg) |

## Demais verificações

| Cena | Resultado |
| --- | --- |
| [17 · Rua Uruguai](17-superior.jpg) | 203 m², frente de 11,3 m e lateral de 18 m. |
| [14](14-superior.jpg) e [28](28-superior.jpg) | 243 m² cadastrados em cada lote. Nenhuma aresta recebeu uma medida presumida. No 13, o símbolo de venda continua ao lado do número. |
| [Zoom no 45](45-zoom.jpg) e [clique no 46](46-selecao.jpg) | O centro da anotação segue a projeção do lote. O clique atravessa o texto e seleciona o vizinho. |
| [Distância intermediária](59-intermediario.jpg) | Áreas e números onde cabem. Os lotes 43 e 44 mantêm hachura e situação, sem repetir área de grupo. |
| [Visão geral](distante.jpg) | Nenhum bloco de área ou cota visível. |
| [Planta 2D sem WebGL](59-planta.jpg) | Mesmos rótulos, mesma frente sul e mesma lateral esquerda do 59. |

## Diagnóstico e revisão

Em 21/12/2026, o módulo público de [Mapa](https://indumoveisapp.com/mapa) `MapRenderer-C7wv1oo4.js` e o da compilação local de `c5a1c6732797df72cf5c24e77a4a4dd7e4ff6112` tinham o mesmo SHA-256, `85af2ce707ec5882f6cdd6066c2468d07f0d0acb9a565cf41bc3120fc39fb13b`. A comparação identifica o renderizador servido. Não atribui uma revisão ao restante do site.

- A consulta de leitura da edição ativa confirmou 94 registros de cotas para 47 lotes. O 45 e o 59 têm frente e lateral confirmadas, rua e área. A camada recebia o retorno de `edgeMeasure`. O registro documenta o módulo da quadra na V1. Não houve levantamento individual novo.
- Na reprodução local da base, a troca de 3D para Superior projetou a frente do [45](antes-45-superior.png) em y = −9,905 px, acima da janela do mapa. O [59](antes-59-superior.png) tinha apenas valores junto às bordas. A lateral podia ficar à direita. O corte de 0,62 rad retirava a camada na vista [Oblíqua do 45](antes-45-obliqua.png) e do [59](antes-59-obliqua.png). O centro só exibia o número.
- Os primeiros exemplos com auditoria correspondem à estrutura anterior de `ExternalFacts`, presente em `1086ab2`. Na base comparada, a ficha já usava `CommercialEvidence` na variante `map`. A ficha externa agora também evita repetição de setor, valor de mesmo escopo, versão e referências de origem nos detalhes. Os testes mantêm a rastreabilidade na variante de auditoria.
- O preview local usa a revisão `ab81d0f40f56d678ca77cecdbee483af52414f3b` e o módulo `MapRenderer-B-Gc7d9r.js`, SHA-256 `e3822f164d1f1be4db8ff8fabec9ae4b22dffd4f456f654526af560ef6514583`. A prancha V1 fornecida corresponde à página 1 da referência de geometria, SHA-256 `5f00945cc6ed5af18cbfc83be5334cd4a17850f6d9e356203268f197a50d35d0`. Veja a [relação das quadras e exceções](../../commercial-intelligence-2027.md#medidas-de-frente-e-lateral-migração-0029).

## Como reproduzir

A partir da raiz do projeto com dependências instaladas, Node 24 e Playwright com Chromium disponível, gere o build e inicie o adaptador local em um terminal.

```sh
node_modules/.bin/vite build
node scripts/serve-commercial-map-build.mjs 4243
```

Em outro terminal, rode as verificações.

```sh
MAP_ARTIFACT_DIR=artifacts.local/cotas-lotes-2027 MAP_BASE_URL=http://127.0.0.1:4243 node scripts/commercial-map-dimensions-validation.mjs
node_modules/.bin/vitest run --maxWorkers=3 --testTimeout=30000
node_modules/.bin/tsc --noEmit
```

O [laboratório do mapa](../../../scripts/commercial-map-dimensions-validation.mjs) intercepta autenticação e respostas de dados no navegador local. Os IDs, as situações e os valores comerciais são de teste. As geometrias são da aplicação e as medidas seguem as faixas documentadas na revisão 0029. As imagens de comparação mostram a janela inteira. As 22 capturas da revisão mostram o componente do mapa, incluindo a barra e a ficha. Nenhuma anotação foi desenhada depois da captura.

Verificação em Chromium, com janelas de 1366 × 800 e 390 × 844 CSS px, qualidade leve e movimento reduzido para as capturas. A abertura também foi conferida com movimento ativo no 45. O celular foi simulado. Não houve sessão autenticada de produção ou teste em aparelho físico.

Passaram 972 testes em 133 arquivos. O navegador verificou a prioridade do selecionado, a posição das duas cotas, os traços e terminais, a projeção da área, a troca de seleção, a ausência de referências na ficha e a manutenção do canvas sem novas requisições ao banco durante os movimentos verificados. A suíte inclui a inversão do anel nas 47 frentes, rotações, a divisa alternativa quando a esquerda sai da janela e a assinatura original da cena do parque.

### Referências aplicadas à ficha externa

As treze referências orientaram decisões de composição, movimento e interação. A ficha usa os componentes, o CSS e os ícones já presentes no projeto. A medição continua independente das animações.

| Referências | Decisão de projeto |
| --- | --- |
| [affectUI](https://github.com/flohoeller/affectui) | Situação com texto e cor, ação primária destacada e detalhes com teclado e retorno de foco. |
| [Motion](https://github.com/motiondivision/motion) e [Anime.js](https://github.com/juliangarnier/anime) | Entrada curta por seleção. As medidas entram 35 ms após o título e os valores aos 65 ms. A preferência de movimento reduzido elimina a sequência. |
| [Remotion Skills](https://github.com/remotion-dev/skills), [Manim](https://github.com/ManimCommunity/manim) e [Motion Canvas](https://github.com/motion-canvas/motion-canvas) | Sequência de leitura da identificação para a área, as direções e os valores. Os números estão completos desde a primeira renderização, sem contagem animada. |
| [Lottie Web](https://github.com/airbnb/lottie-web) e [gifenc](https://github.com/mattdesl/gifenc) | A análise de reprodução e paleta levou à escolha de ícones vetoriais e uma paleta curta, sem mídia em repetição sobre o mapa. |
| [Konva](https://github.com/konvajs/konva), [Two.js](https://github.com/jonobr1/two.js) e [LUME](https://github.com/lume/lume) | Os controles e o texto da ficha continuam em HTML, separados da câmera. As duas projeções do terreno compartilham rótulos e valores. |
| [Shifty](https://github.com/jeremyckahn/shifty) e [TweenJS](https://github.com/CreateJS/TweenJS) | Curva de desaceleração e transição de opacidade e deslocamento com duração limitada ao início da seleção, sem um segundo ciclo de renderização. |
