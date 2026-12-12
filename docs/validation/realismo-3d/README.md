# Parque de Exposições Alfredo Leandro Carlson

[Abrir o comparador no navegador](index.html) · [Percurso de 11,4 s](percurso.mp4) · [Órbita lenta da avenida e do P3](rasante.mp4) · [Medições](medidas/README.md)

O comparador funciona ao abrir `index.html` na pasta local. Arraste o divisor para comparar a mesma câmera. Nas imagens e nos vídeos pareados, a revisão inicial fica à esquerda. Todas as cenas foram renderizadas pelo produto. As imagens da sessão publicada e os dados de clientes ficaram fora das evidências.

![Avenida, P3 e Calçada do Arvoredo, antes à esquerda e depois à direita](comparacao.webp)

## O que mudou

| Ponto | Antes | Depois | Como conferir |
| --- | --- | --- | --- |
| Avenida dos Imigrantes | [Inicial](antes/avenida.webp) | [Final](depois/avenida.webp) | [Chapa](recortes/cobertura.png) e [horizonte](recortes/horizonte.png). A trama diagonal desaparece e as nervuras acompanham a água. |
| Pavilhão 3 | [Inicial](antes/p3.webp) | [Final](depois/p3.webp) | [Vidro](recortes/vidro.png). Três elevações preservadas, base dos vãos mais profunda, peitoril e brilho angular. O reflexo é aproximado. |
| Corredor | [Inicial](antes/corredor.webp) | [Final](depois/corredor.webp) | O relevo da chapa depende da largura aparente das nervuras, mesmo com o alvo longe. |
| Rua Brasil | [Inicial](antes/brasil.webp) | [Final](depois/brasil.webp) | [Piso](recortes/piso.png) e [copa](recortes/copa.png). Terra na pista, guia clara, juntas e folhas iluminadas. |
| Pórtico | [Inicial](antes/portico.webp) | [Final](depois/portico.webp) | [Madeira](recortes/portal.png). Veios longitudinais, luz difusa e aberturas contra o céu. |
| Banco | [Inicial](antes/banco.webp) | [Final](depois/banco.webp) | [Encosto](recortes/banco.png). Madeira sob a cobertura ocre e contato no piso. |
| Pavilhões | [Inicial](antes/pavilhoes.webp) | [Final](depois/pavilhoes.webp) | Continuidade de fachada, brilho das telhas e eixo da avenida. |
| Divisa | [Inicial](antes/divisa.webp) | [Final](depois/divisa.webp) | Rótula, clareiras, conexão da via e escala entre cidade e parque. |
| Atrás da Arena | [Inicial](antes/arena.webp) | [Final](depois/arena.webp) | [Detalhe do relevo](recortes/relevo.png). Correção dos fragmentos suspensos que apareciam à direita. |
| Orientação | [Sem números](depois/sem-legenda.webp) | [Comercial](depois/comercial.webp) | Mesmo enquadramento e mesmo build. Vendas agrupadas, percentuais e hachuras são dados sintéticos. |

Os pares foram fotografados com as mesmas configurações. As vistas principais têm 1464 × 898 pixels nativos, janela de 1536 × 1010, DPR 1, perfil Detalhada, luz Natural e movimento reduzido. WebP em qualidade 93 para as vistas inteiras e PNG sem redimensionamento para os recortes. [Poses iniciais](antes/poses.json) e [finais](depois/poses.json) registram a entrada e a posição aceita. Os limites existentes deslocam a avenida para aproximadamente [136,84, 10,88, 89,99] e a divisa para [-38,08, 215, 85,28]. No pórtico e banco o laboratório usa uma cópia da câmera de rua com o mesmo campo visual e alvo 3D explícito. Nesses dois casos, `stage` identifica a órbita de apoio. As rotas da edição continuam sujeitas à validação dos acessos.

[A verificação temporal](medidas/sincronia.json) encontrou deslocamento de zero quadro em 19 pontos do percurso, buscando o menor erro de luminância em uma janela de ±12 quadros. O vídeo usa a iluminação Quente, 25 quadros/s, uma gravação por versão e seis trechos de 1,9 s. A câmera parte da avenida, passa por pavilhões e divisa até a Arena e retorna pelo mesmo arco. A captura ocorre em nova passagem, separada da cronometragem. Os dois lados são reduzidos igualmente para exibição lado a lado. A órbita lenta varia cerca de 11 graus e retorna ao ponto inicial. As vagas perdem contraste ao longe, e parte da copa ainda tem contornos angulares. A transição das edificações para a foto aérea e o relevo distante continua limitada pelas imagens de origem. Na vista frontal do P3 ainda se vê um pequeno trecho verde junto ao primeiro vão. A intensidade do vidro muda com o ângulo, mas a vegetação refletida não reproduz cada árvore do entorno.

