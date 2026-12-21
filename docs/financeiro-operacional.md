# Financeiro Operacional da Indumóveis

## Conferir uma venda

1. Busque a empresa, número do contrato ou unidade. A posição do topo acompanha a área selecionada. A busca e os filtros de situação limitam a lista.
2. Abra a venda. Confira os espaços, taxas, PPCI e condição comercial em **Composição da venda**. Se houver uma diferença a discriminar, use o contrato para identificar sua origem. Valores dos termos que não fecham com o bruto aparecem à parte e não geram nova cobrança.
3. Para uma venda sem cronograma, abra **Organizar parcelas**, informe as datas do acordo e indique a origem. Em uma venda histórica, confira também os valores de cada parcela. A soma precisa fechar exatamente com o bruto. A confirmação grava os vencimentos para a Agenda. Não gera pagamentos.
4. Ao conferir um comprovante, use **Baixar** na parcela e informe a data efetiva. O ícone de moeda abre a conferência no celular. Revise o valor a receber, o desconto, o saldo e o líquido antes de confirmar. Abra a linha para consultar os recebimentos e os comprovantes autorizados.

O valor bruto vem do contrato inteiro. Uma venda com unidades em segmentos diferentes entra uma vez em **Várias áreas**. Vendas sem segmento cartográfico entram em **Fora do mapa**. Acesso restrito é indicado separadamente. **Em aberto** inclui o valor sem parcelas, que fica fora do vencido até existir um cronograma. **Outros contratos** permite revisar lançamentos preservados fora das vendas confirmadas, inclusive em contratos cancelados.

## Regra operacional

A determinação do responsável em 21/12/2026 institui `full_installment_2027_v1` para o Financeiro da edição 2027. O banco calcula 10% do valor integral da parcela, incluindo taxas e PPCI, com arredondamento para centavos por parcela. A data civil do recebimento deve ser igual ou anterior ao vencimento. Pagamentos parciais concedem o benefício somente na quitação pontual. Condições incompatíveis ou benefício já aplicado impedem acumulação. O servidor verifica novamente o saldo, a edição ativa, a permissão e a regra. Repetir uma confirmação idêntica com a mesma chave devolve o lançamento original.

Um exemplo sintético de R$ 100.000,00 em dez parcelas iguais ilustra os saldos.

| Situação                    |      Bruto | Desconto acumulado |    Líquido |  Recebido |  Em aberto |
| --------------------------- | ---------: | -----------------: | ---------: | --------: | ---------: |
| Sem baixa                   | 100.000,00 |               0,00 | 100.000,00 |      0,00 | 100.000,00 |
| Uma quitação em dia         | 100.000,00 |           1.000,00 |  99.000,00 |  9.000,00 |  90.000,00 |
| Dez em dia                  | 100.000,00 |          10.000,00 |  90.000,00 | 90.000,00 |       0,00 |
| Nove em dia e uma em atraso | 100.000,00 |           9.000,00 |  91.000,00 | 91.000,00 |       0,00 |

## Escopo, segurança e reversão

A migração `0026_operational_finance.sql` cria as funções, a visão privada e os registros de auditoria vazios. A consulta usa `commercial_sale_records_v`, restringe resultados por edição e preserva a proteção de vendas guiadas. Vendas privadas continuam exigindo administrador. O acesso aos dados de empresas, mapa, contratos e comercialização depende dos respectivos módulos. A Agenda lê o calendário de parcelas já existente. O pagamento real e a situação da parcela seguem no cadastro comum. O líquido com desconto é uma projeção exclusiva do Financeiro. O valor comercial, a tabela, os termos e os documentos permanecem intactos.

Para suspender lançamentos pela tela nova, revogue em migração compensatória a execução de `finance_schedule_sale` e `finance_receive_installment` para `authenticated`. Mantenha a consulta, o histórico e o gatilho `finance_guard_receipt` para impedir recobrança de uma parcela liquidada. Não apague pagamentos ou cronogramas. Qualquer correção de um lançamento confirmado requer conciliação auditada. Não há estorno automático.

## Ensaios

Execute os testes de interface pelo Vitest. Para o ensaio SQL, use uma **base PostgreSQL descartável vazia** chamada `indumoveis_finance_test` e aponte `INDUMOVEIS_QA_DB` exclusivamente para seu endereço local em `127.0.0.1`. O primeiro bloco SQL volta atrás no fim do ensaio. A prova de concorrência precisa de duas conexões e deixa os registros sintéticos somente nessa base descartável.

```sh
node_modules/.bin/vitest run src/features/finance
node scripts/qa/bootstrap.mjs
node scripts/qa/finance.mjs
```

## Referências de interface

A captura do portal orientou as cores e a tipografia. A referência editorial orientou a hierarquia dos títulos e o alinhamento dos números. As referências abaixo informaram decisões de projeto. A implementação usa o sistema de componentes do portal, HTML, CSS e controles acessíveis, sem instalar motores de renderização adicionais.

- [Affect UI](https://github.com/flohoeller/affectui), [Motion](https://github.com/motiondivision/motion) e [Anime.js](https://github.com/juliangarnier/anime) orientaram o retorno visual de seleção, a transição entre lista e detalhe e a redução de movimento.
- [Remotion](https://github.com/remotion-dev/skills), [Motion Canvas](https://github.com/motion-canvas/motion-canvas) e [Manim](https://github.com/ManimCommunity/manim) serviram de referência para revisar os estados da mesma venda em sequência e explicar a passagem do bruto ao saldo.
- [Konva](https://github.com/konvajs/konva), [Two.js](https://github.com/jonobr1/two.js) e [Lume](https://github.com/lume/lume) inspiraram a composição por camadas da barra de distribuição, da lista e do painel de conferência.
- [Lottie](https://github.com/airbnb/lottie-web), [gifenc](https://github.com/mattdesl/gifenc), [Shifty](https://github.com/jeremyckahn/shifty) e [TweenJS](https://github.com/CreateJS/TweenJS) orientaram o estudo de estados visuais curtos, com ícone e rótulo legíveis mesmo em uma captura estática. O resultado de uma baixa depende da resposta do servidor.
