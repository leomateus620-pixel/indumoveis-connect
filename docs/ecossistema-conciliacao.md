# Ecossistema e conciliação da área externa

Consulte também a [manutenção central de pessoas e acessos](cadastro-central.md) e a [visualização do organograma](organograma.md) para as mudanças posteriores às migrações desta etapa.

## Escopo e publicação

A rota autenticada `/ecossistema` usa o catálogo de comissões da edição ativa. Um catálogo vazio de integrantes é um estado válido. A aplicação, as migrações e o build nunca carregam o kit. Nenhum nome, contato, retrato, documento ou valor de negociação do lote deve entrar no repositório. As capturas e as tabelas de conciliação ficam na entrega restrita.

As migrações abaixo já estão no histórico da branch principal pelo fluxo Drizzle do Lovable. Em uma instalação nova, provisionar o bucket privado `eco-portraits` pelo serviço de Storage antes da segunda etapa. Nunca inserir objetos diretamente nas tabelas de Storage do serviço.

1. `0019_external_reconciliation.sql` adiciona referências do controle, evidências de medidas e opções de preço. Envolve as consultas de inventário e venda e atualiza a prévia transacional.
2. `0020_0020_ecosystem.sql` cria o diretório, autorizações, histórico, visão para seletores e extensão compatível da Agenda. O nome é o registrado no journal.
3. Conferir o journal contra o SHA-256 de cada arquivo e validar a privacidade do bucket. Conferir privilégios por papel e ausência de carga automática. Não reaplicar SQL já registrado.

## Contrato de leitura e escrita

- `src/lib/api.ts` centraliza as consultas e mutações da interface. As chaves consideram edição, usuário e escopo. A rota e o Portal usam o mesmo destino e as mesmas verificações. A leitura efetiva depende do banco.
- Pessoas têm ID próprio e perfil opcional. O cadastro por edição guarda origem, versão, referência de linha e revisão. O histórico é restrito. Participações unem uma pessoa a uma comissão da mesma edição ou registram uma entidade independente. Não há aresta entre unidades, portanto o modelo não admite ciclos ou subordinação implícita.
- As permissões `ecossistema` e `contatos_ecossistema` são independentes. Não há concessões a papéis existentes. Continua valendo o administrador previsto em `can_read` e `can_write`. O e-mail é projetado apenas com leitura de contatos. Alterá-lo exige manutenção de ambos os módulos, revisão vigente e ausência de colisão. O avatar de login permanece intacto.
- Solicitar revisão, aprovar convite e vincular perfil são operações separadas. O servidor usa o destinatário do cadastro após a aprovação administrativa, sem atribuir papéis. Uma resposta incerta exige conferir o provedor. A vinculação por `eco_link_profile` requer prova individual e cadastro elegível.
- A Agenda mantém perfis legados e comissões. A chave de apresentação `person_` é separada antes da chamada ao banco. O editor com acesso chama `save_activity_v2`, que encaminha a transação à função existente. O gatilho na versão valida escopo, participante, principal e duplicidade, preservando relações organizacionais nas escritas legadas. A associação de um perfil não reenvia avisos. Só participantes elegíveis projetados como perfil entram nos mecanismos de entrega. O filtro pessoal consulta atribuições explícitas.
- As fontes de preço são independentes. `get_reconciled_lots` parte da função mascarada correspondente e anexa evidências por edição, geometria e ID. A cotação do controle é da linha inteira. Uma duplicidade de fonte é sinalizada. O painel mantém a alocação técnica separada do valor da negociação. A versão comercial de uma venda externa histórica permanece pendente até existir prova.
- `get_reconciled_sale` consulta a operação, termos e escolha gravada. `preview_guided_sale` considera alternativas documentadas, aprovadas e vigentes, exige escolha quando há alternativas e impede aceitar automaticamente uma esquina sem revisão. A escolha e a aplicação de benefício entram na assinatura da prévia conferida no salvamento. A base anterior deve fechar com o líquido informado, excluindo taxas. Um valor já líquido não sofre nova dedução.
- Cotas individuais só são mostradas quando confirmadas, com sua evidência. As dimensões de bloco são limitadas ao hash da prancha analisada. O produto serve à conferência. A orientação da câmera não afeta medidas.

## Ensaio de pessoas em ambiente isolado

O pré-processador usa Python e Pillow. A saída precisa ser um diretório privado novo. O simulador usa PostgreSQL local, porta explícita e nome de banco iniciado por `indumoveis_eco`. Requer um administrador de teste. A pasta de objetos desse ensaio é local.

