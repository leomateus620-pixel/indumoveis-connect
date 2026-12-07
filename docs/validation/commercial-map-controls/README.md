# Cabeçalho e controles do Mapa Comercial

As duas capturas usam a mesma câmera, viewport de 1440 × 900, qualidade Detalhada e iluminação Quente. O antes corresponde ao primeiro commit da PR, que já continha a arborização. A barra revisada mede 636 px nesse enquadramento e continua centralizada com a ficha aberta.

![Antes e depois do cabeçalho e da barra no mesmo enquadramento](barra-antes-depois.webp)

## Visualização e camadas

Qualidade, iluminação, enquadramentos, planta leve, numeração, ocupação e legenda completa ficam em um painel. A confirmação de alterações de preferências usou a mesma posição de câmera e o mesmo canvas, com um único contexto WebGL criado. As amostras Disponível e Vendido permanecem no cabeçalho. Os interiores dos pavilhões usam a apresentação que já tinham.

![Painel de visualização e camadas aberto no mapa](visualizacao-e-camadas.webp)

## Ajuda e ficha de lote

A ajuda acompanha o modo de navegação. Em desktop, ela fica à esquerda da ficha. Em celular, a instrução de toque permanece visível e os comandos continuam acessíveis por rolagem no painel. O Esc fecha primeiro a ajuda e devolve o foco ao acionador. As setas deslocam a câmera com a ficha aberta.

![Ajuda aberta enquanto o lote 42 está em inspeção](ajuda-com-ficha.webp)

![Cabeçalho, ajuda e planta leve em tela de 390 px](celular.webp)

## Cenários verificados

| Cenário                              | Conferência                                                                                                                                           |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop de 1440 × 900                | Lateral do portal aberta e recolhida, ficha de lote, tela cheia, busca, caminhada e venda. As ações têm pelo menos 44 px e o eixo da barra se mantém. |
| Teclado e mouse                      | Esc, retorno de foco, setas da ajuda, três vistas, rotações, zoom, reenquadramento e troca de opções sem recriar o canvas.                            |
| Toque em 390 × 844 e 320 × 680       | Cabeçalho sem rolagem horizontal, ajuda junto à ficha expandida, deslocamento, pinça, câmera no menu compacto e planta 2D com deslocamento por toque. |
| Perfil leve e transparência reduzida | Superfície vinho opaca e mesma hierarquia.                                                                                                            |

## Fluidez do vidro

A barra usa uma tintura rubi semitransparente, desfoque de 6 px e reflexo de borda na superfície inteira. Os pictogramas vetoriais distinguem o alvo de reenquadramento dos cantos de tela cheia e mostram as duas direções de giro. A seleção de vista usa um contorno claro sobre o mesmo vidro.

![Vidro rubi e acabamento opaco na mesma câmera](vidro-e-opaco.webp)

Chromium 158 em Apple M5 com ANGLE Metal, viewport de 960 × 720 e qualidade Equilibrada. O DevTools aplicou limitação de CPU de 4×. Foram feitos três pares de órbita e zoom de 2,4 s em cada acabamento, com o mesmo percurso e a preferência de transparência reduzida alternada entre medições. Os valores usam a mediana das três execuções.

| Superfície  | Órbita p95 | Zoom p95 | Draw calls na órbita | Draw calls no zoom |
| ----------- | ---------: | -------: | -------------------: | -----------------: |
| Vidro rubi  |    16,7 ms |  16,7 ms |                  217 |                205 |
| Vinho opaco |    16,7 ms |  16,8 ms |                  217 |                205 |

O teste alternou os acabamentos no mesmo navegador e usou toque emulado. A GPU permaneceu a do computador de teste. O estoque comercial e a ocupação nas capturas vêm de fixtures locais. [Medições e dimensões](controles.json)

Use `scripts/commercial-map-controls-validation.mjs` com `MAP_BASE_URL` apontando para o build de produção local. Para repetir o enquadramento anterior, execute com `MAP_REALISM_PHASE=before` no build do primeiro commit da PR.
