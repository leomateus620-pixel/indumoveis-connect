# Evolução comercial — Indumóveis 2027

A rota `/dashboard-comercial` tem visão geral, recortes por pavilhão/segmento e
detalhamento de lotes. Carrega como rota própria; não inicializa o WebGL nem
solicita modelos, texturas ou controles do mapa. Os marcadores do parque e a
dashboard leem a mesma consulta `get_commercial_overview`, pelo cache de
`src/lib/api.ts`. Detalhes do mapa, das plantas e da dashboard leem a mesma
projeção de lotes, vinculada por edição e ID persistente. As mutações oficiais
invalidam essas consultas pelo `useDbMutation`.

## Edição, documentos e inventário

O projeto Indumóveis Connect foi conferido pelo conector Lovable e comparado
com a ponta do repositório. A edição de destino é a ativa Indumóveis 2027,
de 14 a 23 de maio, com fuso America/Sao_Paulo. A política guarda o nome e
SHA-256 do PDF de 26/05/2025. As tabelas de módulos e o PDF do parque também
têm origem rastreável. Os nomes impressos servem apenas à conciliação
documental; nenhuma ocupação, empresa ou negociação é criada a partir deles.

- **P12:** 254 módulos distintos, 848 m² e R$ 228.960,00 de potencial bruto.
  Área total da planta: 1.650 m².
- **P8:** seis módulos comerciais (01, 03, 04, 05, 06 e 07), 394,70 m² e
  R$ 114.463,00, alinhados aos seis módulos físicos da aba "Pav. 08" do
  controle (o total "7" da coluna QTD conta empresas: o módulo 5 tem duas
  marcas). O antigo 08 era o vão de acesso e foi retirado da comercialização
  (ver "Regularização de dezembro de 2026"). Área total da planta: 937,32 m².
- **P13:** 80 módulos; 78 confirmados somam 352 m² e R$ 158.400,00. A linha
  impressa 34–37 repete 34–35; a hipótese 36–37, 6 m² cada, está registrada
  como pendente. Os 364 m² e R$ 163.800,00 são condicionais à confirmação.
  Área total da planta: 850,50 m².
- **P1:** os 14 espaços comerciais e suas áreas foram preservados.
  Sem preço de tabela. P3 e P14 têm regra de referência e nenhum lote criado.
- **Exterior:** 68 lotes individuais, dos quais 52 de indústria, comércio e
  serviços (11.212 m²) e 16 do Salão do Automóvel (3.632 m²). Os códigos comerciais `EXT-01` a
  `EXT-68` têm UUID por edição e vínculo com a geometria individual. As
  referências do contorno original ficam na evidência. Os antigos 69 e 70
  permanecem fora do estoque. O Salão do Automóvel não recebe tarifa por m²;
  doze dos seus lotes têm preço oficial por espaço.

O subtotal de tabela dos 44 lotes externos com tarifa confirmada é
R$ 174.746,00. Oito lotes comerciais continuam sem preço até a validação da
esquina: 09–10, 35–38 e 41–42. Nos antigos contornos que tocavam duas vias,
a subdivisão visual não é, por si só, evidência cadastral de que um membro
específico seja de esquina.

Nos lotes externos a metragem é a medida nominal declarada para o módulo da
quadra (203 ou 227 m²), com a anotação individual de 243 m² nos lotes 14 e 28. A medida de 227 m² do lote 57 foi confirmada expressamente pelo usuário
em 13/11/2026, em complemento à planta, que não a imprime nesse lote.
Divisas reconstruídas dentro dos antigos contornos compartilhados são
descritas no registro geométrico; áreas comerciais não são extraídas de
pixels, coordenadas ou do contorno reconstruído.

As revisões publicadas de P8, P12 e P13 ganharam sucessoras com as áreas
comerciais. As partes vetoriais, identidades e revisões anteriores foram
preservadas. A auditoria registra grupo, módulos documentais, área conjunta,
divisão e validação; geometria e área total do edifício são independentes.

## Preços, valores e permissões

O bruto de tabela é `round(area_m2 * tarifa_em_centavos)` no PostgreSQL
(`numeric`, centavo mais próximo; empate arredondado para cima para valores
positivos). A tarifa de esquina substitui a regular; área ou esquina não
validada impede o preço definitivo. A revisão de esquina exige escrita em
Mapa e Comercial, evidência e revisão anterior esperada.

