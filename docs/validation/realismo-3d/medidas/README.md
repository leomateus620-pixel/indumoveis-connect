# Medições do mapa comercial

Os pares seguem a ordem inicial → final. Cada célula traz a mediana dos ensaios. Para intervalos e gestos calculamos primeiro o percentil de cada execução, depois a mediana entre execuções. A dispersão aparece abaixo e em [summary.json](summary.json), com os valores individuais e quartis de cada métrica. [trials.json.gz](trials.json.gz) contém as séries por execução arredondadas a 0,001 ms.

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

## Abertura, em milissegundos

| Condição | SVG utilizável | 1º desenho¹ | Controles | Visível | Evento inicial | Evento → resposta |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| M5 · Detalhada · frio | 653,9 → 132,7 | 932,6 → 388,4 | 932,6 → 395,6 | 1.030,2 → 411,8 | 1.068,5 → 452,0 | 45,6 → 26,7 |
| M5 · Detalhada · quente | 621,7 → 98,7 | 844,6 → 305,2 | 844,6 → 318,1 | 1.004,9 → 334,7 | 1.038,5 → 353,1 | 31,1 → 31,5 |
| M5 · Automática · frio | 653,3 → 133,4 | 933,2 → 368,0 | 933,2 → 379,4 | 1.034,6 → 395,5 | 1.069,2 → 434,8 | 47,4 → 26,5 |
| M5 · Automática · quente | 622,9 → 100,9 | 845,5 → 299,8 | 845,4 → 314,9 | 1.004,3 → 331,2 | 1.031,2 → 349,9 | 31,2 → 31,7 |
| M5 · Leve, 390 px · frio | 911,9 → 133,4 | 1.193,6 → 366,1 | 1.193,6 → 377,8 | 1.294,1 → 394,0 | 1.329,5 → 413,8 | 45,7 → 48,2 |
| M5 · Leve, 390 px · quente | 620,1 → 93,7 | 841,6 → 292,5 | 841,6 → 308,3 | 1.002,6 → 324,6 | 1.028,8 → 343,1 | 29,1 → 31,7 |
| Sem gesto inicial · Detalhada · frio | 651,4 → 130,7 | 931,5 → 378,2 | 931,5 → 385,7 | 1.030,1 → 401,8 | — → — | — → — |
| Sem gesto inicial · Detalhada · quente | 622,1 → 99,2 | 839,7 → 303,4 | 839,7 → 316,7 | 997,9 → 333,0 | — → — | — → — |
| Sem diagnóstico · Detalhada · frio | 650,8 → 129,3 | 930,4 → 373,4 | 930,3 → 381,2 | 1.029,8 → 397,4 | 1.066,1 → 436,3 | 48,2 → 27,9 |
| Sem diagnóstico · Detalhada · quente | 621,3 → 94,7 | 851,1 → 290,8 | 851,0 → 303,6 | 1.011,1 → 319,8 | 1.052,8 → 338,6 | 31,2 → 31,5 |

¹ A referência antiga registrava o primeiro desenho no bloco de controles após três desenhos. O candidato mede a primeira submissão válida separadamente. A coluna de desenho não é usada como tempo interativo.

## Dispersão das durações principais

