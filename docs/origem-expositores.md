# Origem dos expositores

Mapa analítico interno em `/empresas/origem`, aberto pelo botão **Origem dos expositores** em
Empresas / Expositores. Mostra de quais municípios vêm os compradores de cada edição.

## 1. Recorte comercial

- Fonte: `commercial_sale_records_v` (venda contratada, sem demo, sem contrato cancelado, com
  importação histórica ou assinatura confirmada), mais `companies`, `company_participations` e a
  trilha `company_origin_links`. A view nunca é exposta ao navegador.
- Padrão **Vendas registradas**. Cada venda aparece como *em elaboração* (importação histórica) ou
  *assinada* (contrato `assinado` com `signed_at`). O filtro **Somente assinadas** nunca promove
  "contratada" a "assinada".
- Edição sem vendas comparáveis (ex.: 2025) mostra **Ausência de evidência comercial**; os
  indicadores ficam em "—", nunca em zero, e nenhum dado de outra edição é usado.
- Vendas restritas (venda guiada privada) só entram na visão do administrador; os demais veem a
  contagem de vendas restritas, sem detalhes.

## 2. Deduplicação

- Uma venda por `deal_id`. O número do contrato nunca funde nem separa vendas.
- Compradores contados pelo **CNPJ completo (14 dígitos)** do estabelecimento, por edição e por
  município. **Vendas cobertas** e **CNPJs únicos** são contados separadamente; vários lotes ou
  pavilhões da mesma venda não criam CNPJs.
- Venda coletiva (hoje, Grupo Viabiliza): o CNPJ do grupo nunca é derivado de um ocupante. Os
  ocupantes aparecem em seção própria — "Ocupante na origem — não titular da venda coletiva" —
  e não entram nos indicadores. `record_exhibitor_origin` recusa vínculo para venda coletiva.

## 3. Resolução da origem

Para cada venda (`classifySale` em `src/features/exhibitor-origin/model.ts`):

1. Documento do titular: retrato da participação (`registration_snapshot.tax_id`); se ausente, o
   cadastro (`companies.tax_id`). Se os dois existem e diferem → **Divergência**.
2. Zeros à esquerda preservados; dígitos verificadores conferidos no banco e de novo no servidor.
   CPF nunca sai do banco e nunca é desenhado.
3. Município: código IBGE do vínculo confirmado; senão, município/UF do cadastro conferido na
   tabela `ibge_municipalities`. O ponto é a **sede municipal**, nunca o endereço da empresa.
4. Estabelecimento diferente do vínculo confirmado (filial × matriz) ou cidade do cadastro diferente
   da cidade da Receita → **Divergência**. Filial nunca é trocada pela matriz.

| Estado | Quando |
| --- | --- |
| Localizado | CNPJ válido e município resolvido no IBGE |
| Sem documento | Titular sem CNPJ (inclui pessoa física e venda coletiva sem documento próprio) |
| Documento inválido | Documento não passa nos dígitos verificadores |
| Candidato a conferir | Há CNPJ candidato registrado, sem confirmação documental ou da equipe |
| Sem correspondência | Município/UF ausente ou não encontrado na referência do IBGE |
| Divergência | Documentos ou cidades em conflito |

Só **Localizado** vira ponto e entra nos indicadores. O restante compõe a fila **Sem origem
confirmada**, com motivo por registro. **Cobertura** = localizadas ÷ vendas elegíveis, sempre com o
denominador escrito.

Não há busca por nome, enriquecimento externo nem cópia de documento de outra edição.
`historical_sale_rows.payload` nunca é lido por esta tela.

## 4. Vínculos e trilha

- `company_origin_links`: uma linha ativa por venda, com `status` (`confirmado`/`candidato`), CNPJ,
  razão social da Receita, cidade/UF, código IBGE, conflito com outro cadastro, observação,
  `source_version` e `version`. Um novo registro marca o anterior como substituído
  (`superseded_at`); tudo passa pelo `audit_log`.
