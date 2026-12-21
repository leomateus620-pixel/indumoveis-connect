# Pessoas e usuários

## Inventário de implantação

Levantamento anterior à alteração do modelo, a partir de `navigation.ts`, rotas autenticadas e públicas, SQL, componentes compartilhados e funções de servidor. P significa ID de perfil Auth e I significa ID institucional global. A edição seleciona participações e retratos. O cadastro não substitui endereços de terceiros.

| Superfície | Origem e campo atual | Leitura e escrita | Mudança e cenário de teste |
|---|---|---|---|
| Auth, Portal, AppShell e menu móvel | useMe, P, profiles, metadata, nome, e-mail e avatar | próprio titular, provedor verifica login | projeção pessoal com I, comissões e foto mesmo sem diretório. Reentrar e trocar sessão |
| Administração e auditoria | admin.tsx, useProfiles, user_roles, audit_log.actor P | administrador | incluir I sem P, revisar lote, papéis e conta. Preservar autoria e impedir autoconcessão |
| Seletor e nome | shared.tsx, P, full_name ou email | módulo do registro, escrita para escolher | lote contextual, filtrar elegibilidade, testar teclado e P legado |
| Agenda, detalhes, programação, filtros, exportação e Minhas | activity_assignees P, activity_people I, commissions, get_agenda_people e get_eco_attendees | leitura Agenda para registros, escrita para seleção | projetar nome e foto sem e-mail. Testar vínculo posterior, principal, contagem e histórico |
| Ecossistema | get_ecosystem, eco_people I, roster e memberships, Storage | diretório e contatos independentes, manutenção administrativa | mesmo retrato e vínculos ativos. Testar múltiplas comissões e edição diferente |
| Comercialização, eventos e negociação | owner_id, p_owner_id e deal_events.actor P | comercial e visibilidade da venda | manter IDs, validar novo responsável e mascaramento |
| Mapa, painel comercial e links públicos | lotes, vendedor da venda guiada e agregados | máscara das RPCs existentes | não projetar contatos nem confundir vendedor com dono da negociação. Conferir mapa e preços |
| Empresas, expositores, importação e origem | companies.created_by P, contatos externos e nomes históricos | empresas e visibilidade | exibir autor interno e manter homônimos empresariais separados |
| Vistorias | inspector_id P, index, detalhe e criação | leitura Vistorias, escrita para escolher | testar inspetor sem Ecossistema e negar diretório |
| Documentos e versões | DocumentPanel, documentos.tsx, uploaded_by P | can_read_document e módulos vinculados | filtro e autoria autorizados, manter arquivo emitido |
| Contratos e versões | contract_versions.created_by P | contratos, visibilidade | autoria atual sem trocar assinatura nem snapshot |
| Financeiro | payments.created_by P | financeiro | exibir autor sem alterar pagamento, beneficiário ou datas |
| Dashboard, PDFs e relatórios | modelos de Agenda, agregados comerciais, textos emitidos | contexto de origem | deduplicar por ID e preservar dados congelados. Sem enriquecimento de exportações com contato ou imagem |
| Notificações, dispositivos e Calendar | assignee P, outboxes, OAuth | titular e worker | nenhum disparo por lotação, sem reatribuição retroativa nem uso do contato como login |

## Como operar

Em Administração → Pessoas e usuários, importe o ZIP privado em sua forma original. O navegador confere o manifesto integral contra o resumo da fonte revisada e decodifica cada candidato WebP antes de oferecer a miniatura. Se o manifesto mudar, a nova fonte precisa ser conferida. O servidor autentica a sessão, compara o destino, o papel de administrador e a edição, relê a fonte e verifica cada decisão no PostgreSQL. A consulta de conjunto roda no banco em todas as linhas, sem limite de uma página do PostgREST. A reconciliação de respostas incertas do Auth percorre páginas do provedor.