| Condição | Versão | Interativo Q1–Q3 | Cinco tempos interativos | Completa Q1–Q3 | Cinco tempos completos |
| --- | ---: | ---: | ---: | ---: | ---: |
| M5 · Detalhada · frio | Inicial | 1.113,7–1.379,2 | 1.379,2 / 1.112,8 / 1.115,1 / 1.113,7 / 1.385,1 | 2.563,9–2.813,4 | 2.813,4 / 2.563,9 / 2.531,0 / 2.581,0 / 2.816,6 |
| M5 · Detalhada · frio | Final | 465,2–481,3 | 481,3 / 492,2 / 465,2 / 478,7 / 463,2 | 1.212,9–1.231,7 | 1.215,1 / 1.241,7 / 1.231,7 / 1.211,8 / 1.212,9 |
| M5 · Detalhada · quente | Inicial | 1.060,8–1.064,1 | 1.060,8 / 1.060,8 / 1.064,1 / 1.055,5 / 1.083,3 | 2.477,2–2.499,7 | 2.510,6 / 2.477,2 / 2.497,2 / 2.437,9 / 2.499,7 |
| M5 · Detalhada · quente | Final | 382,8–385,0 | 402,8 / 385,0 / 384,6 / 382,8 / 379,9 | 1.146,5–1.151,0 | 1.168,4 / 1.151,0 / 1.151,0 / 1.132,5 / 1.146,5 |
| M5 · Automática · frio | Inicial | 1.114,0–1.117,9 | 1.100,3 / 1.120,1 / 1.117,9 / 1.117,5 / 1.114,0 | 2.515,9–2.555,3 | 2.516,4 / 2.555,3 / 2.515,9 / 2.567,0 / 2.495,3 |
| M5 · Automática · frio | Final | 461,2–480,4 | 485,3 / 459,2 / 480,4 / 468,8 / 461,2 | 1.210,9–1.228,9 | 1.234,4 / 1.209,3 / 1.228,9 / 1.218,5 / 1.210,9 |
| M5 · Automática · quente | Inicial | 1.060,9–1.065,7 | 1.065,7 / 1.060,9 / 1.078,5 / 1.062,4 / 1.058,0 | 2.445,6–2.464,9 | 2.464,9 / 2.443,9 / 2.461,7 / 2.445,6 / 2.474,7 |
| M5 · Automática · quente | Final | 375,5–383,3 | 381,5 / 389,2 / 383,3 / 375,5 / 371,7 | 1.121,5–1.130,4 | 1.130,4 / 1.139,4 / 1.116,4 / 1.125,3 / 1.121,5 |
| M5 · Leve, 390 px · frio | Inicial | 1.364,7–1.384,0 | 1.384,0 / 1.364,7 / 1.375,2 / 1.384,0 / 1.113,5 | 2.516,0–2.533,4 | 2.533,4 / 2.563,5 / 2.526,4 / 2.516,0 / 2.248,7 |
| M5 · Leve, 390 px · frio | Final | 447,6–463,0 | 442,5 / 466,7 / 447,6 / 462,0 / 463,0 | 862,6–877,3 | 861,0 / 865,5 / 862,6 / 877,3 / 898,0 |
| M5 · Leve, 390 px · quente | Inicial | 1.055,6–1.063,2 | 1.057,9 / 1.063,2 / 1.055,6 / 1.054,9 / 1.066,0 | 2.141,1–2.153,4 | 2.141,1 / 2.146,2 / 2.155,5 / 2.153,4 / 1.898,1 |
| M5 · Leve, 390 px · quente | Final | 372,3–375,4 | 375,4 / 372,3 / 376,4 / 374,8 / 368,4 | 775,1–791,3 | 775,1 / 788,7 / 792,2 / 791,3 / 767,9 |
| Sem gesto inicial · Detalhada · frio | Inicial | —–— | — / — / — / — / — | 2.530,9–2.548,9 | 2.582,3 / 2.548,9 / 2.509,2 / 2.530,9 / 2.547,0 |
| Sem gesto inicial · Detalhada · frio | Final | —–— | — / — / — / — / — | 1.154,0–1.166,3 | 1.166,3 / 1.160,1 / 1.154,0 / 1.147,4 / 1.218,5 |
| Sem gesto inicial · Detalhada · quente | Inicial | —–— | — / — / — / — / — | 2.470,1–2.486,5 | 2.487,0 / 2.455,8 / 2.486,5 / 2.470,1 / 2.471,0 |
| Sem gesto inicial · Detalhada · quente | Final | —–— | — / — / — / — / — | 1.076,9–1.101,6 | 1.102,4 / 1.066,5 / 1.085,9 / 1.076,9 / 1.101,6 |
| Sem diagnóstico · Detalhada · frio | Inicial | 1.114,3–1.114,3 | 1.114,3 | 2.529,4–2.529,4 | 2.529,4 |
| Sem diagnóstico · Detalhada · frio | Final | 464,2–464,2 | 464,2 | 1.230,7–1.230,7 | 1.230,7 |
| Sem diagnóstico · Detalhada · quente | Inicial | 1.084,0–1.084,0 | 1.084,0 | 2.467,1–2.467,1 | 2.467,1 |
| Sem diagnóstico · Detalhada · quente | Final | 370,1–370,1 | 370,1 | 1.136,6–1.136,6 | 1.136,6 |

## Movimento após a carga

Tempo em ms. O relógio de execução usa performance.now() e a coluna de cadência usa o timestamp entregue pelo navegador no mesmo requestAnimationFrame. As contagens reúnem **todos** os quadros dos ensaios.

