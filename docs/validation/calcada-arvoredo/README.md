# Calçada do Arvoredo

Reconstrução na rota `/mapa`. Os pares usam a main de base `eaa4a8d` e o mesmo parque após a reconstrução. À esquerda está a cena anterior. À direita está a nova composição. A câmera, a lente, o recorte e a iluminação são iguais em cada par. As imagens de rua usam uma câmera de inspeção no canvas do mapa.

## Implantação pelas referências

A Calçada fica entre a Alameda Mercosul e a frente leste de C2/C3. O eixo longitudinal é o `+Z` da cena, a partir da Rua Brasil. A profundidade avança para oeste, em `−X`, da borda da Mercosul até a fachada. O polígono V1 da ficha ocupa X 55,58 a 66,108 e Z 26,22 a 51,43 na cena. A borda da circulação usa o registro A2 existente. Uma faixa estreita de piso preenche a junta entre as duas referências até o contorno do asfalto. As vias e os lotes da margem oposta conservam suas coordenadas. [Registro da planta](../../commercial-map-sources.md)

| Referência de campo | Relação usada na cena |
| --- | --- |
| IMG_1768, 1771 e 1772 | As marquises e a frente clara se repetem junto à esquina. A cobertura avança pelos bancos da Mercosul e retorna pela Rua Brasil. |
| IMG_1769, 1770 e 1773 | O canteiro e a placa oval ficam junto ao rebaixo. Da rua, a raiz grossa aparece à direita e os galhos sobem à esquerda. A seção escura e vazada da fachada aparece atrás do conjunto. |
| IMG_1770, 1774 e 1775 | O pórtico fica depois da árvore para quem caminha a partir da Rua Brasil. O banco entre ambos, os globos e a frente vazada ajudam a reconhecer a sequência nos dois sentidos. |
| Capturas de 21.57.42 e 22.00.11 | O encontro Mercosul–Brasil, os lotes 29 e 43 e o volume do Café / Bar / Restaurante fixam os enquadramentos no parque. |

Os pontos abaixo são posições atribuídas para modelagem em unidades de desenho. As relações da tabela são observadas e as cotas de cada peça são aproximadas.

| Elemento | Implantação visual |
| --- | --- |
| Pés do pórtico | X 65,13. Z 41,30 e 45,27 |
| Base da árvore inclinada | X 62,14. Z 36,45, com o tronco baixo seguindo para Z crescente |
| Rebaixo | Z 34,25 a 35,88 no meio-fio da Mercosul |
| Vãos entre bancos | Trechos livres junto ao rebaixo, sob o pórtico e depois das coberturas na esquina |
| Portas na fachada | Vãos distribuídos por estações da frente conjunta. A atribuição a Café, Bar ou Restaurante segue somente os perímetros da ficha existente. |

Portas, proporção dos bancos e modulação das esquadrias informam a escala relativa. A largura do rebaixo, as alturas, o espaçamento dos troncos, a densidade das copas e as evidências do verso do conjunto ainda dependem de levantamento. A placa principal usa o texto permanente observado na IMG_1774. As placas laterais da Fenasoja 2026 têm pontos de fixação independentes. A arte válida para as laterais na edição vigente ficou pendente de confirmação.

## Comparações

![Vista superior e oblíqua da esquina antes e depois](implantacao.webp)

![Pórtico, árvore inclinada e bancos antes e depois](rua.webp)

![Vista longitudinal no outro sentido e qualidade leve no celular](navegacao.webp)

## Seleção e caminhada

O mapa usa os alvos originais da Calçada, do Café, do Bar e do Restaurante. Os lotes vizinhos mantêm seus alvos. Os elementos de mobiliário e vegetação ficam fora da seleção e do inventário comercial. O ensaio automatizado verificou a faixa livre longitudinal e os trechos próximos do piloto estendido da Rua Brasil e da Mercosul em três alturas. A rota documentada passa pelas vias e seus pontos de conexão. O rebaixo e o pórtico são aberturas visuais da Calçada.

## Desempenho

Builds locais de produção no Apple M5, Chrome 158.0.8127.108, WebGL 2 via ANGLE/Metal, DPR 1 e iluminação Natural. Desktop de 1366 × 768 e celular emulado de 390 × 844. A sessão e os dados são da bancada de testes. Cada cenário mediu quatro voltas de 95 intervalos de quadro com rotação e aproximação, incluindo uma volta de aquecimento. [Dados, câmeras e seleção](medidas.json)

| Medida | Antes | Depois |
| --- | ---: | ---: |
| Primeiro quadro 3D interativo, mediana de três aberturas alternadas | 1.179 ms | 1.202 ms |
| Chamadas de desenho na vista superior | 68 | 80 |
| Chamadas de desenho junto à esquina | 130 | 142 |
| Chamadas de desenho no celular em qualidade detalhada | 60 | 71 |
| Chamadas de desenho no celular em qualidade leve | 62 | 71 |
| Triângulos do quadro na vista superior | 358.324 | 377.916 |
| Mediana de intervalo entre quadros, todos os perfis | 16,7 ms | 16,7 ms |
| P95 por volta após aquecimento, todos os perfis | 16,7–16,8 ms | 16,7–16,8 ms |
| JavaScript do cliente, gzip | 855.684 bytes | 864.099 bytes |

Os materiais geram texturas de ladrilho, casca, folhas e placas no navegador. Isso acrescenta cerca de 0,75 MiB de texturas com mipmaps e zero downloads de imagens. O acréscimo de JavaScript gzip é de 8.415 bytes no cliente, dos quais 5.306 estão no chunk do renderizador. Na rodada de órbita, a abertura inicial em desktop detalhado também registrou uma amostra de 2.303 ms. As três reaberturas alternadas ficaram entre 1.200 e 1.218 ms, com 1.168 a 1.183 ms na base. Copas usam recorte alfa, com menos folhas nas vistas distantes e sombras formadas pela camada estável. As coberturas, a silhueta da árvore e o pórtico também estão presentes na qualidade leve.

## Testes

- 737 testes passaram em 106 arquivos. Incluem a conectividade do parque, a arquitetura e o novo ensaio de rampa, faixa livre e trechos de caminhada próximos dos móveis.
- O build de produção passou.
- Clique e toque no modelo abriram as fichas Calçada do Arvoredo, Café, Bar, Restaurante e Lote 43. A bancada verificou o ID selecionado e a ficha correspondente.
- O ensaio exercitou zoom e rotação nos três níveis de qualidade com mouse e gestos emulados. As vistas comparáveis permitiram revisar a continuidade do piso, o telhado e os recortes das copas. O toque foi emulado no Chromium local.
