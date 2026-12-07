# Arborização do setor leste do Parque de Exposições

![Comparação da vista superior](comparacao-superior.webp)

![Comparação da vista atrás da Arena](comparacao-atras-arena.webp)

## Implantação e confiança

Os recortes seguem os gramados da topologia A2 e as manchas de copa registradas da Esri. As quantidades abaixo são instâncias da cena. As alturas e as posições dentro dos maciços são aproximações de apresentação.

| Recorte   | Árvores novas | Leitura da referência e implantação                                                                                                                                                                                                                                                                       |
| --------- | ------------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A         |             8 | Dois grupos ao longo do eixo cultural e uma copa isolada na borda do gramado. Uma árvore existente coincidiu com a mancha e foi reaproveitada. Confiança média na posição das copas devido à sombra e às superfícies claras sob a vegetação.                                                              |
| B         |             5 | Dois grupos próximos ao passeio, com uma abertura transversal e duas árvores existentes reaproveitadas. O traçado A2 deu o limite da quadra onde a copa encobre o passeio na imagem. Confiança média na posição individual.                                                                               |
| C         |            74 | Núcleo de copas maduras, faixas alongadas descontínuas e bordas mais baixas. A concavidade da curva, a borda junto à Arena e as aberturas internas continuam legíveis. Alta confiança na extensão geral do maciço e menor confiança na correspondência ponta a ponta perto da curva.                      |
| Faixa sul |             9 | Dois grupos de copas menores no canteiro estreito em frente à Avenida dos Imigrantes. O intervalo central acompanha o alinhamento do passeio. O anexo adicional confirma o canteiro e as imagens aéreas indicam a vegetação agrupada, com confiança média no desenho e aproximada na posição das árvores. |

A Rua Brasília acompanha a borda oeste de A e do Centro de Eventos. O eixo da Rua Brasil passa ao norte do Centro de Eventos e continua em direção à curva. A Rua La Paz separa o conjunto cultural e B do recorte C. A Rua Argentina chega à entrada norte do Passeio Setor Leste. A Avenida dos Imigrantes acompanha a frente do canteiro sul. Os contornos renderizados definiram as folgas nos pontos em que os eixos das fontes divergem.

## Passeio e vagas

O passeio entre A e B tem duas passagens de brita com bordas de pedra que ligam as travessias nas pontas. O gramado central recebe cinco bancos 3D com ripas de madeira, apoios de metal e bases baixas. A referência sustenta a disposição em sequência. A quantidade, as dimensões e os materiais são aproximações de apresentação. A textura de brita usa um WebP local de 384 px, gerado com ImageGen como vista ortogonal de pedra triturada e pó mineral.

Na frente do canteiro sul, 16 divisórias brancas formam 14 vagas em dois grupos sobre o asfalto. A linha de cabeceira marca o lado do meio-fio, e a abertura entre os grupos acompanha o eixo do passeio. O nome da avenida fica na faixa de circulação. As copas são verificadas contra o pavimento A2, os caminhos, os acessos da Casa/Sede e do Palco, os lotes, as edificações, as quadras, a escada, a rampa e as clareiras da Arena.

![Passeio de brita, bancos e vagas na Avenida dos Imigrantes](passeio-e-vagas.webp)

![Antes e depois do acabamento dos bancos e das passagens de brita](bancos-antes-depois.webp)

## Registro das referências

O JPEG Esri anexado foi vinculado ao mosaico original com norte para cima mediante 218 correspondências e um erro RMS de 1,16 pixel no mosaico de nível 18. O ajuste afim local à cena usou os cantos das duas coberturas e o cruzamento Brasil–Brasília. O RMS do ajuste foi de **0,63 unidade de cena**. Os controles independentes deram **0,34** no cruzamento Uruguai–Brasília, **5,14** na inflexão e **5,41** na ligação com o acesso de serviço. Na curva prevaleceu o pavimento A2, com copas menores ou deslocadas em pontos de conflito. A sobreposição foi gerada a partir da mesma transformação e dos círculos de folga usados na cena. [Controles e matrizes](registro.json)

