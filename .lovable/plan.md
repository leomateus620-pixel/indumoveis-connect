# Favicon oficial do Indumóveis

Hoje a aba do navegador usa o ícone padrão (`public/favicon.ico`). O projeto já tem o símbolo da marca (`mark-light.png`), que será a base.

## O que muda
- O símbolo Indumóveis aparece na aba do navegador, nos favoritos e no atalho da tela inicial do celular.
- Ícone nítido em telas comuns e de alta resolução, com fundo vinho da marca para manter contraste em abas claras e escuras.

## Etapas
1. Baixar o símbolo da marca e conferir legibilidade em 16, 32 e 180 px.
2. Gerar um quadrado centralizado com margem, sem distorcer: `favicon.png` (64 px), `favicon-32.png`, `apple-touch-icon.png` (180 px) e um novo `favicon.ico` com 16/32/48 px, todos em `public/`.
3. Atualizar os links do `head()` em `src/routes/__root.tsx` (ícone PNG, ICO de compatibilidade e apple-touch-icon), substituindo o ícone padrão.
4. Verificar no navegador que `/favicon.ico` e os PNGs servem o novo ícone e que a página referencia os novos arquivos.

## Detalhes técnicos
- Conversão com ImageMagick (`-resize`, `-gravity center -extent`), nunca cópia direta.
- Não usar ponteiro de asset para o favicon; arquivos ficam em `public/`.
- Nenhuma alteração de dados, rotas ou estilos; nada será publicado.
