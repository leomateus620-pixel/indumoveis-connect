# Mapa Comercial e localização a pé

Validação de 4 de dezembro de 2026 na rota autenticada `/mapa`, nos cinco interiores e em `/dashboard-comercial`. Mesmo Mac com Apple M5, macOS 26.6, Chromium 158.0.8127.108 e WebGL 2 via ANGLE/Metal. O parque foi testado em 1440 × 900 e em 390 × 844 com toque emulado.

## Ida e volta ao parque

A revisão inicial foi `f5018b6`. O parque ficava no ramo de rotas `_app` e os interiores no ramo autenticado adjacente. A primeira visita P8 → P13 → parque recriou o renderer. Na nova árvore, `/mapa` mantém a cena sob um layout por usuário e edição. Os links diretos dos cinco pavilhões abriram sem inicializar o parque.

| Medida | Inicial, uma volta | Implementação, dez voltas |
| --- | ---: | ---: |
| Do clique em voltar até o mapa visível e pronto | 292,1 ms | 11,0 ms (9,8–11,8) |
| Do mesmo clique até o primeiro zoom comprovado pela mudança de distância | 321,3 ms | 49,6 ms (48,9–50,4) |
| Novas inicializações do renderer na volta | 1 | 0 |
| Recursos estáticos residentes transferidos de novo | 11 (489,0 KiB) | 0 |

Na primeira volta, o visitante entrou no P8, seguiu ao P13 e retornou pelo botão do interior. Nas outras nove, voltou diretamente do P8. O teste comparou a identidade do elemento canvas, posição e alvo antes da entrada e depois da saída. Todos coincidiram. O contador de frames externos permaneceu parado durante as visitas. O navegador registrou um único contexto externo vivo em cada retorno. Depois de sair da área do mapa para a dashboard, o canvas foi removido e o renderer registrou zero contextos ativos.

Após coleta de lixo, o Chromium contou 262 listeners no documento em todos os retornos e de 745 a 940 nós. O heap JavaScript passou de 26,9 a 27,6 MiB no intervalo medido. Em quatro rotações pelos controles, o percentil 95 dos intervalos de frame foi de 16,8 ms antes e 16,7 ms depois. O ensaio cobre dez ciclos em um aparelho. A memória física da GPU e o comportamento ao longo de várias horas ficaram fora da medição.

Voltar e Avançar, retorno explícito, recarga com recuperação da câmera, tela cheia nativa, lateral aberta, filtro comercial, camadas, qualidade e iluminação foram exercitados no navegador. Na vista rasante com luz quente, a hachura segue o terreno e perde detalhe progressivamente à distância. A barra oferece seleção imediata de vista e reenquadramento no celular. [Medições iniciais](before.json) · [Medições finais](after.json) · [Iluminação quente](after-rasante-quente.jpg) · [Celular](after-celular.jpg)

## Comparação visual

As capturas usam as mesmas coordenadas de câmera e o mesmo inventário de teste nos dois builds. A amostra anonimizada cobre 566 espaços confirmados na edição ativa do banco. O programa usa a consulta de inventário a cada sessão. O arquivo de amostra é exclusivo dos testes. [Inventário da comparação](estoque-teste.json)

| Enquadramento | Antes | Depois |
| --- | --- | --- |
| Exterior superior, lotes 43–46 | [Superior](before-superior.jpg) | [Superior](after-superior.jpg) |
| Exterior oblíquo, mesmos lotes | [Oblíqua](before-obliqua.jpg) | [Oblíqua](after-obliqua.jpg) |
| P1, placas sobre a planta ilustrada | [P1](before-P1.jpg) | [P1](after-P1.jpg) |
| P8, placas de vendidos e disponível 08 | [P8](before-P8.jpg) | [P8](after-P8.jpg) |
| P13, placas compactas | [P13](before-P13.jpg) | [P13](after-P13.jpg) |
| P3, fileiras da planta | [Planta](before-P3.jpg) | [Planta](after-P3.jpg) |
| P3, perspectiva com disponibilidade | [Perspectiva](before-P3-perspectiva.jpg) | [Perspectiva](after-P3-perspectiva.jpg) |
| P12, 254 lotes | [P12](before-P12.jpg) | [P12](after-P12.jpg) |