| Condição | p50 | p95 | p99 | Cadência p95 | Pior de todos | >33,3 ms | >50 ms | Fila p95 | Gesto p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| M5 · Detalhada · frio | 16,70 → 16,70 | 17,30 → 17,30 | 17,60 → 17,53 | 16,75 → 16,70 | 17,9 → 17,7 | 0 → 0 | 0 → 0 | 14,6 → 14,5 | 31,4 → 31,3 |
| M5 · Detalhada · quente | 16,70 → 16,70 | 17,35 → 17,35 | 17,43 → 17,66 | 16,70 → 16,70 | 17,7 → 17,9 | 0 → 0 | 0 → 0 | 14,4 → 14,6 | 31,2 → 31,5 |
| M5 · Automática · frio | 16,70 → 16,70 | 16,90 → 17,20 | 17,03 → 17,40 | 16,70 → 16,75 | 17,7 → 17,8 | 0 → 0 | 0 → 0 | 14,5 → 14,6 | 31,3 → 31,5 |
| M5 · Automática · quente | 16,70 → 16,70 | 16,95 → 17,20 | 17,06 → 17,53 | 16,75 → 16,80 | 17,6 → 17,7 | 0 → 0 | 0 → 0 | 14,3 → 14,7 | 31,2 → 31,5 |
| M5 · Leve, 390 px · frio | 16,70 → 16,70 | 16,90 → 17,10 | 17,26 → 17,39 | 16,70 → 16,75 | 17,7 → 17,6 | 0 → 0 | 0 → 0 | 14,8 → 14,8 | 31,7 → 31,7 |
| M5 · Leve, 390 px · quente | 16,70 → 16,70 | 16,95 → 17,05 | 17,00 → 17,45 | 16,70 → 16,70 | 17,6 → 18,0 | 0 → 0 | 0 → 0 | 14,8 → 14,7 | 31,5 → 31,6 |
| Sem gesto inicial · Detalhada · frio | 16,70 → 16,65 | 17,19 → 17,10 | 22,64 → 22,37 | 16,75 → 16,75 | 37,1 → 36,0 | 5 → 2 | 0 → 0 | 14,3 → 14,5 | 31,5 → 31,9 |
| Sem gesto inicial · Detalhada · quente | 16,70 → 16,70 | 17,30 → 17,25 | 17,50 → 17,56 | 16,80 → 16,70 | 17,9 → 18,0 | 0 → 0 | 0 → 0 | 14,5 → 14,6 | 31,4 → 31,5 |
| Sem diagnóstico · Detalhada · frio | 16,70 → 16,70 | 17,20 → 17,00 | 17,43 → 17,23 | 16,70 → 16,75 | 17,5 → 17,3 | 0 → 0 | 0 → 0 | 14,6 → 14,5 | 31,2 → 31,4 |
| Sem diagnóstico · Detalhada · quente | 16,70 → 16,70 | 17,45 → 16,90 | 17,66 → 16,93 | 16,70 → 16,70 | 17,8 → 17,0 | 0 → 0 | 0 → 0 | 14,6 → 14,6 | 31,7 → 31,4 |

## Trabalho de CPU e GPU por quadro

O tempo de CPU envolve as etapas do quadro e a submissão. A chamada render() está contida nele. A consulta assíncrona de GPU envolve o desenho da cena durante o arrasto. Tempos em ms.

| Condição | CPU p50 | CPU p95 | render() p50 | GPU p50 | GPU p95 | Chamadas | Triângulos | Programas |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| M5 · Detalhada · frio | 1,50 → 1,55 | 2,40 → 2,87 | 1,20 → 1,30 | 5,07 → 5,64 | 9,04 → 9,57 | 205 → 205 | 526.134 → 529.448 | 50 → 54 |
| M5 · Detalhada · quente | 1,60 → 1,50 | 2,57 → 2,67 | 1,40 → 1,30 | 6,12 → 5,07 | 8,88 → 8,47 | 205 → 205 | 526.134 → 529.448 | 50 → 54 |
| M5 · Automática · frio | 1,70 → 1,40 | 2,80 → 2,30 | 1,40 → 1,20 | 4,38 → 4,51 | 7,25 → 7,37 | 207 → 207 | 527.142 → 530.456 | 43 → 47 |
| M5 · Automática · quente | 1,90 → 1,50 | 3,00 → 2,30 | 1,70 → 1,20 | 4,43 → 4,54 | 7,19 → 7,31 | 207 → 207 | 527.142 → 530.456 | 43 → 47 |
| M5 · Leve, 390 px · frio | 1,30 → 1,10 | 2,70 → 2,87 | 1,10 → 0,90 | 3,17 → 3,92 | 4,18 → 4,37 | 217 → 217 | 532.947 → 536.261 | 43 → 47 |
| M5 · Leve, 390 px · quente | 2,05 → 2,00 | 3,00 → 3,07 | 1,80 → 1,70 | 3,91 → 3,97 | 4,20 → 4,25 | 217 → 217 | 532.947 → 536.261 | 43 → 47 |
| Sem gesto inicial · Detalhada · frio | 1,70 → 1,70 | 2,60 → 2,86 | 1,40 → 1,50 | 5,75 → 5,48 | 8,41 → 8,61 | 206 → 206 | 527.994 → 531.308 | 50 → 54 |
| Sem gesto inicial · Detalhada · quente | 1,60 → 1,70 | 2,57 → 2,77 | 1,40 → 1,50 | 5,24 → 5,40 | 8,55 → 8,67 | 206 → 206 | 527.994 → 531.308 | 50 → 54 |
| Sem diagnóstico · Detalhada · frio | — → — | — → — | — → — | — → — | — → — | 205 → 205 | 526.134 → 529.448 | 50 → 54 |
| Sem diagnóstico · Detalhada · quente | — → — | — → — | — → — | — → — | — → — | 205 → 205 | 526.134 → 529.448 | 50 → 54 |

