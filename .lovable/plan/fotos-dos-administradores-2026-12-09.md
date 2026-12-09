# Fotos dos administradores

Vincular as fotos enviadas às contas:
- 1ª foto (Retrato em azul com detalhe vermelho) → Volnei Allmer
- 2ª foto (Retrato elegante em azul profundo 2) → Michele Paveglio
- 3ª foto (Retrato elegante em azul profundo 1) → Simone Casagrande

## O que muda para quem usa
- A foto aparece no lugar das iniciais no topo do sistema quando a pessoa está conectada.
- A foto aparece também na lista de usuários da Administração e nos responsáveis da Agenda.
- Quem não tem foto continua vendo as iniciais, como hoje.

## Etapas
1. Recortar cada foto em quadrado centralizado no rosto (512 px) e publicá-las como imagens do sistema.
2. Adicionar à ficha de perfil um campo opcional de foto e preenchê-lo só nessas três contas.
3. Mostrar a foto, com as iniciais como alternativa, no topo do sistema, na Administração e nos responsáveis da Agenda.
4. Conferir no navegador entrando como um desses administradores.

## Detalhes técnicos
- Migração: `alter table public.profiles add column avatar_url text` (nullable, sem default); políticas atuais de `profiles` mantidas.
- Imagens via `lovable-assets`; `avatar_url` recebe a URL `/__l5e/assets-v1/...` do ponteiro.
- `useMe`/consultas de pessoas em `src/lib/api.ts` passam a ler `avatar_url`; componente de avatar compartilhado com fallback de iniciais e `alt` com o nome.
- Nada é publicado; nenhuma outra conta é alterada.