```sh
python3 scripts/eco_prepare.py "$KIT" "$PROMPT" "$PRIVATE"
node scripts/eco-review.mjs preview "$PRIVATE/manifest.json" "$TEST_ADMIN"
node scripts/eco-review.mjs apply "$PRIVATE/manifest.json" "$TEST_ADMIN" "$PRIVATE/decisions.json"
node scripts/eco-review.mjs undo "$PRIVATE/manifest.json" "$TEST_ADMIN" "$BATCH"
```

Definir `PGDATABASE` e `PGPORT` para o banco descartável. Conferir o manifesto com a fonte e revisar o arquivo `preview.json` em ambiente privado. A lista de decisões só inclui itens resolvidos. Cada decisão contém `ref`, `token` da prévia e `proof`. Usar `identity: true` apenas para a pessoa confirmada, `email: true` para trazer o contato ao criar e `photo` com o hash original após conferência nominal. Contatos de pessoas existentes são complementados separadamente na ficha. Para associação usar `area` com `reuse` e `confirmedId`, `distinct` para criação explicitamente aprovada ou `entity` para um cargo independente. Omitir campos indecisos. A segunda execução exige nova prévia. Reversão usa o identificador do lote retornado na execução. O histórico e os vínculos posteriores ficam protegidos.

As oito equivalências L08, L14–L18, L21 e L29 seguem em revisão. L12, L28 e L30 exigem confirmação prévia de ausência. L03 e L12 não informam ocupantes. L10 requer identidade completa. L20, L26 e L31 têm lotação pendente. L32 e L33 não implicam hierarquia. Bloqueios de retrato independem da participação. As regras do kit são específicas desta edição.

## Composição e acessibilidade

O estudo comparou faixa com grade, índice lateral e faixas horizontais com os mesmos nomes sintéticos. A grade mostrou 16 nomes completos no primeiro quadro a 1280 × 720, contra 8 e 7. A 360 px as três opções mostraram 5. A interface combina grade, navegação por área e lista alfabética. As linhas de participação terminam nos integrantes diretos. A busca local não envia o texto na URL. A ficha abre ao lado ou em painel inferior e devolve foco ao controle de origem.

| Referência de interação | Decisão observável e forma de revisar |
| --- | --- |
| affectUI | Busca junto à troca de modo, ações na ficha e confirmação antes da alteração. |
| Motion | Conferir abertura e retorno com movimento normal e reduzido. |
| Anime.js | Intervalos de 38 ms limitados a dez passos. O último cartão entra em até 560 ms. |
| Remotion Skills | Comparar quadros da ficha em 0, 120 e 300 ms. |
| Lottie Web | Ícone de confirmação pontual e resultado legível no retorno da mutação. |
| Manim | Destacar participações diretas e conferir pessoas com dois vínculos. |
| Motion Canvas | Painel derivado da seleção atual, inclusive após troca rápida. |
| Konva | Fundo decorativo independente dos botões e áreas de toque. |
| Two.js | Coordenadas locais em CSS para ramos de participação que acompanham a quebra de linha. |
| gifenc | Comparação de quadros sintéticos fora da aplicação. |
| Shifty | Curva compartilhada e transições CSS interrompíveis. |
| LUME | Profundidade discreta entre papel, seleção e painel. |
| TweenJS | Substituir o elemento animado pelo ID atual, sem temporizador para reabrir a seleção anterior. |

Nenhum motor de animação foi adicionado. A referência da Fenasoja orientou apenas a navegação progressiva. A referência editorial orientou retrato, título e divisórias.

## Verificação e reversão

Executar `bun run test`, `node_modules/.bin/tsc --noEmit`, `bun run build` e `bun run lint`. Comparar o lint com o mesmo commit da base em uma árvore limpa. Para integração, usar um banco recém-criado em cluster local de testes, com `INDUMOVEIS_QA_DB` apontando para 127.0.0.1 e nome `indumoveis_eco_test`. `node scripts/qa/bootstrap.mjs` prepara o esquema vazio e `node scripts/qa/eco-commercial.mjs` executa os dois cenários SQL em transações revertidas. Os testes de navegador usam emissores simulados e dados de demonstração.

Para retirar a interface, reverter o commit da PR por novo commit. As leituras e gravações legadas são compatíveis. Desabilitar novas operações antes de qualquer reversão estrutural. Manter dados, histórico e journal. Se for preciso retirar as referências, comparar todas as colunas com a carga identificada por edição, hash, aba e linha, arquivar e remover apenas as linhas intactas em uma transação controlada. Nunca remover vendas ou rateios. Se for necessário restaurar funções, avançar o journal com uma migração compensatória revisada, em ordem inversa, preservando o histórico e garantindo antes que nenhum cliente ou dado dependa do esquema. Manter o bucket privado.