Selecione as decisões conferidas e registre sua evidência. A opção de criar uma estrutura distinta exige revisão do catálogo. Cadastro, foto e acesso têm resultados próprios. A aplicação de cada linha serializa a conferência de revisão e catálogo. A gravação da imagem verifica os dois objetos do Storage antes de ativá-los. Uma referência de foto nova invalida o retrato anterior, preservado no histórico. Uma falha de transferência mantém o cadastro e pode ser resolvida na ficha. Uma prévia repetida identifica o cadastro e o retrato existentes.

Para manutenção individual, use a ficha e informe a fonte da correção. Cargos e comissões têm vigência por edição. Os títulos externos podem ser mantidos sem comissão. A posição do CCP é identificada explicitamente em Administração → Organograma e fica acima da Presidência. Ordem e desenho não concedem permissão. A troca de ocupante conserva a posição estrutural. A ficha da Central reúne seus integrantes. Os cargos de tesouraria aparecem de cada lado do eixo, abaixo da coordenação. Ocupantes já presentes no eixo mantêm uma única representação. Pessoas sem lotação e entidades externas permanecem disponíveis na busca e no diretório. A tela permite simular, confirmar e encerrar uma ligação. A escrita adquire trava por edição e verifica referências e ciclos no banco.

Em Meu perfil o titular vê sua lotação, contato e endereço de acesso. Alterar o contato não escreve no Auth. Alterar o login utiliza a confirmação do provedor. A identidade institucional prevalece sobre metadados de sessão. A invalidação local e entre abas transmite apenas uma indicação de atualização. Sessões ativas renovam as listas em 30 segundos e a projeção pessoal em 60 segundos. O cache de retratos usa usuário, edição, papel administrativo, ID de retrato e tamanho. O componente libera URLs temporárias ao desmontar.

## Liberação de acesso e recuperação

A habilitação exige análise do administrador por pessoa, escopo explícito e registro da evidência. A matriz é comparada novamente na reserva. Papéis que incluem administração não são uma opção de provisionamento automático. O cadastro sem conta não dá acesso. As contas existentes conservam login, MFA, papéis e métodos de autenticação. Uma coincidência de endereço, isoladamente, nunca troca a conta associada.

O caminho de novas contas é exclusivo do servidor. Configure em formulário seguro do projeto um cofre institucional autorizado compatível com a API REST do Upstash Redis. Use uma instância sem compartilhamento com o cliente, um token privado com escopo mínimo e uma chave independente de 32 bytes codificada em Base64. Os nomes de ambiente são `PEOPLE_REDIS_URL`, `PEOPLE_REDIS_TOKEN` e `PEOPLE_VAULT_KEY`. Nenhum usa prefixo VITE. Valide a política do provedor e o transporte de confirmação antes de liberar. `PEOPLE_PASSWORD_LENGTH` pode aumentar o comprimento padrão de 20 até 72. Não registrar corpos das operações ou das respostas. A instalação inspecionada não possui esses três segredos. O provisionamento deve continuar bloqueado até a configuração.

A reserva é única por pessoa. O servidor gera uma credencial aleatória com Web Crypto e usa AES-GCM com nonce aleatório e identificação da operação como dado autenticado. O cofre recebe só o material cifrado com expiração de 15 minutos. O provedor cria uma conta não confirmada. Uma transação verifica a origem, insere perfil e papel aprovado e executa a conciliação. A falha do vínculo reverte o papel. O servidor solicita a confirmação de cadastro pelo provedor. No ensaio com GoTrue, o fluxo de OTP para uma conta ainda não confirmada apagava a senha inicial. A confirmação de cadastro preservou a credencial.

Depois da confirmação, a retirada exige a sessão do próprio titular, operação ativa e botão explícito em Meu perfil. O endpoint POST tem resposta sem cache. O cofre limita tentativas e entrega apenas uma vez por GETDEL. O painel administrativo distingue envio e consumo. A recuperação é uma operação individual separada, com invalidação do material anterior e conferência da conta. A tela de entrada também oferece recuperação voluntária pelo provedor. Nunca reimportar para redefinir senhas. As instruções de implantação não autorizam disparos de e-mail.

## Verificação reproduzível

