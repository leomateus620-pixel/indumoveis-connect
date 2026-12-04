# Contratos e expositores

Capturas do build de produção executado localmente nas rotas autenticadas. O navegador usou dados de demonstração para as negociações e interceptou as chamadas ao banco e ao armazenamento privado.

| Menu | Listagem | Ficha |
| --- | --- | --- |
| Contratos | [Busca, filtros e anexo](contratos.webp) | [Empresa, valor e espaços por pavilhão](contrato.webp) |
| Empresas e Expositores | [Marcas e filtros por área](empresas.webp) | [Identidade, edição e ocupações](empresa.webp) |

Em 390 × 844, as áreas formam uma faixa com rolagem horizontal. Em 1440 × 900, os filtros aparecem junto à busca. Os controles usam texto, ícone, foco de teclado e indicação de seleção. [Comparação no celular](celular.webp)

## Contratos

O ensaio escolhe as quatro situações, pesquisa por razão social sem acentos e por número, abre o clipe e testa o envio. Um arquivo com extensão PDF e conteúdo inválido exibe erro. Um PDF válido passa pela reserva do arquivo, pelo armazenamento e pelo vínculo com a negociação. A lista exibe “Em conferência” após a atualização da consulta. O perfil de leitura visualiza o contrato com as ações permitidas. Na ficha, o teste abre os 24 espaços de uma negociação coletiva.

## Empresas e Expositores

O ensaio filtra pelo Pavilhão 13, volta a todas as áreas, expande o cartão e abre a ficha. A marca é conferida pelo nome fantasia e pela razão social. O teste também troca a edição para 2025. As imagens de 2027 ficam hospedadas no aplicativo e cada uma traz a origem registrada no catálogo. [Catálogo de marcas](../../../src/components/app/companies/CompanyLogo.tsx)

## Reproduzir

Com as dependências instaladas, o Chromium do laboratório de navegador disponível e o arquivo local de configuração da aplicação, execute o build e o adaptador.

```sh
npm run build
node scripts/serve-commercial-map-build.mjs 4301
```

Em outro terminal, execute a validação. As capturas ficam em `artifacts.local/contratos-expositores`.

```sh
MAP_BASE_URL=http://127.0.0.1:4301 node scripts/contratos-expositores-validation.mjs
```