## Diagnóstico no produto

O diretório estava limpo em `main`, revisão `b267d6237e7e63005667fff465e44473da981e7d`, idêntica à indicada. A revisão da série A/B com GPU é `bcba8eaba1937f1f27a35f8a2e17975a289bda8a`. O trabalho segue `AGENTS.md`. A inspeção da publicação foi somente de leitura, em sessão já autorizada da edição 2027. O 3D aceitou o arrasto e as vistas Superior e Oblíqua. O painel Navegar pelo parque indicou acessos em validação. A publicação ficou fora da cronometragem.

A rota local de produção foi `/mapa` com as fixtures do projeto. O caminho passa por `src/routes/_authenticated/mapa.tsx`, `ParkPage.tsx`, `CommercialMapWorkspace.tsx` e `MapRenderer.tsx`. A planta SVG permanece interativa enquanto o Three.js carrega sob demanda. O parque montado é suspenso no interior. A chave da sessão continua incluindo usuário e edição. Leituras e permissões comerciais permanecem em `src/lib/api.ts` e nas políticas existentes.

| Evidência observada | Hipótese e contraprova | Resultado |
| --- | --- | --- |
| O SVG tardava mesmo antes do primeiro desenho 3D | Comparar marcas de autenticação, apresentação do componente e carga do renderizador em cache frio e quente | Retirado o tempo mínimo da tela de espera só no acesso direto a /mapa. A importação sob demanda da página evita outro intervalo de revelação do Suspense. A versão inicial oscilava entre dois patamares, cerca de 650 e 920 ms até o SVG frio. |
| A pausa ao entrar a mata coincidia com a preparação de piso | Substituir só os cálculos estáticos, usar a mesma ordem de desenho e comparar os PNGs | As nove capturas da primeira otimização coincidiram byte a byte com as iniciais. |
| Uma trama cruzava a cobertura da avenida | [Isolamento das camadas](recortes/diagnostico.png), por linhas. Original e sem sombra, sem albedo e sem normal, sem rugosidade e sem ambiente, anisotropia 2× e 8× | Tirar a sombra eliminou o padrão. Trocar anisotropia entre 2×, 4× e 8× ou desligar só a normal manteve a trama. O ajuste afasta a amostra receptora apenas nas faces superiores da chapa. A geometria que projeta a sombra permanece no lugar. |
| O P3 lembrava uma placa plana | Comparar o recuo e o brilho no mesmo enquadramento e no corredor | Caixilho com faces de retorno, profundidade aparente e PMREM compartilhado. O acabamento interno, a linha de árvores no reflexo e a pátina são inferências visuais. |
| O perfil Detalhada após Automática mantinha o atlas de 512 | Medir as quatro ligações do material no parque e nos clones urbanos, depois interromper a promoção | A promoção ligada chegou a 1024. O bloqueio do download manteve 512 e o gesto operacional. |
| Ao subir atrás da Arena apareciam recortes no céu | Conferir a profundidade final da reprojeção contra o raio escolhido | A amostra inconsistente cede ao relevo e ao mosaico já registrado. O recorte superior documenta a redução dos fragmentos sem recobrir a cena de névoa. |
| Uma órbita sem soltar o botão mantinha o nível compacto | Segurar o botão por toda a preparação e voltar a mover o mesmo ponteiro | A troca do nível já carregado espera até 900 ms pela pausa e pode ocorrer no próximo quadro durante a órbita. O teste também confere instância e azimute. |
| Fechar a ficha em 390 px alterava a distância de 635,76 para 650,03 | Repetir na base e registrar tamanho do palco, zoom e alvo | A legenda crescia 16 px com a seta de retorno. A volta ao tamanho original preserva a câmera restaurada. |

