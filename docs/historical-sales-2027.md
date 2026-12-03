# Vendas históricas da Indumóveis 2027

A carga de 3 de dezembro de 2026 conciliou **68 vendas, 398 lotes, R$ 623.060,49 em espaços e R$ 658.980,49 em contratos**. O catálogo da edição ativa contém 566 lotes. A prévia encontrou zero contratos já existentes. A reexecução das 68 linhas aplicadas encontrou os mesmos 68 registros.

## Conciliação da origem

| Área | Linhas / lotes conciliados | Espaços conciliados | Contratos conciliados | Linhas / lotes já existentes na prévia | Linhas / lotes pendentes | Espaços pendentes | Contratos pendentes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| P01 | 10 / 10 | R$ 81.000,00 | R$ 84.360,00 | 0 / 0 | 2 / 2 | R$ 16.200,00 | R$ 17.160,00 |
| P03 | 14 / 78 | R$ 96.100,00 | R$ 101.380,00 | 0 / 0 | 0 / 0 | R$ 0,00 | R$ 0,00 |
| P12 | 17 / 246 | R$ 194.216,00 | R$ 199.426,00 | 0 / 0 | 0 / 0 | R$ 0,00 | R$ 0,00 |
| P13 | 7 / 31 | R$ 55.460,00 | R$ 57.560,00 | 0 / 0 | 0 / 0 | R$ 0,00 | R$ 0,00 |
| Exterior | 19 / 27 | R$ 93.662,49 | R$ 113.632,49 | 0 / 0 | 0 / 0 | R$ 0,00 | R$ 0,00 |
| Base | 67 / 392 | **R$ 520.438,49** | **R$ 556.358,49** | 0 / 0 | **2 / 2** | **R$ 16.200,00** | **R$ 17.160,00** |

As 69 linhas da referência totalizam 394 lotes, R$ 536.638,49 em espaços e R$ 573.518,49 em contratos. Os totais da base reconciliada e da pendência recompõem esse controle ao centavo. A área externa contém 23 lotes vendidos no segmento geral e quatro no Salão do Automóvel.

A decisão administrativa posterior confirmou a venda coletiva do P08 por **R$ 102.622,00**, correspondente ao orçamento integral de 394,70 m². A venda vincula seis lotes reais e as seis linhas de ocupantes ficam associadas ao mesmo contratante. A correspondência pela metragem individual apontou os lotes 01 e 03 a 07 da planta atual. O lote 08 tem metragem pendente e fica fora da área negociada conferida. O identificador comercial é o ID da negociação e a referência documental continua em branco.

O P01 manteve os 15 espaços do catálogo vigente. A planta classifica o ambiente 15 como comercial e identifica sua função de banheiros. O vínculo foi registrado nessa identidade física. As duas linhas com número de contrato repetido aguardam evidência documental. As sete referências do P14 ficaram no histórico privado de conciliação de 2025.

## Dados persistidos

- Há 31 documentos compatíveis com o cadastro global e 37 vendas com o campo cadastral em branco. As participações de 2025 mantêm sua proveniência. Os registros de 2027 foram criados ou reutilizados na edição ativa.
- A receita de espaços vem de `VALOR DO ESPAÇO` e o contratual, de `TOTAL CONTRATO`. Taxas e despesas somam R$ 35.920,00. O orçamento e as condições ficam na origem privada. Para uma venda com preço global, os itens recebem partes iguais em centavos e o resíduo segue a ordem numérica dos lotes. A soma dos itens retorna ao valor de espaços da venda.
- Dez lotes externos receberam preço de referência baseado no orçamento e na área conferida. O cadastro guarda a origem e mantém a classificação de esquina e a tarifa oficial do catálogo. Os lotes 41 e 42 têm orçamento global, com divergência entre a área negociada informada e as áreas físicas. O preço por lote desse par segue em conferência.
- Os 68 contratos foram registrados como vendas históricas com documento pendente. As verificações encontraram zero assinaturas, emissões, parcelas e pagamentos criados pela carga. O ateste posterior exige PDF privado ativo, a versão conferida e a data do documento. O cancelamento segue a transição existente e libera o estoque.

## Operação e versões

A leitura administrativa usa as abas e os cabeçalhos do Excel. O arquivo original é conferido como conjunto de linhas comerciais. A preparação conserva o conteúdo da célula, o identificador físico expandido, aba, linha, edição e SHA-256. Os arquivos locais resultantes são privados.

```sh
python3 scripts/import_sales_2027.py '/caminho/controle-com-cnpj.xlsx' \
  --original '/caminho/controle-original.xlsx' \
  --confirm-p8-collective
```

No banco da edição ativa de 2027, `stage_historical_sales` recebe os metadados e lotes de linhas do JSON preparado. `report_historical_sales` retorna a prévia quando a contagem do lote está completa. A aplicação chama `apply_historical_sale` uma vez por linha apta, em transações independentes. O relatório é consultado novamente ao final. A chave composta da edição, área física, referência e lotes identifica uma venda entre versões do arquivo. Mudanças cadastrais ou comerciais ficam rastreáveis na revisão do lote. A Dashboard Comercial exibe as pendências para administradores.

As migrações `20261203190000_historical_sales_2027` e `20261203191000_commercial_sale_records` estão versionadas em `supabase/migrations`. O mecanismo do Lovable aplicou os mesmos corpos como Drizzle `0005_historical_sales_2027` e `0006_commercial_sale_records` no Supabase `vxindnnsptxerukhyhek`. Os hashes dos arquivos Drizzle conferem com as entradas 6 e 7 do journal efetivo. As definições das funções instaladas também conferem com as definições executadas no banco descartável.

## Verificação

`scripts/import_sales_2027_test.py` cobre intervalos, centavos, cabeçalhos, cancelamentos, referência sem comprador e documento ambíguo. `scripts/verify-historical-sales.mjs` exercita a transação por venda, o estoque concorrente em duas sessões, o reprocessamento, a ordenação, o ateste, a venda guiada posterior, o cancelamento e os papéis de consulta em banco descartável. A validação dos anexos reais conferiu a identidade comum dos dois conjuntos de módulos do P12, a venda única dos dois lotes externos e a venda com taxa e espaço zerado.
