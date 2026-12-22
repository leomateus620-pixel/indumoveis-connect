# Registro territorial e limites de interpretação

[Voltar à prévia](README.md) · [Inventário por intervalo e lado](inventario.csv) · [Perfil longitudinal](perfil.csv) · [Uniões e lacunas](cobertura.json) · [Geometria verificada](geometria.json)

## De onde vêm as coordenadas

O ponto de partida do trabalho foi a revisão `854f31e`. A conferência do apêndice foi repetida ao final. Os controles de referência permaneceram iguais, com os valores arredondados a seguir.

| Controle | Resultado |
| --- | --- |
| A projetado, X e Z | −513,719 e −215,867 |
| Centro do anel, X e Z | −48,455 e 96,928 |
| B projetado, X e Z | 145,524 e 100,662 |
| Trecho vetorial de referência disponível originalmente | 1.074,203 m |
| Distância reta de A ao primeiro ponto desse trecho | 607,256 m |
| Pino B até o nó OSM da entrada | 7,328 m |

O [extrato de 22/12/2026](../../../scripts/santa-rosa/arrival-osm.json) contém nós, vias, versões, datas, atributos selecionados, endereço da [consulta ao OSM](https://api.openstreetmap.org/api/0.6/map.json?bbox=-54.4805,-27.8600,-54.4720,-27.8415) e SHA-256 da resposta antes da redução. A extração omite os dados dos editores. A seleção de dados viários e os eixos derivados são distribuídos sob a [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), © [colaboradores do OpenStreetMap](https://www.openstreetmap.org/copyright).

- A Tuparendi usa `891242799 → 1547027379 → 891242801 → 1236980174 → 447054088`. O gerador verifica a conexão e os 21 vértices da última via contra a [referência anterior](../../../scripts/santa-rosa/frontage-roads.geojson). A via da ponte cruza o curso `585996134`. O segmento correspondente fica entre 145,2 e 165,5 m. As dimensões das proteções são estimadas.
- O carro começa na faixa da direita, com referência 14 m antes do nó `2129522111`. A linha de retenção está a 4 m do centro inicial, a cerca de 1,82 m do para-choque. A [Prefeitura](https://prefeitura.santarosa.rs.gov.br/?p=13275) documentou o cruzamento e a botoeira em março de 2025. A posição exata de cada foco, do acionador e da pintura precisa de confirmação.
- Em 1.122,39 m a superfície nova se une ao piso urbano. A rota passa por `891242797`, partes de `833033189` e `949273418`, `1553497179` e `953262435`. Os arcos seguem a ordem dos nós. O braço inverso `1553497180` e o acesso da Rua Brasil ficam fora da sequência dirigida.
- O anel começa em 1.278,92 m e termina em 1.314,43 m. A avenida é alcançada em 1.366,04 m. O destino usa a cobertura e as guaritas de [MAIN_GATE_PORTAL](../../../src/features/commercial-map/permanentParkLayout.ts), com folga longitudinal de 1,55 m à frente do carro na posição de projeto. A cena preserva o [A3](../portao-03-2027/) e a identidade Indumóveis. Não há passagem pelo gradil ou extensão pelo trecho restrito da Rua Brasília. A escolha do vão para enquadramento não define o sentido de operação durante a feira.

## Escala e relevo

O modelo físico aplica o mesmo fator `K = 0,4548161444281484` nos três eixos. As coordenadas de simulação estão em metros no plano XZ girado do projeto. A conversão entre longitude/latitude, leste/norte e desenho usa [urbanReference.ts](../../../src/features/commercial-map/urbanReference.ts). O perfil traz o ângulo no plano XZ em radianos. A progressão `s` usa o comprimento de arco em planta da faixa suavizada. A distância rodada varia com a trajetória efetiva.

Comparação independente entre a geodésica elipsoidal WGS84 calculada por `pyproj.Geod.inv` e o comprimento em linha reta no referencial local, com os mesmos pares de nós e sem recalibrar o parque.

| Nó inicial | Nó final | WGS84 m | Desenho / K em m | Diferença m |
| --- | --- | ---: | ---: | ---: |
| 2129522111 | 7776485951 | 236,934 | 237,938 | +1,004 |
| 7776485951 | 2132115206 | 392,103 | 393,690 | +1,587 |
| 2132115206 | 7776485906 | 617,031 | 619,809 | +2,779 |
| 7776485906 | 2470629442 | 444,022 | 445,455 | +1,433 |
| 2129522111 | 2470629442 | 1.606,828 | 1.614,073 | +7,246 |

A diferença de cerca de 0,45% no último par é da aproximação local. Os erros numéricos de ida e volta inferiores a 0,000001 m medem consistência interna. Os pontos provêm da mesma base OSM, sem aferição independente em campo.

A paisagem regional em projeção azimutal equidistante e o desenho da rua divergiriam, na ordem dos cinco nós acima, em 6,464, 5,422, 3,731, 0,961 e 0,805 m se sobrepostos diretamente. O gerador faz a conversão via WGS84 para registrar as coberturas e copas no desenho e a conversão inversa ao amostrar o relevo.

O [Copernicus DEM GLO-30](https://doi.org/10.5270/ESA-c5d3d65) é um modelo de superfície, com resolução nominal de 30 m. O raster regional reamostrado a 16 m usa 323 m como referência de decodificação. Aplicamos o percentil 30 numa janela de 5 × 3 células para reduzir a contribuição de telhados e copas, suavização gaussiana de 2,4 amostras a cada 10 m e interpolação cúbica monotônica. A inclinação transversal ampla começa fora de 18 m do eixo. A transição leva ao plano do parque. Cotas relativas no modelo de −37,17 m na partida e −41,09 m no ponto mais baixo, com rampa máxima de 10,16%. Essas cotas não substituem um MDT nem um perfil nivelado da pista.

## Cobertura do inventário

São 456 registros, incluindo 145 contornos próximos. Para cada contorno com vértice até 40 m do trajeto, os vértices são projetados sobre amostras a cada metro. O intervalo entre extremos é atribuído ao lado do vértice mais próximo. Entram telhados identificados, casas e terrenos mapeados na base urbana e estruturas do parque. A união desconta sobreposições. Copas, sinais, muros, via, canteiros e adereços têm registro separado e não aumentam a extensão coberta. As porcentagens medem presença de contorno próximo, sem avaliar a exatidão das fachadas.

| Trecho em m | Referência | Esquerda | Direita |
| --- | --- | ---: | ---: |
| 0–95 | Semáforo e Cotrirosa | 74,7% | 80,0% |
| 95–225 | Arroio, mata e posto | 33,8% | 26,9% |
| 225–415 | Inflexões | 84,7% | 31,1% |
| 415–660 | Oficinas e lojas | 67,3% | 75,9% |
| 660–865 | Subida do Glória | 75,6% | 51,2% |
| 865–1.122,4 | Comércio e aproximação do parque | 64,1% | 67,2% |
| 1.122,4–1.278,9 | Rua Brasil e abertura do anel | 24,3% | 60,6% |
| 1.278,9–1.314,4 | Ilha e obelisco | 0,0% | 56,6% |
| 1.314,4–1.366 | Segunda saída | 0,0% | 38,8% |
| 1.366–1.658,8 | Benvenuto | 46,0% | 64,1% |
| 1.658,8–1.718,8 | Fenasoja e pórtico | 86,7% | 70,0% |
| **União** | **Extensão coberta** | **985,8 m · 57,4%** | **998,8 m · 58,1%** |

A maior lacuna contínua à esquerda vai de 1.234 a 1.503 m, incluindo a ilha, estacionamento e borda do parque. À direita vai de 135 a 289 m, incluindo o corredor arborizado. O zero no anel à esquerda é compatível com a presença do canteiro. Lacunas não demonstram desocupação.

## O que se sabe sobre a arquitetura

A geometria mantém 545 volumes de cobertura derivados de [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), tile 210312012 de 03/02/2026 sob CDLA Permissive 2.0. O processamento desconta a faixa viária e simplifica o contorno. Usa alturas indicativas do [Open Buildings Temporal de 2023](https://sites.research.google/gr/open-buildings/temporal/) e cores aproximadas do mosaico CBERS/Sentinel de 2024. Os 1.642 pontos de copa são máximos selecionados do CHM WRI/Meta de 2024, baseado em imagem de 2016. Podem representar grupos de árvores. Ver os [créditos completos](../../../public/landscape/santa-rosa/creditos.txt). As malhas e materiais novos são procedurais, sem texturas de Street View.

Os vínculos comerciais são hipóteses de localização, com endereços cotejados no [CNEFE 2022 do IBGE](https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/Municipio/43_RS/4317202_SANTA_ROSA.zip), no OSM e nas páginas públicas. Não há registros domiciliares no pacote. A numeração não confirma a data da obra, a marca ocupante ou a projeção da parede.

| Referência em direção à feira | Leitura e incerteza |
| --- | --- |
| Cotrirosa 1070 e posto 1230, esquerda | Mercado e posto modelados separadamente. O cadastro histórico do posto e a [referência comercial recente](https://www.gasoradar.com.br/posto/rs/santa-rosa/posto-l-scarantti-104505) indicam épocas distintas. Coberturas, pilares, acessos e cores são aproximações. |
| Glória, direita | [Cross Moto](https://crossmoto.com.br/a-empresa/) 1465 e [Sulnet](https://site.sulnet.com.br/a-sulnet.html) 1741 orientam as tipologias. A condição exata das vitrines e oficinas não foi confirmada. |
| Quadras antes do anel | [Lojas Concreto](https://www.lojasconcreto.com.br/nossas-lojas) indica 1827. O CNEFE aponta The Black Bar em 1950 à esquerda. Permanecem em aberto “Argans”, a divergência de endereço da Artecsul e a equivalência entre “Black Bear” e “The Black Bar”. Sem atribuição de logotipos a imóveis incertos. |
| Ilha | A [referência turística do obelisco](https://www.santarosatur.com.br/obelisco/) documenta o marco. A base, proporções e materiais da peça permanecem estimados. |
| Benvenuto e A3 | Usa a planta, o registro urbano e o ativo do pórtico já existentes. Mantém Campeira, Musicanto, 10 de Agosto, Fenasoja, Imigrantes e a relação espacial do Pavilhão 3. Divisas, jardins, postes e veículos de apoio são composição visual. |

## Levantamento mínimo para liberar

A Prefeitura descreve [aerofotogrametria e mapeamento móvel](https://prefeitura.santarosa.rs.gov.br/?p=13984) e [perfilamento a laser](https://prefeitura.santarosa.rs.gov.br/?p=15323). Não foi obtido um conjunto municipal com cobertura, resolução e autorização de derivação e redistribuição confirmadas para este corredor. Também não houve sequência própria ou licenciada de rua que permitisse registrar imagens e renders à mesma altura e campo de visão. As capturas do Google fornecidas pelo solicitante serviram para orientação. Nenhuma foi traçada, reconstruída, publicada ou incorporada ao produto. Ver [diretrizes geográficas do Google](https://about.google/brand-resource-center/products-and-services/geo-guidelines/).

- **0–225 m, ambos os lados.** Fotografar a 1,20–1,60 m, frontal e oblíquas de 45° para cada lado. Medir retenção, botoeira, faixa, guarda-corpos e marquises do supermercado e do posto.
- **225–1.122 m, ambos os lados.** Passagem georreferenciada com laterais a 90° e oblíquas a 45° por quarteirão. Priorizar o lado direito nos vazios e oficinas e o esquerdo a partir da quadra de 1950. Registrar altura de uma porta por conjunto, número de pavimentos, divisas e acessos.
- **1.122–1.366 m, ambos os braços.** Levantar bordas das ilhas, seção do anel e altura do obelisco. Capturar as duas entradas e saídas, inclusive a esquina externa, no nível do motorista e em uma ortofoto autorizada.
- **1.366–1.719 m.** Obter oblíquas para vagas e parque à esquerda e casas à direita, fachada frontal do A3 e medidas dos vãos, faixa e cobertura. Confirmar o uso dos acessos com a organização.
- **Toda a via.** Perfil de eixo e bordas com referência vertical conhecida a cada 20 m, adensado nas quebras de declive, ponte, curvas e emenda. Usar material próprio ou com permissão expressa para gerar e distribuir os derivados, sem rostos nem placas pessoais.