Os sete anexos orientaram a comparação do exterior, o vínculo entre contratos e espaços, a placa do P8, o ritmo das diagonais, o mobiliário do P1, o contraste no P3 e a divisão dos controles em duas faixas. A barra usa ícones de projeção desenhados para o mapa e tipografia da aplicação. O reflexo breve da vista ativa adapta a referência Border Beam do Libraries.dev e respeita a preferência por movimento reduzido. [Catálogo](https://libraries.dev/) · [Repositório](https://github.com/Jakubantalik/Libraries.dev)

Nos vendidos, o contraste calculado pelas cores efetivas do SVG foi de **7,80∶1** nas placas de P1, P8 e P13 e **6,29∶1** nas células de P3 e P12. A perspectiva do P3 foi inspecionada em captura. O P8 tinha sete espaços comercializáveis confirmados, seis vendidos e o 08 disponível. Cada membro da venda P13 63–66 foi selecionado por teclado. Selecionar o 67 destacou os membros 67–70. No exterior, os cliques em 43, 44 e 45 atingiram os respectivos polígonos. [Venda 43–44](after-venda-43-44.jpg) · [Seleção em SVG](after-2d.jpg) · [Seleção por toque](after-P8-toque.jpg)

## Venda coletiva e banco

O Lovable aplicou a projeção aditiva `get_map_lots` antes da PR, na revisão `8523238` e com registro de migração `20261204041500`. O vínculo entre espaços usa a negociação persistida na edição. A situação documental continua independente da classificação comercial.

Em PostgreSQL local com as migrações do projeto, o teste finalizou uma venda dos lotes 2 e 3 do P12 pela função de venda guiada. As rotas consultaram esse banco por um adaptador HTTP de teste. O retorno ao parque atualizou a ocupação na mesma instância. Os dois lotes apareceram vendidos no interior e o filtro da dashboard exibiu dois vendidos. O perfil consulta recebeu a chave comum e a situação do lote com os campos privados protegidos. A transição de cancelamento devolveu os dois à disponibilidade. A transação de ensaio terminou em rollback. [Teste transacional](../../../scripts/mapa-vendas-transaction.mjs)

## Localização do visitante

A leitura vem da API de geolocalização do dispositivo. A falha reproduzida apagava a posição em caso de timeout e também após 12 segundos parado sem nova leitura. Agora o mapa exibe o horário da última posição, pausa as indicações de progresso e continua tentando. Amostras atrasadas ou incompatíveis com o deslocamento são filtradas. Novas coordenadas válidas atualizam o mesmo acompanhamento. Há um único observador, inclusive quando o visitante entra em um pavilhão. Na recarga, a aba lembra apenas a escolha de acompanhar e volta a consultar o dispositivo se a permissão continuar concedida. Encerrar a navegação libera o observador.

O teste de navegador concedeu permissão ao Chromium, emulou posições dentro do parque, interrompeu o sensor, aguardou a reconexão, mudou de coordenadas e fez uma ida e volta pelo P8. A posição permaneceu visível com sinal desatualizado e voltou a acompanhar o movimento. A recarga foi exercitada antes e depois de encerrar a navegação. Os testes de unidade cobriram recusa, imobilidade, leitura fora de ordem, aba em segundo plano e callbacks de uma assinatura encerrada. A precisão do aparelho, a cobertura de sinal e os acessos a pé no parque dependem de ensaio de campo. [Registro do navegador](localizacao.json) · [Última posição conhecida](gps-ultimo-ponto.jpg)

## Verificação do código

A suíte Vitest passou com 731 testes em 103 arquivos. O build de produção, a verificação de tipos e o ESLint dos arquivos alterados também passaram.

## Reproduzir

Use as dependências do repositório, o Chromium indicado no laboratório de navegador e um arquivo `.env` local para resolver a origem do adaptador. Os testes do navegador interceptam autenticação e REST. A venda transacional exige um PostgreSQL local descartável com as migrações aplicadas e os lotes de ensaio disponíveis.

```sh
npx vitest run --maxWorkers=3
npx tsc --noEmit
npm run build
MAP_HTTP_CACHE=1 node scripts/serve-commercial-map-build.mjs 4291
```

Em outro terminal, execute os ensaios sobre o mesmo build.

```sh
export MAP_BASE_URL=http://127.0.0.1:4291
export MAP_ARTIFACT_DIR=docs/validation/mapa-vendas
# MAP_TEST_DATABASE_URL aponta para o PostgreSQL local de ensaio.
MAP_REALISM_PHASE=after node scripts/mapa-vendas-validation.mjs
node scripts/mapa-localizacao-validation.mjs
```
