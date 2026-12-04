# Portão 03 da Indumóveis 2027

O registro A3 da planta A2 localiza a travessia entre as avenidas. A ortofoto dá o envelope aproximado da cobertura. As imagens IMG_2322.jpg e IMG_2324.jpg situam a chegada e a ficha no mapa anterior. A foto frontal IMG_2320.jpg orientou as guaritas, o volume escuro à esquerda, as esquadrias, as folhas metálicas e o beiral. [Registro do acesso](../../commercial-map-acessos-2026-11-17.md)

## Comparação visual

À esquerda está a main de base `d6369ba`. À direita está a fachada integrada ao mesmo parque. Cada par conserva câmera, distância focal, viewport e recorte.

![Avenida e duas oblíquas antes e depois](avenida.webp)

![Primeiro plano da faixa, da janela horizontal e das guaritas](primeiro-plano.webp)

![Vista aérea no celular e ficha aberta por toque](celular.webp)

![Travessia dos dois vãos e retorno pelo lado interno](travessias.webp)

O mapa usa a câmera orbital habitual nas vistas de navegação e no celular. Para a revisão à altura da rua, o laboratório também posicionou uma câmera no mesmo canvas e percorreu os dois eixos em 17 posições cada. A mudança de altura se aplica apenas à captura. A vista interna permite conferir o acabamento de concreto no verso.

## Origem da faixa e limites

A arte completa da faixa estava disponível na fotografia frontal. O arquivo WebP contém somente a área impressa. Uma transformação de perspectiva, recortada por dentro das costuras, conservou as letras originais e os grafismos. O branco da impressão no logotipo e na data serviu de referência para equalizar a luz. A malha usa o recorte chanfrado nas duas pontas. A textura é carregada pela camada 3D do parque quando a edição ativa é 2027. [Faixa retificada](../../../src/features/commercial-map/assets/portao-03-2027.webp)

As posições das guaritas foram ajustadas às duas passagens verificadas em planta. A parede de fundo deixa livre a curva do piloto na Via dos Imigrantes. Na foto exterior, a abertura estreita aparece depois da guarita da direita. O modelo representa ali uma soleira e o retorno do gradil. A rede mantém os dois trajetos A3-1 e A3-2. A lateral carece de levantamento da largura, destino e funcionamento. Também dependem de medição a altura livre, o perfil da cobertura, a profundidade e a largura das guaritas. O sentido de entrada e saída por vão depende de confirmação da organização.

## Peso e fluidez

Builds locais de produção, Chrome 158, WebGL 2 via ANGLE/Metal em Apple M5, iluminação natural, qualidade detalhada, DPR 1 e dados de teste idênticos. Desktop de 1366 × 768 e celular emulado de 390 × 844. Os números de desenho são do quadro completo em repouso. [Câmeras e medições](medidas.json)

| Medida | Antes | Depois |
| --- | ---: | ---: |
| Textura dedicada da faixa | 0 | 25.606 bytes, 1280 × 64 px |
| Texturas residentes na vista frontal | 27 | 28 |
| Draw calls, frontal | 63 | 64 |
| Draw calls, oblíqua esquerda / direita | 61 / 75 | 62 / 76 |
| Draw calls, aérea no celular | 48 | 49 |
| Triângulos, frontal | 296.939 | 298.479 |
| Mediana do intervalo entre quadros na órbita | 16,7 ms | 16,7 ms |
| P95 por volta após aquecimento | 16,7 ms | 16,7–16,8 ms |

A faixa ocupa aproximadamente 427 KiB de textura RGBA com mipmaps. A soma gzip dos chunks JavaScript do cliente aumentou 1.703 bytes no build comparado. Cada volta mediu 100 intervalos de animação. Foram três voltas após uma de aquecimento. A medição caracteriza este computador. O toque foi emulado em Chromium.

## Regressões

A suíte Vitest passou nos 735 testes, incluindo a conectividade de A3, a geometria e o descarte dos recursos. A verificação geométrica lança raios abaixo do beiral e sobre a face inclinada. O teste de edição cobre a troca de ano durante a decodificação da faixa. Clique e toque sobre a face do portal abriram a ficha da entidade existente. A troca para a planta 2D manteve a ficha e liberou o contexto WebGL.

O piloto Portão 3 → Pavilhão 1 passou em navegador com posição simulada, partida manual, rota na planta e chegada. O roteiro focado pode ser repetido com `PARK_WALKING_CHECK=pilot` no verificador do preview. Em uma execução adicional do roteiro estendido, a etapa independente de inspeção do cabeçalho do Pavilhão 14 encontrou um seletor antigo. [Roteiro do piloto](../../navegar-parque.md)
