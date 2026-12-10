# Contratos: múltiplos anexos, notas fiscais e resumo do documento

1. Banco (migração aditiva): coluna `kind` em `guided_sale_attachments` (default `contrato`); funções
   `begin_guided_sale_document` / `attach_guided_sale_document` por tipo com limite de 10 por venda e tipo
   (advisory lock); `attach_guided_sale_contract` delega; filtros `kind='contrato'` em estado do documento,
   conclusão/atestação, guarda de assinatura e `get_guided_sale_core` (que passa a expor `invoices`);
   `get_sale_attachment_counts`; tabela `document_summaries` (leitura por `can_read_document`, escrita só servidor).
2. Cliente: validação de arquivos por tipo (assinaturas PDF/JPG/PNG, XML NF-e), envio em lote com progresso e
   falha parcial; componente `SaleDocumentsBlock` (Contrato / Notas fiscais, x/10) no card e no detalhe; abre DocumentPanel.
3. Resumo: server function autenticada; XML NF-e por parser próprio sem entidades; PDF/imagem via AI Gateway com
   saída estruturada validada por zod; validações por código (CNPJ, valores, datas) e conferência cruzada só como aviso.
4. Testes e verificação SQL; nada publicado.
