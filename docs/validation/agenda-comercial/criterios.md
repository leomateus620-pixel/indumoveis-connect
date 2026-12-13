# Critérios de aceite definidos em 13/12/2026

A referência é o commit `ed5e50b`. A aplicação publicada permite apenas consulta. As gravações, o relógio, os dispositivos e os provedores ficam no laboratório local.

| Fluxo | Prova que impede a aprovação |
| --- | --- |
| Semana e programação | A soma de dois intervalos sobrepostos, um dia inteiro e um item sem fim precisa ser 2h30 em quatro compromissos. O calendário vazio continua navegável. A data atravessa mês e ano no fuso da edição. |
| Amanhã e avisos | A mesma atividade deve aparecer para a segunda pessoa, com controle de versão e acesso pelo ID. Derrubar o envio entre reserva e provedor precisa deixar uma tentativa recuperável. Nenhum sucesso confirmado pode ser repetido. |
| Comercial | Filtrar a lista mantém a base do segmento. Inverter a situação de dois IDs mantendo os totais deve acusar duas divergências. Dados ausentes, protegidos e zero conhecido exigem resultados diferentes. |
| Mapa | O resumo deve mostrar o preço da unidade livre ou a venda do conjunto antes de rolar. A busca confirmada deve mudar ficha e contorno juntos. O grupo não pode associar empresas por proximidade. |
| Entrega | Build local, tipos, Vitest, lint comparado com a base, provas SQL e pares de capturas em 1470 × 741 e 390 × 844. Medir resposta local e rede separadamente. Alvo de resposta visual abaixo de 100 ms e p75 de interação até 200 ms. |

O gargalo da inspeção por amostra é deixar passar erros que se compensam. A verificação por ID, a execução com múltiplas sessões e as capturas repetíveis substituem a conferência manual de cada linha. A infraestrutura física de push é uma verificação independente.

## Orientação para repetir a execução

```text
Entregue as três respostas na primeira área visível. Comece pelos casos que falham no checkout e pelo isolamento do PostgreSQL. Preserve as decisões do AGENTS.md, o mapa persistente, a geometria e as regras de acesso. Rejeite a mudança se ela expuser um campo, perder uma entrega recuperável ou introduzir divergência de inventário. Comprove o comportamento nos builds, nas consultas e nas jornadas com teclado e toque. Publique a revisão em branch, sem fazer deploy. Registre no IMPOSSIBLE.md o que ficar sem prova, com a causa e o ensaio necessário.
```

A revisão é uma PR em rascunho. Antes de integrar, conferir o roteiro em homologação e observar atrasos na fila, falhas terminais, divergências e erros de navegação. Reverter o commit que introduzir uma regressão. A revisão não modifica o histórico publicado nem ativa experimentos em produção.