As referências históricas já mostravam as elevações do P3, a implantação, a arborização do leste, sombra solar armazenada, mapas KTX2 com mipmaps e a conexão de Santa Rosa. A revisão conserva essas bases. As fotos locais do Arvoredo, entre 1768 e 1775, orientaram a madeira, os globos brancos, o ocre e o pó terroso. Nenhuma foto foi incorporada à textura. As proporções do desenho não constituem levantamento métrico.

## Medições

| Perfil e HTTP | Buffer | n por versão | 3D com gesto (ms) | Ganho | Cena completa (ms) | Ganho |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| M5 · Detalhada · frio | 1464 × 898 | 5 | 1.115,1 → 478,7 | 2,33× | 2.581,0 → 1.215,1 | 2,12× |
| M5 · Detalhada · quente | 1464 × 898 | 5 | 1.060,8 → 384,6 | 2,76× | 2.497,2 → 1.151,0 | 2,17× |
| M5 · Automática · frio | 1464 × 898 | 5 | 1.117,5 → 468,8 | 2,38× | 2.516,4 → 1.218,5 | 2,07× |
| M5 · Automática · quente | 1464 × 898 | 5 | 1.062,4 → 381,5 | 2,78× | 2.461,7 → 1.125,3 | 2,19× |
| M5 · Leve, 390 px · frio | 390 × 709 | 5 | 1.375,2 → 462,0 | 2,98× | 2.526,4 → 865,5 | 2,92× |
| M5 · Leve, 390 px · quente | 390 × 709 | 5 | 1.057,9 → 374,8 | 2,82× | 2.146,2 → 788,7 | 2,72× |
| Sem gesto inicial · Detalhada · frio | 1464 × 898 | 5 | — → — | — | 2.547,0 → 1.160,1 | 2,20× |
| Sem gesto inicial · Detalhada · quente | 1464 × 898 | 5 | — → — | — | 2.471,0 → 1.085,9 | 2,28× |
| Sem diagnóstico · Detalhada · frio | 1464 × 898 | 1 | 1.114,3 → 464,2 | 2,40× | 2.529,4 → 1.230,7 | 2,06× |
| Sem diagnóstico · Detalhada · quente | 1464 × 898 | 1 | 1.084,0 → 370,1 | 2,93× | 2.467,1 → 1.136,6 | 2,17× |

**Os dois tempos ficaram abaixo da meta de aceleração de 10×.** Em Detalhada fria, o ganho foi de 636,4 ms até a resposta e 1.365,9 ms até a cena completa. A meta exigiria 111,5 e 258,1 ms. O SVG sozinho levou 132,7 ms no candidato e o primeiro desenho 3D levou 388,4 ms.

### Como ler os resultados