O preço negociado por lote continua no fluxo existente. O vendedor pode
copiar explicitamente o valor de tabela para um campo de negociação e
editar o valor acordado. No contrato, as condições da política são
registradas separadamente e com histórico. Pode-se escolher uma modalidade
de desconto com evidência; pontualidade é condição, não recebimento.
Administração/limpeza interna, administração/limpeza externa, PPCI externo e
alvará provisório são quatro itens distintos. Cada taxa é registrada uma
vez por contrato e expositor. Contratos mistos exigem justificativa de
incidência. Nenhuma taxa ou desconto é lançado automaticamente no valor
negociado. Novos contratos vinculados à política respeitam o limite de 18
parcelas e o último vencimento em 30/03/2027, dentro do calendário corrente
da edição. Contratos e pagamentos anteriores não são recalculados.

O total vendido é o número de lotes com situação `vendido` em
`space_status_v`, decorrente da assinatura registrada pelo fluxo oficial.
O denominador são os lotes comerciais do recorte, inclusive os bloqueados;
sem estoque, o percentual é ausente. Área vendida e valor contratado são
outras métricas. Lotes sem preço não contam como R$ 0,00. A área e o preço
conhecidos apresentam cobertura explícita. Um contrato ou negociação de
vários segmentos entra uma vez na visão geral; o total integral é omitido
nos recortes mistos, sem ratear taxas e pagamentos por aproximação.

A leitura de estoque comercial exige Mapa e Comercial. O banco omite
valores financeiros sem Financeiro, valores de contrato sem Contratos e
nomes sem Empresas. As tabelas auxiliares e views internas não são
consultáveis diretamente pelo cliente. Os eventos são transições reais de
assinatura e cancelamento, agregados por lote, direção e data civil da
edição. Recebimentos de contratos cancelados são preservados.

## Regularização de dezembro de 2026 (migração 0028)

Aplicada pelo executor oficial na edição ativa `49af7d79-9bef-4981-9ecd-ddf64928036e`.
A planilha não é dependência em tempo de execução: os valores ficam no banco.

**Área Externa.** Os lotes EXT-45 a 48 e EXT-58 a 65 (Salão do Automóvel,
227 m², disponíveis, sem tarifa) receberam o preço oficial de R$ 3.859,00 em
`commercial_fixed_prices` (política 1). Cada um foi conferido contra a linha
individual da aba "Área Externa" já registrada em `external_control_quotes`
(linhas 45–48 e 56–63, VALOR ORÇADO, M² FECHADO vazio). A trilha fica em
`commercial_fixed_price_imports` e em `audit_log`: edição, lote, código,
aba, linha, referência da importação (`Controle Espaços Indumóveis
2027(1).xlsx`) e o nome e SHA-256 do controle conferido. A migração é
idempotente e aborta se qualquer outra unidade, regra, área ou contrato
mudar. Não foram alteradas `commercial_pricing_rules`, áreas, os 47 lotes já
precificados nem os demais pavilhões. As nove unidades de linhas conjuntas
(09, 36, 37, 41, 42, 43, 44, 49 e 50) continuam sem valor por unidade.

**Bloqueio na origem.** `commercial_sale_block` e `preview_guided_sale` não
bloqueiam mais por classe de esquina quando há preço oficial por espaço
confirmado (`pricing_basis = 'fixed'`, `priced`, valor positivo): a revisão
só escolheria a tarifa por m². Continuam bloqueando venda existente, bloqueio
administrativo, falta de permissão, área em conflito, alcance de esquina
pendente e ausência de valor oficial. O cliente espelha a regra com
`hasOfficialSpacePrice` (`src/lib/commercial.ts`).

**Encargos.** `guided_sale_payment` devolve `spaceTotalCents`, `fees`
(`key`, `label`, `amountCents` de `commercial_fee_rules`), `feesTotalCents`,
`grandTotalCents`, `feeOptions` (taxas oficiais do escopo) e `schedule`
calculado sobre o total com encargos. Externo e Salão: limpeza externa, PPCI
externo e alvará provisório. Interno: limpeza interna e alvará provisório.
Cada taxa entra uma vez por contrato, nunca por unidade, e só quando marcada,
com evidência. `deals.total_cents` e `deal_spaces.price_cents` guardam apenas
o espaço; `contracts.total_cents` guarda espaço + encargos; os encargos ficam
em `commercial_contract_terms`. O gatilho da venda guiada só aceita um total
de contrato igual à negociação mais os encargos da última condição
registrada. `get_guided_sale` devolve `charges` lidos desses registros.
Limites de parcelas, calendário e permissões não mudaram. Contratos
históricos não são recalculados.