## Preparação e tarefas longas

O tempo de preparação de contexto inclui esperas. O upload explícito soma o tempo de chamada de initTexture para os mapas regionais. A criação do ambiente inclui a preparação do PMREM e a espera de compilação. Essas janelas podem se sobrepor. Valores em ms, exceto contagens.

| Condição | compileAsync essencial | Contexto | Céu | Ambiente | Upload explícito | Nº de tarefas longas | Maior tarefa | Soma das tarefas | Nº em movimento |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| M5 · Detalhada · frio | 50,7 → 47,6 | 688,1 → 333,9 | 7,4 → 7,3 | 39,9 → 39,3 | 286,4 → 280,3 | 6 → 5 | 493,0 → 156,0 | 970,0 → 384,0 | 0 → 0 |
| M5 · Detalhada · quente | 54,9 → 54,8 | 716,5 → 275,5 | 13,6 → 8,7 | 36,4 → 41,2 | 284,3 → 283,2 | 6 → 4 | 480,0 → 106,0 | 939,0 → 284,0 | 0 → 0 |
| M5 · Automática · frio | 45,3 → 36,6 | 651,3 → 281,0 | 7,8 → 7,1 | 41,3 → 37,3 | 289,2 → 284,9 | 7 → 5 | 475,0 → 157,0 | 981,0 → 389,0 | 0 → 0 |
| M5 · Automática · quente | 53,6 → 45,0 | 701,2 → 271,1 | 12,1 → 6,4 | 30,7 → 32,7 | 281,2 → 281,3 | 7 → 5 | 467,0 → 106,0 | 962,0 → 324,0 | 0 → 0 |
| M5 · Leve, 390 px · frio | 45,4 → 37,1 | 609,6 → 266,9 | 9,0 → 6,6 | 40,3 → 37,1 | 27,1 → 23,3 | 4 → 2 | 462,0 → 146,0 | 799,0 → 203,0 | 0 → 0 |
| M5 · Leve, 390 px · quente | 52,5 → 49,6 | 587,6 → 253,3 | 11,3 → 8,9 | 31,1 → 33,1 | 26,5 → 24,2 | 4 → 2 | 468,0 → 110,0 | 809,0 → 166,0 | 0 → 0 |
| Sem gesto inicial · Detalhada · frio | 56,8 → 47,0 | 714,4 → 341,8 | 28,0 → 6,2 | 45,3 → 45,9 | 285,9 → 280,5 | 7 → 4 | 465,0 → 156,0 | 956,0 → 350,0 | 0 → 0 |
| Sem gesto inicial · Detalhada · quente | 53,6 → 54,5 | 718,7 → 319,3 | 17,4 → 8,8 | 39,6 → 41,0 | 282,5 → 276,9 | 6 → 4 | 468,0 → 105,0 | 910,0 → 293,0 | 0 → 0 |
| Sem diagnóstico · Detalhada · frio | 45,5 → 47,8 | 709,3 → 289,6 | 9,1 → 11,3 | 37,6 → 40,7 | 0,0 → 0,0 | 7 → 4 | 470,0 → 154,0 | 966,0 → 334,0 | 0 → 0 |
| Sem diagnóstico · Detalhada · quente | 54,2 → 55,2 | 699,9 → 275,3 | 13,8 → 9,1 | 36,0 → 40,7 | 0,0 → 0,0 | 6 → 4 | 466,0 → 107,0 | 908,0 → 282,0 | 0 → 0 |

## Recursos

Bytes de recursos da mesma origem via Resource Timing. O pico soma texturas da cena e o excesso da coexistência regional. Não inclui heap, framebuffer, buffers de vértices ou alocações internas do driver.