- Apple M5, 16 GiB, macOS Darwin 25.6.0, Chrome 158.0.8127.108, WebGL 2 via ANGLE Metal no hardware. O perfil Leve móvel roda em 390 × 844 no mesmo M5. Só a janela e os eventos são emulados. Movimento reduzido, dia Natural, seis segmentos de teste com 30% vendidos e sem dados pessoais. Não houve medição física de celular, energia ou monitor por fotodiodo.
- [Medições por execução, quartis e fatores](medidas/README.md). Cinco pares intercalados A/B, B/A em processos novos de navegador. Em cada lado o segundo acesso reutiliza o cache HTTP do contexto após sair para uma página vazia. A série sem diagnóstico é uma contraprova adicional de um par. O perfil Automática escolheu Equilibrada durante toda a série. O nível regional final foi detalhado nos dois perfis de desktop e compacto no Leve. A série fria começa com cache HTTP novo. O cache do SO e do driver não foi purgado.
- **42 de 42** aberturas válidas em cada revisão, incluindo voltas com cache quente e contraprova. Nenhum retorno a 2D na série 3D. A fixture de cache substitui somente as leituras de backend e deixa o HTTP de ativos nativo, com fontes externas bloqueadas. As demais validações com interceptação Playwright não representam cache HTTP quente.
- O relógio começa na navegação direta. A marca do SVG vem da aplicação. O teste espera palco `ready`, canvas `data-map-ready="true"` visível e frames reais. Inicia o arrasto na primeira oportunidade do roteiro. Registra a entrada de confiança, a fila, o primeiro quadro com incremento de frame e mudança de azimute, e a primeira observação por requestAnimationFrame. A apresentação é uma aproximação. Não há confirmação de varredura pelo compositor. Instantes antes da entrada incluem a automação.
- A cena exige ambiente preparado, vegetação e bosque, nível regional efetivamente desenhado igual ao solicitado, laços estabilizados e ausência de falhas. A amostra de movimento usa 72 passos de arrasto após a estabilização. As falhas intencionais são verificadas separadamente. A marca de diagnóstico `scene-drawn` exige também textura PBR, mapas do terreno e fim das transições.
- Em 2.987 intervalos por versão, os acima de 33,3 ms caíram de 5 para 2. O pior foi de 37,1 para 36,0 ms. Nenhum intervalo acima de 50 ms ou tarefa longa durante o arrasto estabilizado. A preparação ainda tem tarefas longas. Em Detalhada fria, a maior caiu de 493 para 156 ms e a soma de 970 para 384 ms. O p95 de resposta durante o arrasto ficou em 31,3 ms. O p95 dos intervalos ficou em 17,3 ms nas duas versões e o p99 passou de 17,60 a 17,53 ms. No Leve frio foram 17,10 e 17,39 ms no candidato.
- As consultas `EXT_disjoint_timer_query_webgl2` são assíncronas e descartam amostras inválidas. Em Detalhada fria a mediana de GPU passou de 5,07 para 5,64 ms e a CPU por quadro de 1,50 para 1,55 ms. No quente a GPU passou de 6,12 para 5,07 ms. No Leve frio o custo da GPU subiu de 3,17 para 3,92 ms e no quente de 3,91 para 3,97 ms. Há variação entre séries e aumento de custo em parte das condições. O ganho demonstrado está sobretudo na abertura. O p95 do arrasto permaneceu dentro das metas no ensaio final.
- As chamadas de desenho em Detalhada ficaram em 205, triângulos de 526.134 para 529.448 e programas de 50 para 54. O pico de texturas estimado passou de 150.214.013 para 150.279.549 bytes, diferença de 65.536. A maior parcela é a coexistência das texturas regionais, 127.887.968 bytes. A preparação explícita dessas texturas ocupou 280,3 ms de chamadas distribuídas na carga. A mediana de compilação essencial ficou em 47,6 ms. A medição não separa cada etapa interna do driver. Os registros brutos guardam a duração das compilações, chamadas de envio, eventos do worker e estimativas de recursos. Não há leitura direta de VRAM.
- O corpo essencial [antes](antes/bundle.json) tinha 320.010 bytes gzip e [depois](depois/bundle.json) ficou em 491.234 de 3.145.728 permitidos. Na navegação fria detalhada, a transferência observada passou de 5.694.691 para 5.878.880 bytes. Destes, 4.864.835 começaram após a liberação dos controles na versão final. É um custo adicional relevante em rede lenta. O servidor local tem latência muito menor que a internet. O atraso de textura é testado em uma série à parte.
- [Antes em movimento](antes/movimento.webp) e [depois](depois/movimento.webp), com capturas após [100](depois/repouso-100.webp), [300](depois/repouso-300.webp) e [1000 ms](depois/repouso-1000.webp). Os arquivos de verificação guardam o início e o fim de cada captura. Não se aplicou nitidez artificial. O buffer não mudou na trajetória normal.

### Etapas e contraprovas

| Etapa, Detalhada fria | Interativo | Completa | Decisão |
| --- | ---: | ---: | --- |
| Base na última série pareada | 1.115,1 ms | 2.581,0 ms | Inclui a espera mínima de rota e a importação aninhada. |
| Topologia, cidade, fila e espera de rota | 774,6 ms | 1.745,0 ms | As nove câmeras continuaram idênticas. |
| Entrada direta do componente, preparação sobreposta e projeções | 468,8 ms | 1.230,3 ms | Reutilizar o tempo recuperado para a iluminação e os acabamentos. |
| Primeiro visual | 465,3 ms | 1.216,8 ms | Investigar custo de GPU e fragmentos sobre o horizonte. |
| Leitura ORM compartilhada e verificação de profundidade | 466,2 ms | 1.198,1 ms | Manter correção do horizonte. Em Automática fria a GPU mediana passou de 4,65 para 4,50 ms nessa iteração. |
| Final com correções de retorno e órbita longa | 478,7 ms | 1.215,1 ms | Primeiro gesto real e camadas completas, sem reduzir pixels. |