- A Esri estabelece as manchas, as copas isoladas e as aberturas. A consulta local confirma Vantor Vivid, 16/11/2024 e resolução de origem de 0,34 m. [Metadados no ponto](https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/4/query?where=1%3D1&geometry=-54.47950165%2C-27.84305354&inSR=4326&geometryType=esriGeometryPoint&outFields=SRC_DATE%2CSRC_RES%2CSRC_ACC%2CNICE_NAME%2CNICE_DESC&returnGeometry=false&f=pjson)
- A vista do Google Earth exibiu 19/03/2026 na consulta e confirmou a ligação espacial do maciço, o trecho claro no passeio e a pintura visível na frente da avenida. As árvores ocultam parte das divisórias. [Câmera do Google Earth](https://earth.google.com/web/@-27.84305354,-54.47950165,317.06850836a,584.49418402d,35y,-117.13793145h,27.74832468t,0r/data=CgRCAggBOgMKATBCAggA)
- O CBERS-4A WPM de 17/05/2025, com composição fusionada de 2 m, e o Sentinel-2B de 05/12/2026, com RGB de 10 m, confirmam a continuidade do maciço na escala do setor. [Cena INPE](https://data.inpe.br/bdc/stac/v1/collections/CB4A-WPM-PCA-FUSED-1/items/CBERS4A_WPM_PCA_RGB321_20250517_212_148) · [Cena Earth Search](https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2B_21JYK_20261205_0_L2A)
- As páginas impressas 20–21 da revista oficial permitem comparar a presença das copas com as coberturas próximas da Arena. A foto serve como referência visual de volume. [Revista Fenasoja](https://fenasoja.com.br/wp-content/uploads/2026/01/Revista-digital-Fenasoja-2026.pdf#page=11)
- O GEO Santa Rosa anunciou ortofotos, MDS e MDT. O recorte municipal e seus metadados estavam indisponíveis para a conferência. [Levantamento](https://prefeitura.santarosa.rs.gov.br/?p=11619) · [Entrega da primeira etapa](https://prefeitura.santarosa.rs.gov.br/?p=13236)

## Verificação

Os testes cobrem a geração determinística, as folgas de copa, os pavimentos renderizados, a rede de caminhada, a ocupação do canteiro, a continuidade das duas passagens e a pintura inteiramente sobre asfalto. Os 106 arquivos de teste passaram com 746 testes. A vegetação acrescentada usa as instâncias, os materiais compartilhados e as projeções de sombra da camada que é preparada em segundo plano. A posição das raízes e das projeções é avaliada sobre o terreno durante essa preparação. A cena funciona com os assets do projeto.

## Desempenho

Chromium em Apple M5 com ANGLE Metal, viewport de 1439 × 860, DPR 1 e iluminação quente. Foram feitas três aberturas com cache desativado por qualidade, em cada build de produção local. O tempo até interação é a marca de liberação dos controles, seguida de um arrasto real de verificação. Foram executados percursos de órbita e aproximação de 2,4 s com as mesmas câmeras. A tabela usa a mediana das três execuções e o p95 dos intervalos de quadro para cada percurso.

| Qualidade   | Controles prontos | Órbita p95     | Zoom p95       | Draw calls na Arena | Draw calls na órbita | Draw calls no zoom |
| ----------- | ----------------- | -------------- | -------------- | ------------------- | -------------------- | ------------------ |
| Leve        | 1,168 → 1,206 s   | 16,8 → 16,7 ms | 16,7 → 16,7 ms | 191 → 215 (+24)     | 191 → 215 (+24)      | 191 → 215 (+24)    |
| Equilibrada | 1,190 → 1,214 s   | 16,7 → 16,8 ms | 16,7 → 16,7 ms | 191 → 215 (+24)     | 191 → 215 (+24)      | 191 → 215 (+24)    |
| Detalhada   | 1,181 → 1,195 s   | 16,8 → 16,8 ms | 16,8 → 16,8 ms | 189 → 213 (+24)     | 189 → 213 (+24)      | 189 → 213 (+24)    |

O intervalo ficou próximo de 16,7 ms no equipamento de teste. A captura Leve mostra as mesmas aberturas no maciço com a folhagem simplificada. [Medições por execução](performance.json)

![Maciço e clareiras na qualidade Leve](qualidade-leve.webp)

O ensaio usa as fixtures locais do mapa. Pode ser repetido com o script `scripts/commercial-map-east-woodland-validation.mjs`, apontando `MAP_BASE_URL` e `MAP_ARTIFACT_DIR` para cada build congelado.