**P8-08.** A revisão 3 da planta do Pavilhão 8 é a corrente: seis ambientes
comerciais e os seis elementos de arquitetura copiados; revisões 1 e 2
intactas. `commercial_space_retirements` registra a retirada de `P8-08`
(`006f4cec-8133-476f-9038-d583742904c7`). A unidade sai de
`commercial_inventory_v`, `commercial_lot_facts_v`, `space_status_v`, dos
RPCs de mapa, planta, visão geral e detalhes, e dos seletores. O servidor
recusa novos vínculos: `preview_guided_sale`, `save_guided_sale`, `save_deal`
e um gatilho em `deal_spaces` e `contract_spaces`. Nada foi renumerado ou
apagado. O inventário passa de 566 para 565 unidades.

**Ensaio.** `scripts/qa/external-regularization.mjs` roda em PostgreSQL local
descartável, dentro de uma transação revertida: aplica o bloco de registros
duas vezes (idempotência) e cobre preço oficial, venda de dois lotes com PPCI
e limpeza externa, total e parcelas, reabertura do pagamento, troca de taxa
na assinatura, lotes preservados, exceções, contratos anteriores e a recusa
do P8-08. Os testes de interface estão em
`src/features/guided-sales/external-regularization.test.tsx`.

## Medidas de frente e lateral (migração 0029)

Só medidas e apresentação. Preço, disponibilidade, venda, contrato, pagamento, permissão e pavilhões não mudaram; a migração compara áreas, preços fixos, regras, negociações, vínculos e contratos antes e depois e aborta se algo diferir.

### Registro

`external_measurements` guarda, por `edition_id` e `space_id`, a frente e a lateral confirmadas na prancha `V1 - Mapa parque Externo (10).pdf` (página 1), com quadra, face e rua no localizador e a evidência do módulo da quadra. A área declarada continua em `spaces.area_m2` e em `commercial_external_geometry.declared_area_m2`: 203 m² e 227 m² nunca são trocados pelo produto das cotas (203,4 e 227,13).

| Lotes       | Quadra | Frente documental       | Área   | Frente | Lateral |
| ----------- | ------ | ----------------------- | ------ | ------ | ------- |
| EXT-01 a 08 | I      | face Sul, Rua Argentina | 203 m² | 11,3 m | 18 m    |
| EXT-11 a 13 | D      | face Sul, Rua Argentina | 203 m² | 11,3 m | 18 m    |
| EXT-15 a 22 | I      | face Norte, Rua Uruguai | 203 m² | 11,3 m | 18 m    |
| EXT-23 a 27 | D      | face Norte, Rua Uruguai | 203 m² | 11,3 m | 18 m    |
| EXT-29 e 30 | J      | face Sul, Rua Uruguai   | 227 m² | 11,3 m | 20,1 m  |
| EXT-45 a 48 | J      | face Norte, Rua Brasil  | 227 m² | 11,3 m | 20,1 m  |
| EXT-51 a 56 | E      | face Norte, Rua Brasil  | 227 m² | 11,3 m | 20,1 m  |
| EXT-58 a 65 | L      | face Sul, Rua Brasil    | 227 m² | 11,3 m | 20,1 m  |
| EXT-66 a 68 | F      | face Sul, Rua Brasil    | 227 m² | 11,3 m | 20,1 m  |

São 47 lotes e 94 registros (revisão 1, estado `confirmed`), mais uma linha em `audit_log` por registro (`migration: 0029`). O conferente gravado é o identificador nulo: o registro veio da migração, sem conta individual.

Ficam sem frente e sem lateral, com `A confirmar` na ficha e nenhuma cota no mapa:

- EXT-14 e EXT-28 (243 m²) e EXT-57 (227 m², Quadra O): sem cota individual na prancha.
- Os 18 lotes em envelopes conjuntos, cuja divisa interna é esquemática: 09/10, 31 a 34, 35/36, 49/50, 37/38, 39/40, 41/42 e 43/44. A medida do grupo não é repetida em cada lote.

A migração confere, para cada lote, o hash da prancha, a quadra, a rua da frente, a área e a ausência de envelope conjunto, e para se uma exceção receber medida. Reexecutada, não duplica nada; se encontrar outra medida no mesmo eixo, aborta.

### Cotas no mapa