Cada etapa tem cinco execuções frias e cinco quentes no mesmo host. As etapas intermediárias são exploratórias. Os dois primeiros candidatos foram medidos em sequência, os seguintes com alternância. Nas séries anteriores a mediana inicial variou conforme o atraso da rota. A tabela principal usa exclusivamente o último par de builds. [Hashes e equivalência das nove imagens](medidas/builds.json), [primeiro visual](medidas/primeiro-visual.json.gz), [refino](medidas/refino.json.gz) e [dados finais com as duas otimizações isoladas](medidas/trials.json.gz).

Na versão final, em Detalhada fria, as etapas instrumentadas de pavimento, Arvoredo e arquitetura consumiram respectivamente 6,2, 25,9 e 42,0 ms de mediana. Vegetação do parque e bosque usaram 6,6 e 11,6 ms. A montagem urbana incluindo cedências levou 124,6 ms. Durante a amostragem do arrasto, os totais de projeção de rótulos, percentuais e LOD foram 14,0, 5,7 e 4,2 ms. Testes de colisão estão incluídos nos rótulos e matrizes na passagem que os usa. Não foram cronometrados isoladamente. Houve três atualizações de sombra no perfil detalhado, sem aumento de resolução.

## Construção e recursos

- `parkSnapshot.test.ts` gera e verifica a versão 1 do retrato estático. O SHA-256 considera entidades e arquivos de entrada. O teste compara a serialização e o conteúdo completo, incluindo ordem, IDs e coordenadas. O cálculo parte de `PARK_RENDER_ENTITIES`, das fundações e de `createPavement` com Benvenuto e Imigrantes abertos ao sul. O acréscimo de acostamento aos passeios é conferido na topologia final. São 506 células de concreto, 32 juntas, 758 recortes de asfalto urbano, 53 passeios, 113 trechos de cascalho, 58 árvores selecionadas para os lotes e 202 registros de bosque contextual. Estes últimos são uma camada específica.
- `parkSnapshot.ts` interpreta o JSON uma vez no pacote tardio do renderizador. A geração original e o cache do bosque ficam disponíveis para recuperação. O retrato não contém vendas, contratos nem estado de sessão. A inclusão da base de pavimentação e da seleção dos lotes eleva o total para 708.751 bytes e 165.860 gzip. A mediana da leitura de JSON residente no Chrome foi 1,1 ms.
- [Ensaio com cinco workers frios](medidas/worker.json). O pacote autônomo do ensaio, incluindo recursos incorporados pelo Vite, ficou em 625.080 bytes gzip. Com código já local, o cálculo e a entrega da geometria estática levaram 428,4 ms, ou 517,9 ms incluindo a geração e transferência dos buffers urbanos. Diferença numérica máxima de 1,42 × 10⁻¹⁴ entre Chrome e a fonte Node, sem diferença de ordem, ID ou forma. A verificação em Node exige igualdade estrita. Os dados do worker ilustram custo de geração e cópia. Não incluem apresentação na GPU nem uma implementação urbana exclusiva de worker.
- `urbanContext.ts` descarta bloqueadores por retângulo antes do recorte exato. `urbanIndex.ts` usa uma tabela numérica e compara todos os atributos quantizados a 10⁻⁶ antes de reutilizar o primeiro vértice. O teste confronta os índices e atributos de cada malha com `mergeVertices`. A montagem preserva 39 casas, materiais, cortes, ordem de triângulos, intervalos persistentes do LOD e pisos de caminhada. A construção local publica conjuntos completos, cede entre lotes após cerca de 5 ms e libera o grupo parcial em cancelamento. Uma etapa indivisível pode exceder esse alvo.
- [Ensaio de CPU](medidas/urban.json). Uma montagem fria e seis medições aquecidas em Node. As medianas aquecidas caíram de 232,09 para 114,13 ms, aproximadamente 2,03×. Os buffers mantiveram o mesmo hash, com 4.315.770 bytes e 1.497.573 gzip. Evitamos baixar essas malhas inteiras. Esses números não se somam ao tempo do navegador.
- `MapRenderer.tsx` prepara programas independentes em paralelo, separa o primeiro desenho do momento de liberação dos controles e registra o primeiro desenho completo de diagnóstico. A projeção de rótulos pode ser reutilizada com câmera estável. A ordenação da vegetação calcula distâncias quadráticas uma vez por grupo quando o alvo muda. Continuam ativos os limites de pixels, o orçamento de triângulos, a histerese, a redução de movimento e as escolhas manuais.
- `pbrAtlas.ts`, `surfaceMaterials.ts` e `photoArchitectureKit.ts` usam cor em sRGB, dados lineares, oclusão em R e rugosidade em G da mesma leitura. A metalicidade continua escalar. O atlas 4 × 2 com margem de 1/16 entrega 112 ou 224 texels úteis por célula. As faces fotográficas repetem chapa a cada 1,4 unidade de desenho e os demais acabamentos a cada 2,8. A pegada projetada controla o relevo, com derivadas antes de `fract`, limite na borda e anisotropia 2×. A sombra solar continua com 1024². Os controles de céu, reflexos e luz continuam compartilhados.
- `arvoredo.ts`, `arvoredoPaving.ts`, `arvoredoWood.ts`, `vegetation.ts` e `groundVariation.ts` alteram copa, variação por instância, palmeiras, sombra de contato e transições da pista. `daylight.ts`, o gerador de céu e a paleta usam formas procedurais do projeto. O panorama rico continua com 1024 × 512, o simples com 64 × 32 e a fonte de reflexo com 512 × 256. Não há novo download externo. Atribuições mantidas para [OpenStreetMap](https://www.openstreetmap.org/copyright) e [fontes da paisagem](../../../public/landscape/santa-rosa/creditos.txt), incluindo INPE, Copernicus e ESA.

## Verificação

- **409 testes passaram em 58 arquivos** do mapa, incluindo equivalência do piso e dos buffers indexados, descarte, atlas e órbita contínua. Passaram também a compilação de produção, a verificação TypeScript, o ESLint dos arquivos alterados, a auditoria de fontes e a auditoria de pacote. A auditoria encontrou 68 lotes externos e 18 limites esquemáticos. O Vite avisou sobre dependências e APIs descontinuadas em outras áreas. A cópia local não serve os logotipos do portal em `/__l5e/` e as fontes externas foram bloqueadas. O canvas do mapa é local.
- [Roteiro inicial](antes/checks.json) e [final](depois/checks.json). No canvas de 1368 × 788, o clique em (707, 328) abriu o lote 36 nos dois builds. Em dez idas ao P3 com a planta interna aberta, o retorno conservou instância, posição da câmera, um contexto ativo e o total estimado de texturas do parque. A mediana da volta foi de 261,3 para 255,7 ms, ganho de 1,02×. O contador acumulado inclui contextos criados e descartados pelo interior.
- Em cinco reentradas a partir de Financeiro na mesma sessão, a mediana de clique até controles foi de 231,9 para 246,0 ms, piora de 14,1 ms. Até completar o arrasto de sete passos passou de 555,6 para 417,6 ms, ganho de 1,33×, e até estabilizar a cena de 1.664,6 para 1.229,3 ms, ganho de 1,35×. Esses tempos incluem esperas do roteiro e a reabertura do componente. A regressão do marco de controles ficou restrita à reentrada com módulos residentes. A variabilidade está registrada por ensaio e não se isolou uma causa.
- [Navegação](medidas/navegacao.json) passou em 17 verificações, incluindo arrasto, roda e pinça emulada, teclado, retorno com seleção e rotação da janela. [Vendas](medidas/vendas.json) verificou 25,6% em 3D e em planta móvel. A fixture agrupada sem WebGL mostrou 27 polígonos hachurados e localizou P1 junto à Calçada. O teste sem WebGL confirmou duas falhas de criação seguidas de nova falha na tentativa manual, com retorno ao SVG. Por escolha do usuário, 3D → 2D → 3D voltou a aceitar arrasto após fechar o menu. Repetimos isoladamente essa última sequência porque o roteiro tentava arrastar com o menu sobre o mapa. A visibilidade oculta foi simulada por evento, com zero quadros em 450 ms. Congelar e descongelar via CDP no navegador sem janela não gerou evento de visibilidade.
- O limite de 4.500 ms continua descontando aba oculta e gesto no SVG. A falha de criação do contexto comporta uma tentativa automática. Expiração da preparação e taxa de quadros baixa sustentada levam à planta por caminhos distintos. A perda forçada do contexto após atrasar texturas em 1.200 ms foi recuperada com nova instância. Os casos individuais `mapPbr=fail`, `mapSky=fail`, `mapEnvironment=fail`, `mapSurfaceMaps=off` e `mapTerrainMaps=off` mantiveram navegação e não emitiram o marco de cena integral. O ensaio de promoção interrompida permaneceu em 512. Não houve simulação de uma rede móvel completa.
- [Percurso inicial](antes/journey.json) e [final](depois/journey.json). Quatro condições com uma passagem cada, 685 intervalos por passagem, p95 final de 16,7 ms, buffer e nível estáveis durante a órbita. Em Detalhada fria os arquivos regionais transferiram 3.567.054 bytes e em Leve 1.195.722. As duas repetições quentes transferiram zero bytes regionais. Em janela 2560 × 1440, Detalhada usou 2370 × 1265. Em 1440 × 900 com DPR 2 emulado, usou 2282 × 1314. O teto de 3 milhões de pixels continua perceptível nessas duas configurações.
- [Pressão induzida inicial](antes/pressure.json) e [final](depois/pressure.json). Sob 153 injeções de 41 ms em Automática, a resolução permaneceu estável no gesto e caiu depois de 1318 × 704 para 1186 × 633 em ambas, mantendo o nível regional detalhado. Não se demonstrou recuperação até a resolução de partida nos 1.550 ms de observação. [Preferência de energia](medidas/energia.json) foi explorada em um par frio e quente, 180 passos cada, sempre no M5. O p95 frio ficou em 17,6 ms com `low-power` e em 17,0 com `high-performance`. Sem medida de potência nem segunda GPU, conservamos a configuração original.
- [Realismo e terreno](medidas/smoke.json) passaram nos dois casos principais de cada roteiro sobre a GPU, incluindo a preparação durante um gesto prolongado. Também foram executados [bosque](medidas/bosque.json) e [iluminação](medidas/luz.json) na etapa visual e navegação e vendas após o ajuste do retorno. Essas verificações complementares usaram versões intermediárias identificadas nos relatórios. Os pares de desempenho, a checagem de materiais, os gestos de abertura, os dois testes de pressão, a trajetória e as nove poses foram conferidos novamente na versão da série A/B. Os vídeos vieram da etapa visual anterior ao ajuste da espera em órbita. Os nove PNGs dessa etapa coincidiram com os do build final.
- [SwiftShader inicial](antes/swiftshader.json) e [após o ajuste visual](depois/swiftshader.json). A primeira captura na referência chegou aos controles em 5.075 ms desde a navegação. A segunda excedeu o prazo de preparação e só chegou ao 3D na repetição manual. As repetições exploratórias variaram com a carga do host. O driver não forneceu compilação paralela. A revisão `71d0942` pede `willReadFrequently` nos canvases de letreiros e números exclusivamente sob rasterização por software para evitar leituras de volta da GPU. [Três pares alternados](medidas/software.json) com relógio nas chamadas WebGL já existentes, sem chamar `finish`, mostraram uma redução de 3.696 para 1.915 ms na soma mediana de chamadas de `getProgramInfoLog` acima de 30 ms observadas na janela de 6,7 s. A janela trunca alguns ensaios. O tempo inclui trabalho anterior na fila do driver e não representa exclusivamente a compilação.
- **Falha de abertura por software sob carga**. Nas cinco tentativas adicionais em 1366 × 768, houve 0 de 5 partidas diretas e 5 de 5 retomadas manuais em 3D. A restauração Automática → Leve → Automática pelo roteiro de software falhou esperando o estado inicial `ready`. O ajuste reduz parte da espera, mas a inicialização no SwiftShader ainda pode ultrapassar o orçamento. Esses ensaios não entram na estatística de hardware. Os 4.500 ms são de preparação visível e desimpedida, com verificação periódica que pode atrasar se a thread principal estiver bloqueada.
- A revisão de software deixou inalteradas as nove imagens nativas na GPU, conferidas pixel a pixel pelos hashes dos PNGs. O [pacote entregue](depois/bundle-software.json) ficou em 491.269 bytes gzip, 35 a mais que no A/B. A série primária de 42 aberturas por versão foi encerrada antes dessa mudança exclusiva do caminho de software. Em [uma contraprova no M5 com carga concorrente](medidas/controle.json.gz), 3D e cena completa levaram 793 e 1.915 ms com cache frio, 459 e 1.559 ms com cache quente. A carga concorrente impede estimar um fator comparável nessa rodada.
- Permanecem sem validação um celular físico, consumo elétrico, temperatura, memória total do driver, tempos individuais de decodificação, custo isolado de sobreposição alfa, cobertura em cada mip das folhas, rastreamento do compositor e passeio geolocalizado. A navegação automatizada usou as permissões da fixture. Não houve mudança de permissão nem operação comercial no ambiente publicado.

### Como reproduzir

Use Node 24, dependências do projeto instaladas, Chrome e Playwright acessível ao Node ou via `PLAYWRIGHT_MODULE`. O laboratório lê a origem pública `VITE_SUPABASE_URL` no `.env` correspondente ao build para interceptar os pedidos. Use o mesmo arquivo de ambiente nos dois lados. O gerador do panorama requer Python com NumPy e Pillow. Neste host foram usados Node 24.24.0 e Vitest 4.1.12. O npm e dependências ausentes na instalação local foram disponibilizados em diretório ignorado, sem mudar os manifestos.

```sh
python3 scripts/build-commercial-daylight.py
MAP_REBUILD_PARK=1 node_modules/.bin/vitest run src/features/commercial-map/parkSnapshot.test.ts
MAP_BENCH=1 node_modules/.bin/vitest run src/features/commercial-map/parkSnapshot.test.ts
node_modules/.bin/vitest run src/features/commercial-map --maxWorkers=3
node_modules/.bin/tsc --noEmit --pretty false
node_modules/.bin/eslint $(git diff --name-only b267d62 HEAD | grep -E '\.(tsx?|mjs)$')
npm run build
node scripts/commercial-map-source-audit.mjs
node scripts/commercial-map-bundle-audit.mjs artifacts.local/realismo-3d/bundle.json
```

Gere também o build de `b267d62` em diretório separado. Congele cada pasta de saída. Inicie cada servidor em seu próprio terminal a partir da cópia com os roteiros novos. Ajuste os caminhos das duas saídas.

```sh
MAP_HTTP_CACHE=1 node scripts/serve-commercial-map-build.mjs 4313 /caminho/antes/.output
MAP_HTTP_CACHE=1 node scripts/serve-commercial-map-build.mjs 4321 /caminho/depois/.output
```

Execute as séries sem outras cargas em paralelo. A comparação grava as amostras compactadas e o resumo em `artifacts.local/pares/report`. Os ensaios gráficos ficam separados dos ensaios de tempos.

```sh
node scripts/commercial-map-pairs.mjs artifacts.local/pares http://127.0.0.1:4313 http://127.0.0.1:4321
export MAP_BROWSER_GPU=hardware
for fase in before after
do
  porta=4313
  if [ "$fase" = after ]; then porta=4321; fi
  export MAP_BASE_URL="http://127.0.0.1:$porta" MAP_LANDSCAPE_PHASE="$fase"
  export MAP_ARTIFACT_DIR="artifacts.local/realismo-3d/$fase"
  MAP_LANDSCAPE_TASK=journey node scripts/commercial-map-landscape-validation.mjs
  MAP_LANDSCAPE_TASK=pressure node scripts/commercial-map-landscape-validation.mjs
  SWEEP=1 ABLATE=1 node scripts/commercial-map-exterior-views.mjs
  node scripts/commercial-map-exterior-checks.mjs
done
node scripts/commercial-map-worker-bench.mjs
MAP_REALISM_HARDWARE_SMOKE=1 MAP_REALISM_EXPECTED_HOUSES=39 node scripts/commercial-map-realism-validation.mjs
MAP_TERRAIN_HARDWARE_SMOKE=1 MAP_REALISM_EXPECTED_HOUSES=39 node scripts/commercial-map-terrain-validation.mjs
MAP_DAYLIGHT_RUNS=1 MAP_DAYLIGHT_SKIP_BENCH=1 MAP_DAYLIGHT_SKIP_REENTRY=1 MAP_DAYLIGHT_POSES=superior,arvores,fachada,horizonte node scripts/commercial-map-daylight-validation.mjs
node scripts/commercial-map-navigation-validation.mjs
node scripts/commercial-map-sales-progress-validation.mjs
node scripts/commercial-map-east-woodland-validation.mjs
MAP_BROWSER_GPU=software MAP_REALISM_SOFTWARE_RESTORE_ONLY=1 node scripts/commercial-map-realism-validation.mjs
```
