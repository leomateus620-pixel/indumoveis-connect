# Verificação do percurso e do mapa comercial

[Voltar à prévia](README.md) · [Amostras e medições](metricas.json) · [Testes de geometria](geometria.json) · [Limites do levantamento](levantamento.md)

## O que foi verificado

**Revisão de 22/12/2026.** A comparação começa em `854f31e`. As execuções usaram a mesma máquina, dados locais interceptados e origens de teste em loopback. Não houve autenticação em produção nem operações de venda.

- **Traçado e piso.** O teste percorreu 6.876 posições a cada 25 cm. A cada passo comparou os quatro contatos da suspensão com os triângulos da pista e verificou os extremos da carroceria, folga lateral, direção e continuidade. No parque conferiu os polígonos de asfalto e das ilhas. Nenhum extremo testado fora do asfalto nessa parte. Folga mínima calculada de 0,940 m na linha de referência e diferença vertical máxima de 0,72 mm entre roda e superfície virtual. São medidas da malha, sem precisão topográfica implícita.
- **Dinâmica.** O mesmo acelerador a 30, 60 e 120 Hz completou as seis passagens, sem retroceder nem repetir a chegada. Desvio relativo abaixo de 1% nas leituras a cada segundo. Testes de imobilidade no vermelho, frenagem, salto de relógio de 180 s, esterço com e sem assistência, recuperação e rejeição de aproximações incompletas, em movimento, deslocadas ou de costas para o pórtico.
- **Navegador.** Chrome 159.0.8154.113, ANGLE Metal em Apple M5, 16 GiB. Perfil equilibrado na viagem. Controle de câmera, frenagem, pausa, órbita, retomada, perda de foco, reinício e recuperação de desvio em 1366 × 768, 390 × 844 e 844 × 390. Nos dois tamanhos móveis, três toques simultâneos para acelerar, esterçar e olhar, cancelamento e freio. A travessia cronometrada usou o teclado com assistência. Nenhum telefone físico, condutor local ou dispositivo de baixa potência foi testado.
- **Retorno.** Nos cinco ciclos de desktop a instância do mapa permaneceu a mesma, com um contexto, zero perdas e zero ciclos de desenho ativos em repouso. Ao final de cada volta, 143 geometrias, 33 texturas e 73 programas. Uma volta em cada orientação móvel. A ficha 42 recuperou a seleção, a câmera com o zoom, o foco, a iluminação e a qualidade. O acesso à viagem ficou oculto durante comercialização.
- **Regressão.** Navegação com 17 verificações sem erros, incluindo arrasto, roda, pinça, lote e pavilhão. Controles de venda, vistas, ajuda, caminhada, tela cheia e planta. Conferência de cotas em 21 capturas, incluindo 45, 46 e 59. A suíte completa passou em 135 arquivos, com **978 testes**, inclusive seis de chegada e inventário. Foi usado limite de 20 s por teste após dois casos do Pavilhão 3 excederem 5 s sob carga de gravação. A configuração do projeto permaneceu intacta.
- **Integração.** TypeScript, Prettier nos arquivos de código alterados, ESLint restrito à mudança e os dois builds passaram. `bun run lint` falha no conjunto geral, incluindo artefatos locais. Ao restringir às fontes JS e TS versionadas, foram 5.618 erros em 26 arquivos fora da mudança e 22 avisos. Os diagnósticos coincidiram com o levantamento anterior, inclusive arquivo, linha, regra e mensagem.

## Inspeção e correções