- Em um cluster PostgreSQL descartável de loopback com banco vazio de nome `indumoveis_*_test`, informe `INDUMOVEIS_QA_DB` e execute `node scripts/qa/bootstrap.mjs` e `node scripts/qa/eco-commercial.mjs`. Cada suíte funcional usa uma transação revertida.
- Em ambiente local descartável com GoTrue na porta 56478, confirmação de e-mail ativa, SMTP de teste Mailpit na 56479 e sua API na 56480, execute `bun scripts/qa/people-auth.mjs` com `QA_SIGNING_KEY` exclusivo desse laboratório. Nenhum endereço externo é chamado pelo script.
- Execute `bun run test`, `node_modules/.bin/tsc --noEmit`, `bun run build` e `bun run lint`. Separe o resultado do lint global dos arquivos tocados. O repositório inclui código gerado e bibliotecas de terceiros com falhas anteriores.
- O fluxo isolado anterior de `eco_prepare.py` e `eco-review.mjs` permanece descrito em [Ecossistema e conciliação](ecossistema-conciliacao.md). Nunca apontar o ensaio para o ambiente operacional.

| Área | Evidência obtida | Limite |
|---|---|---|
| Autenticação e conta | Dois usuários no GoTrue local, confirmação por transporte de teste, senha cruzada recusada, dois logins por usuário com encerramento, alteração de login e colisão | Sem login real, OAuth real ou entrega por serviço externo |
| Portal, Administração e Vistorias | Chrome em 1280 e 390 px com perfil operacional, foto e nome no Portal, busca por teclado e seleção de inspetor e bloqueio no acesso direto ao Ecossistema | Sessão do navegador simulada em laboratório |
| Atribuição no banco | Uma conta sintética vinculada passou na seleção de Vistorias. O banco recusou o ID da pessoa no campo de perfil e conservou o responsável após mudança de contato e nome | A vistoria foi revertida |
| Fotos e privacidade | Troca de referência com conferência dos pixels de duas imagens sintéticas e do nome no Portal de duas sessões isoladas e após recarga. Negação de imagem de outra edição, bloqueio de retirada alheia e expirada, concorrência e falha de envio. A carga autorizada validou 42 variantes de 21 retratos com download e hash | Cofre e alterações de resposta no navegador simulados, sem segredos reais |
| Diretório e organograma | Prévia no navegador a 360 e 1280 px. Projeção e gestão de relações, repetição, ciclos e edição inválida testados em SQL. [Ver medições visuais](organograma.md) | Capturas locais restritas |
| Agenda, notificações e integrações | Atribuição sem conta, perfis legados, comissões, principal, histórico e ausência de trabalho retroativo cobertos em SQL e testes de interface | Nenhuma mensagem ou sincronização real |
| Negociações, mapa, empresas, dashboards e documentos | Regressão do fluxo guiado e conciliação em SQL, testes de componentes e modelos, conferência dos totais de negócios e contratos | Sem emissão de documento ou venda real |
| Financeiro, contratos, auditoria e exportações | Inspeção dos campos de autoria, acesso por módulo e máscaras, checagem de tipos e regressão do projeto | Sem lançamento real ou reemissão de documento histórico |

## Ordem e recuperação

As migrações `0021` a `0024` precedem a versão de interface. São apenas estrutura e funções. A fila de retratos usada pelo conector tem acesso restrito e fica vazia após confirmação. A carga nominal é separada das migrações. O journal é mantido pelo Lovable. Não regravar histórico, IDs ou snapshots.

Para recuar, desabilite novas cargas e retire a interface dependente. Preserve todas as tabelas e políticas de privacidade. Revogue individualmente entregas pendentes antes de retirar o cofre. Encerre relações pela Administração com evidência, mantendo os registros históricos. Para substituir um retrato use uma nova referência conferida. Não exclua perfis ou contas em compensação. Em laboratório vazio, a reversão estrutural foi testada restaurando as funções anteriores e só então retirando as estruturas sem ocupantes, com reaplicação posterior. Uma reversão operacional deve ser nova migração compatível no Lovable, com histórico e dados preservados.