- Escrita só por `record_exhibitor_origin` (servidor): confere titularidade da venda, dígitos,
  município × IBGE e duplicidade de CNPJ. `confirmado` também grava `tax_id`, `tax_id_type`,
  `city` e `state` da empresa; `candidato` não toca no cadastro. Valores, ocupações, vendas e
  contratos nunca são alterados.

## 5. Privacidade e permissões

- Acesso: leitura de **Empresas** e de **Comercial**, conferida no banco por
  `get_exhibitor_origin_sales` (negado por padrão; ler só o mapa do parque não basta).
- O navegador chama apenas funções de servidor: uma devolve pontos e indicadores (sem CNPJ); a lista
  de empresas só é pedida após escolher um município ou abrir a fila.
- Nunca são devolvidos CPF, contatos, endereços, PDFs ou valores. CNPJ candidato só aparece para
  quem pode editar Empresas. CNPJ não entra em URL (a URL leva só o código IBGE), log ou telemetria.
- Na lista, a ordem é nome fantasia → CNPJ → razão social.

## 6. Camadas do mapa

- **Municípios**: um marcador por código IBGE, área proporcional às vendas, Santa Rosa com anel
  âmbar. Marcadores que colidem são agrupados na posição real do maior município ("+N") e se abrem
  ao aproximar; a lista sempre dá acesso individual.
- **Conexões**: traços ilustrativos em linha reta até a sede de Santa Rosa, com **distância
  geodésica** declarada. Nunca Santa Rosa → Santa Rosa. Não representam estrada.
- **Rotas rodoviárias**: trajeto estimado da sede municipal ao Portão 3 do parque (nó
  OpenStreetMap 2470629442), calculado pelo OSRM público. Só coordenadas públicas são enviadas. O
  resultado (distância, duração, geometria simplificada, provedor, versão e validade de 90 dias)
  fica em `origin_route_cache`. Falha do provedor aparece como "indisponível"; município sem
  trajeto, como "sem rota calculada". Uma linha reta nunca vira distância rodoviária.
- Base: micropontos e contornos das UFs gerados da malha pública do IBGE; referência do entorno do
  parque de `src/features/commercial-map/urbanReference.ts`. Atribuição:
  [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) e IBGE. Nenhum tile ou
  mapa de terceiros é baixado ou rasterizado.

## 7. Reconciliação da edição 2027 (18/12/2026)

68 vendas registradas, todas em elaboração.

- **31** já tinham CNPJ e município no cadastro.
- **14** vinculadas com evidência forte (contratos 27, 31, 34, 35, 37, 42, 51, 55, 61, 62, 66, 67,
  69 e 70/2027): cadastro atualizado e trilha `confirmado`. Nenhum conflito de CNPJ.
- **45 de 68 localizadas (66,2%)**, 45 CNPJs únicos, 8 municípios do RS: Santa Rosa 32, Santo
  Cristo 5, Giruá 2, Três de Maio 2, Cândido Godói 1, Panambi 1, Santo Ângelo 1, São Borja 1.
- **20** com CNPJ candidato (9 já existentes em outro cadastro): só na fila, fora do mapa.
- **3** sem vínculo: Grupo Viabiliza (venda coletiva) e contratos 33/2027 e 73/2027 (sem candidato
  verificável).

Para confirmar um candidato: resolver o conflito de cadastro, se houver, e registrar o vínculo como
`confirmado` por `record_exhibitor_origin`.

## 8. Arquivos

- Regras: `src/features/exhibitor-origin/model.ts`, `routes.ts` (testes ao lado).
- Servidor: `src/lib/exhibitor-origin.functions.ts`, `exhibitor-origin.server.ts`.
- Tela: `OriginPage.tsx`, `OriginMap.tsx`, `ParkArrival.tsx`, `origin.css`, `basemap.ts` (gerado).
- Banco: migrações `0017_ibge_municipalities` e `0018_exhibitor_origin`.
