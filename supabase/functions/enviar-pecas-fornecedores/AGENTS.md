# enviar-pecas-fornecedores

- Order requests (`ordemId` + `partIndexes`) read parts from the saved order, never from the caller, are gated by `supportsOrderRequest`, record a `cotacoes` row with its items and suppliers before emailing and stamp `enviado_em` only after SMTP accepts, so Purchasing tracks every request and parts already requested are not asked twice.