A consulta `get_reconciled_lots` associa o UUID do espaço da edição ativa à geometria da V1. A ficha e o terreno usam os mesmos valores. O cliente não mede distâncias em pixels ou coordenadas para obter metragens.

- `mapArea` valida a revisão da prancha e a área individual. `edgeMeasure` exige os dois registros confirmados, sem partes, e a rua. Uma referência de quadra sozinha não libera cotas.
- `V1_LOT_FACES` em `data/territory.ts` guarda os extremos da frente e do fundo dos 47 retângulos documentados, junto das coordenadas originais. `lotDimensions.ts` confere UUID único, número, ID de geometria, área declarada, página, quadra, face e rua da revisão 0029. Valida os quatro segmentos no anel e a adjacência da rua antes de desenhar. Na Rua Brasil, o 45 tem frente norte e o 59 tem frente sul. A lateral fica à esquerda na prancha. Somente se o rótulo sair da janela útil pode ocupar a outra lateral do mesmo retângulo.
- `LotAnnotations.tsx` desenha a mesma camada vetorial na planta 2D e nas três vistas da câmera 3D. O número e a área aparecem quando o bloco cabe dentro do polígono. De perto entram a frente contínua e a lateral tracejada, ambas com terminais. Quando falta espaço, o selecionado recebe prioridade. Os lotes 14 e 28 mantêm 243 m² e o 57 mantém 227 m². As divisas esquemáticas mantêm apenas o número e a situação.
- O movimento da câmera reprojeta os pontos e atualiza os elementos existentes. A camada ignora gestos e cliques. A opção de ocultar números oculta também as anotações.

### Ficha do mapa sem origem documental

`CommercialEvidence` tem duas variantes. `audit` (padrão) é a conciliação completa e segue em Comercialização, Dashboard Comercial, resumo do controle, exportação e venda guiada. `map` é usada pela ficha do mapa e das plantas: mostra Área, Frente, Lateral, Valor oficial e, quando houver, Orçamento e Valor negociado, sem planilha, prancha, linha, célula, página ou hash. Na área externa, valores idênticos do mesmo espaço aparecem uma vez com seus respectivos rótulos. O orçamento coletivo permanece separado. A ficha de vendidos mostra a composição numérica sem reproduzir justificativas ou fontes da auditoria.

## Verificação reproduzível

Execute `scripts/verify-commercial-pricing.sql` e
`scripts/verify-commercial-analytics.sql` como administrador do banco.
Os cenários de teste usam uma transação com rollback e verificam inventário
por edição, tarifas, preservação do histórico, bloqueio de acesso, assinatura,
cancelamento, recebimentos e reabertura. As migrações estão em
`supabase/migrations/20261113*_commercial_*.sql`.

A comparação de polígonos valida conservação de contornos e individualização,
e a checagem de recursos da rota valida a ausência de arquivos da cena 3D.
Os testes de navegação e de viewport usam dados de demonstração separados do
banco da edição.

## Aplicação e resultado no Lovable

A aplicação usou a operação direta `query_database` no Supabase conectado.
Os seis primeiros arquivos foram aplicados em uma transação e o leitor de
revisões de esquina em outra. Os textos integrais foram registrados no
histórico do Supabase, com hash conferido contra cada arquivo local.

| Versão         | Migração                                    |
| -------------- | ------------------------------------------- |
| 20261113080000 | Domínio comercial                           |
| 20261113081000 | Política e áreas internas 2027              |
| 20261113082000 | Evidência externa                           |
| 20261113082500 | Identidade e inventário externo             |
| 20261113083000 | Termos de contrato e parcelamento           |
| 20261113123000 | Consultas de análise comercial              |
| 20261113124000 | Evidência e histórico de revisão de esquina |

A conferência após aplicação contou **423 espaços comerciais distintos**,
com acréscimo de exatamente 68 espaços externos. As assinaturas de verificação
do P1, dos campos anteriores dos espaços, das revisões publicadas anteriores,
dos contratos e dos pagamentos permaneceram iguais. As verificações
transacionais não deixaram registros de teste.

Uma amostra de `EXPLAIN ANALYZE` com 423 espaços retornou aproximadamente
43 ms para o resumo, 83 ms para o detalhamento geral e 47 ms para os lotes do
P12. São tempos no banco, sem latência de rede, e não representam um teste de
carga. A resposta JSON do resumo, compartilhada com o mapa, tem cerca de
3,9 kB antes de compressão.
