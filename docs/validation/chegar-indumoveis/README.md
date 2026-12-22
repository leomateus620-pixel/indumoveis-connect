# Chegar à Indumóveis 2027

**Prévia de revisão · Santa Rosa, RS · 22 de dezembro de 2026**

Da esquina da Cotrirosa ao lado externo do Portão 3 são **1.718,82 m** na trajetória de referência. O visitante controla o carro e pode parar, olhar para os lados, desligar a assistência ou explorar por cima. A prévia está separada do build normal enquanto faltam medidas de campo e referências licenciadas das fachadas.

[Assistir ao percurso completo em 4×](percurso-4x.mp4) · [Ver as dez etapas](trajeto.webp) · [Conferir o levantamento e as pendências](levantamento.md) · [Consultar testes e desempenho](validacao.md)

![Largada e chegada à rótula, primeira versão à esquerda e revisão à direita](comparacao.webp)

As quatro vistas são capturas da própria simulação. As duas da esquerda mostram a primeira implementação desta tarefa, com a paisagem distante no lugar da rua detalhada. A comparação verifica o trabalho visual feito nesta revisão. Não certifica a semelhança de uma fachada real.

## Como abrir

1. Na raiz, rode `bun run dev`. Para revisar um build use `VITE_ARRIVAL_PREVIEW=1 bun run build`. A variável é de compilação e deve estar ausente no build comum.
2. Com acesso ao **Mapa Comercial** e a edição ativa de 2027, use a vista **3D** fora da caminhada e do modo de venda. O enquadramento inicial é o do parque. Selecione **Chegar à Indumóveis** ao lado de **Navegar**. No celular o ícone do carro identifica o botão.
3. Selecione **Explorar trajeto** para girar e aproximar a cena ou **Dirigir até o Portão 3**. A transição pode ser pulada e respeita a preferência de movimento reduzido.
4. Aguarde o verde demonstrativo. Para experimentar a rota assistida, mantenha o acelerador pressionado e solte para desacelerar. A direção manual tem prioridade. Siga pela Tuparendi, contorne a ilha do obelisco e tome a segunda saída para a Benvenuto. A aproximação final reduz a velocidade e limita a passagem antes da cobertura.
5. Ao parar, escolha **Explorar o parque**, **Dirigir de novo** ou **Voltar ao mapa**. A primeira ação sobe a partir do pórtico. A última recupera a câmera anterior.

| Ação | Teclado | Toque |
| --- | --- | --- |
| Acelerar e frear | W e S ou ↑ e ↓ | Pedais à direita |
| Esterçar | A e D ou ← e → | Direcional à esquerda |
| Olhar | Segurar Q ou E | Arrastar na área livre |
| Trocar câmera | C | Ícone da câmera |
| Pausar e acessar opções | P ou Esc | Pausa |

A pausa permite trocar a assistência, explorar do alto com o carro parado, recuperar a via, reiniciar ou sair. A câmera aérea da condução continua acompanhando o movimento. O ciclo de 2,6 s no vermelho e o teto de conforto de 54 km/h são parâmetros da experiência. Nenhum deles representa uma regra ou a sinalização operacional da cidade.

![Vista do motorista, laterais, traseira, frente de inspeção e aérea](carro.webp)

## Onde estão as mudanças

- [CommercialMapWorkspace](../../../src/features/commercial-map/CommercialMapWorkspace.tsx) e [MapRenderer](../../../src/features/commercial-map/MapRenderer.tsx) integram a entrada, a câmera, os limites, o carregamento e o retorno. Há um único canvas e um único agendador. O carregamento do bairro é dinâmico, também ao explorar em direção à Tuparendi.
- [arrival](../../../src/features/commercial-map/arrival/) concentra o perfil métrico e a rota, a física, o carro, os controles, a construção das quadras, o acabamento de superfícies, as ilhas e os setores de detalhe. O carro tem malha paramétrica local, componentes móveis separados e arquivos oficiais de marca.
- [Gerador offline](../../../scripts/santa-rosa/arrival.py) e [extrato vetorial](../../../scripts/santa-rosa/arrival-osm.json) registram os insumos do corredor. A prévia não consulta provedores de mapa, GPS, dados pessoais ou serviços externos de roteamento para dirigir.
- [Validação de navegador](../../../scripts/commercial-map-arrival-validation.mjs) usa dados interceptados localmente. Não foram alterados banco, preços, permissões, vendas, lotes ou políticas comerciais.

## Evidências visuais

A série foi capturada com o painel de direção oculto e a atribuição geográfica preservada. As legendas dos mosaicos indicam a distância acumulada arredondada. A frontal é uma câmera de inspeção.

| Conjunto | Arquivos |
| --- | --- |
| 201 vistas de acompanhamento | [1](vistas/m1.webp) · [2](vistas/m2.webp) · [3](vistas/m3.webp) · [4](vistas/m4.webp) · [5](vistas/m5.webp) |
| 89 vistas aéreas | [1](vistas/a1.webp) · [2](vistas/a2.webp) |
| 95 vistas complementares, cinco por parada em 19 posições | [1](vistas/v1.webp) · [2](vistas/v2.webp) · [3](vistas/v3.webp) |
| Interseções e sombras | [Acesso secundário e obelisco](juncoes.webp) · [Natural e Quente](luz.webp) |
| Correção de profundidade | [Rua Fenasoja, mesma posição antes e depois](piso.webp) |
| Interface | [Entrada, controles, chegada e retorno](interface.webp) · [Celular](celular.webp) · [Paisagem](paisagem.webp) |

![Trechos da viagem, da Cotrirosa ao A3](trajeto.webp)

Dados viários © [colaboradores do OpenStreetMap](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). [Demais créditos da paisagem](../../../public/landscape/santa-rosa/creditos.txt).