As [385 vistas](README.md#evidências-visuais) cobrem o percurso inteiro no motor 3D. A câmera de acompanhamento foi amostrada no máximo a cada 20 m, com passos de 5 m nos primeiros 40 m, entre 125 e 450 m, de 1.100 a 1.390 m e nos 85 m finais. Houve uma passagem aérea independente, dois pontos extras na Rua Fenasoja e cinco ângulos complementares em cada uma de 19 posições. O [vídeo a 4×](percurso-4x.mp4) contém a condução contínua gravada no canvas, com a atribuição da paisagem. O original em tempo real dura cerca de 2 min 15 s. Os tempos de viagem dependem da condução.

| Achado na revisão | Correção e evidência |
| --- | --- |
| Esquina inicial vazia e fachadas sem profundidade | [Volume do mercado e edifício do outro lado, recuos, esquadrias, acessos, piso e postes](comparacao.webp) |
| Pouca leitura do entorno e do relevo | [Margens da ponte, posto, oficinas, subida, vegetação, materiais e sombras](trajeto.webp) |
| Gramado liso na ilha, esquina sem relação com a pista | [Meios-fios, canteiros, marcação e fachada na rótula, com o outro acesso preservado](juncoes.webp) |
| Superfícies disputando profundidade na vista alta | [Correção dos planos de corte na Rua Fenasoja](piso.webp) |
| Apoio e leitura da marca do carro | [Rodas, carroceria, cabine, grafismo e teto](carro.webp) |
| Enquadramento estreito e ação de chegada com contraste insuficiente | [Retrato](celular.webp) e [paisagem](paisagem.webp) |
| Câmera retornando com zoom diferente | [Verificação automatizada de foco, alvo e posição ao reabrir a ficha 42](../../../scripts/commercial-map-controls-validation.mjs) |

As imagens documentam a simulação. A aprovação visual externa permanece em aberto para os dois lados da via. O [levantamento](levantamento.md) explicita por trecho quais condições de campo faltam e como medi-las. Há elementos procedurais, edifícios sem confirmação de fachada e simplificação de vegetação e volumes à distância.

## Custo da abertura comercial

Medianas de três rodadas por configuração, alternando a ordem dos builds. Cada uma das 18 aberturas usou contexto novo. Mediu-se o tempo até a sinalização de mapa pronto. Corpos de resposta informados pelo Playwright até 3 s depois, sem cabeçalhos. Os testes locais não reproduzem a latência da rede de produção. A cena inicial foi medida sem entrar no trajeto.

| Largura | Build | Pronto em ms | Bytes | Desenhos | Triângulos | Texturas estimadas em bytes |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 1366 | Base | 410,5 | 5.569.839 | 211 | 535.321 | 126.686.585 |
| 1366 | Prévia | 423,0 | 5.581.246 | 211 | 535.321 | 126.686.585 |
| 1366 | Normal | 421,9 | 5.581.029 | 211 | 535.321 | 126.686.585 |
| 390 | Base | 402,1 | 3.200.907 | 214 | 535.049 | 28.120.441 |
| 390 | Prévia | 401,3 | 3.212.314 | 214 | 535.049 | 28.120.441 |
| 390 | Normal | 401,0 | 3.212.097 | 214 | 535.049 | 28.120.441 |

A prévia acrescentou 11.407 bytes na abertura. O build normal acrescentou 11.190 bytes. O controlador dinâmico do bairro e as duas imagens exclusivas do veículo não foram transferidos nessa etapa. Os primeiros ensaios, sob carga variável, registraram até 1.173,7 ms no build normal. O arquivo de métricas conserva essa primeira leitura em `readyMs` e as três repetições sequenciais em `rodadasMs`. A diferença de mediana entre prévia e base foi de +12,5 ms no desktop e −0,8 ms em retrato. Estas amostras ainda são insuficientes para inferir diferenças em produção. Na órbita do parque, p95 em ms a frio e a quente, respectivamente, de 16,8 e 16,7 para 16,7 e 16,7 no perfil detalhado e de 16,8 e 16,8 para 16,8 e 16,7 no leve.

## Viagens completas

| Medida | Desktop com gravação | Retrato emulado | Desktop sem gravação |
| --- | ---: | ---: | ---: |
| Visão geral após clicar, ms | 520 | 491 | 412 |
| De Dirigir ao primeiro controle com detalhe, ms | 2.913 | 351 | 2.865 |
| Transferência adicional até dirigir, bytes | 298.250 | 298.250 | 298.250 |
| Tempo em movimento e esperas, s | 135,09 | 135,53 | 135,13 |
| Quadros observados | 8.105 | 8.131 | 8.106 |
| Intervalo mediano, ms | 16,7 | 16,7 | 16,7 |
| p95, ms | 16,7 | 16,7 | 16,8 |
| Intervalos acima de 100 ms | 0 | 0 | 0 |
| Pico de chamadas de desenho | 488 | 456 | 488 |
| Pico de triângulos | 1.606.320 | 1.517.591 | 1.606.320 |
| Pico de texturas estimadas em bytes | 135.075.193 | 36.509.049 | 135.075.193 |
| Pico de geometrias | 352 | 348 | 352 |
| Pico de setores de detalhe | 13 | 13 | 13 |

A transição inclui a descida animada no desktop e as esperas do teste. O celular emulado usou movimento reduzido. O intervalo é calculado entre quadros com avanço no contador do renderizador, observado via `requestAnimationFrame`. A estimativa de texturas é a do diagnóstico do mapa e exclui parte dos materiais locais, buffers, geometria e alocações do driver. A memória total da GPU não foi medida. Os picos de desenho e triângulos justificam testar em aparelho real antes de assumir 30 fps no celular.

## Reprodução

Na raiz do projeto, com dependências instaladas, Node 24, Bun, Chrome, Playwright e o `.env` de desenvolvimento esperado pelas fixtures. Se necessário, indique o módulo Playwright em `PLAYWRIGHT_MODULE`. Os testes de navegador abaixo devem apontar para o servidor local.

```sh
mkdir -p artifacts.local/arrival/audit
ARRIVAL_AUDIT="$PWD/artifacts.local/arrival/audit" node_modules/.bin/vitest run src/features/commercial-map/arrival
node_modules/.bin/vitest run --maxWorkers=3 --testTimeout=20000
node_modules/.bin/tsc --noEmit --pretty false
git diff --name-only 854f31e HEAD -- '*.ts' '*.tsx' '*.mjs' | xargs node_modules/.bin/eslint --max-warnings 0
git diff --name-only 854f31e HEAD -- '*.ts' '*.tsx' '*.mjs' '*.css' | xargs node_modules/.bin/prettier --check
bun run lint
```

```sh
VITE_ARRIVAL_PREVIEW=1 bun run build
MAP_HTTP_CACHE=1 node scripts/serve-commercial-map-build.mjs 4439 .output
```

Em outro terminal, mantenha os resultados fora do diretório público.

```sh
export MAP_BASE_URL=http://127.0.0.1:4439
export MAP_ARTIFACT_DIR="$PWD/artifacts.local/arrival"
for w in 1366 390 844
do
  ARRIVAL_WIDTH="$w" ARRIVAL_TASK=controls node scripts/commercial-map-arrival-validation.mjs
done
ARRIVAL_TASK=frames node scripts/commercial-map-arrival-validation.mjs
ARRIVAL_TASK=video node scripts/commercial-map-arrival-validation.mjs
ARRIVAL_TASK=drive ARRIVAL_WIDTH=390 node scripts/commercial-map-arrival-validation.mjs
ARRIVAL_TASK=drive node scripts/commercial-map-arrival-validation.mjs
MAP_ARRIVAL_CHECKS=1 node scripts/commercial-map-controls-validation.mjs
node scripts/commercial-map-navigation-validation.mjs
node scripts/commercial-map-dimensions-validation.mjs
MAP_LANDSCAPE_TASK=journey MAP_LANDSCAPE_PHASE=after node scripts/commercial-map-landscape-validation.mjs
```

Para testar Quente use `ARRIVAL_LIGHTING=warm` e um diretório diferente. Para repetir a abertura anterior, sirva o build da base em outra porta e use `ARRIVAL_TASK=baseline`. Para a proteção de produção pare o servidor, retire `VITE_ARRIVAL_PREVIEW`, rode `bun run build`, reinicie o adaptador e execute `ARRIVAL_TASK=production` nas larguras 1366 e 390.

A geração geográfica é opcional. Os dados compilados já estão versionados. Para reproduzi-los em ambiente Python isolado use `python -m pip install -r scripts/santa-rosa/requirements-arrival.txt` e `python scripts/santa-rosa/arrival.py --cache "$PWD/artifacts.local/arrival/fontes"`. A geração usa o extrato da revisão e pode baixar as bases de edificações e copas quando ainda não estiverem no cache. A segunda execução com os mesmos insumos reproduziu os dois JSON de cena byte a byte.