| Condição | Transferência | Início após controles | Texturas | Pico estimado | Geometrias | Atualizações de sombra |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| M5 · Detalhada · frio | 5.694.691 → 5.878.880 | 4.851.918 → 4.864.835 | 136.582.521 → 136.648.057 | 150.214.013 → 150.279.549 | 130 → 130 | 3 → 3 |
| M5 · Detalhada · quente | 23.775 → 23.775 | 0 → 0 | 136.582.521 → 136.648.057 | 150.214.013 → 150.279.549 | 130 → 130 | 3 → 3 |
| M5 · Automática · frio | 5.270.388 → 5.454.577 | 4.427.615 → 4.440.532 | 126.621.049 → 126.686.585 | 140.252.541 → 140.318.077 | 132 → 132 | 0 → 0 |
| M5 · Automática · quente | 23.775 → 23.775 | 0 → 0 | 126.621.049 → 126.686.585 | 140.252.541 → 140.318.077 | 132 → 132 | 0 → 0 |
| M5 · Leve, 390 px · frio | 2.899.056 → 3.082.702 | 2.056.283 → 2.069.200 | 28.054.905 → 28.120.441 | 28.054.905 → 28.120.441 | 139 → 139 | 0 → 0 |
| M5 · Leve, 390 px · quente | 23.775 → 19.020 | 0 → 0 | 28.054.905 → 28.120.441 | 28.054.905 → 28.120.441 | 139 → 139 | 0 → 0 |
| Sem gesto inicial · Detalhada · frio | 5.694.691 → 5.878.337 | 4.851.918 → 4.864.835 | 136.582.521 → 136.648.057 | 150.214.013 → 150.279.549 | 131 → 131 | 3 → 3 |
| Sem gesto inicial · Detalhada · quente | 23.775 → 23.775 | 0 → 0 | 136.582.521 → 136.648.057 | 150.214.013 → 150.279.549 | 131 → 131 | 3 → 3 |
| Sem diagnóstico · Detalhada · frio | 5.694.691 → 5.874.125 | 4.851.918 → 4.864.835 | 136.582.521 → 136.648.057 | 150.214.013 → 150.279.549 | 130 → 130 | 3 → 3 |
| Sem diagnóstico · Detalhada · quente | 23.775 → 19.020 | 0 → 0 | 136.582.521 → 136.648.057 | 150.214.013 → 150.279.549 | 130 → 130 | 3 → 3 |

## Fatores por duração

Mediana inicial dividida pela mediana final. Valores abaixo de 1 indicam aumento do tempo. A diferença absoluta aparece para valores iniciais nulos.

| Condição | SVG | 3D | Cena completa | CPU p50 | GPU p50 | Quadro p95 | Gesto p95 | Preparação | Maior tarefa |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| M5 · Detalhada · frio | 4,93× | 2,33× | 2,12× | 0,97× | 0,90× | 1,00× | 1,00× | 2,06× | 3,16× |
| M5 · Detalhada · quente | 6,30× | 2,76× | 2,17× | 1,07× | 1,21× | 1,00× | 0,99× | 2,60× | 4,53× |
| M5 · Automática · frio | 4,90× | 2,38× | 2,07× | 1,21× | 0,97× | 0,98× | 0,99× | 2,32× | 3,03× |
| M5 · Automática · quente | 6,17× | 2,78× | 2,19× | 1,27× | 0,98× | 0,99× | 0,99× | 2,59× | 4,41× |
| M5 · Leve, 390 px · frio | 6,84× | 2,98× | 2,92× | 1,18× | 0,81× | 0,99× | 1,00× | 2,28× | 3,16× |
| M5 · Leve, 390 px · quente | 6,62× | 2,82× | 2,72× | 1,03× | 0,99× | 0,99× | 1,00× | 2,32× | 4,25× |
| Sem gesto inicial · Detalhada · frio | 4,98× | — | 2,20× | 1,00× | 1,05× | 1,01× | 0,99× | 2,09× | 2,98× |
| Sem gesto inicial · Detalhada · quente | 6,27× | — | 2,28× | 0,94× | 0,97× | 1,00× | 1,00× | 2,25× | 4,46× |
| Sem diagnóstico · Detalhada · frio | 5,03× | 2,40× | 2,06× | — | — | 1,01× | 0,99× | 2,45× | 3,05× |
| Sem diagnóstico · Detalhada · quente | 6,56× | 2,93× | 2,17× | — | — | 1,03× | 1,01× | 2,54× | 4,36× |
