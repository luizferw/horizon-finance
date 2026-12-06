# Procedência

O Horizon Finance começou como um fork do [Kosh](https://github.com/kzekiue/kosh)
(base inicial `665b893f11ee65cf0de013a44ffdac8d71d53d23`) e mantém a licença dele,
**AGPL-3.0-only** (ver `LICENSE`).

Desde 06/12/2026 o upstream **não é mais acompanhado**: nada do Kosh é absorvido e o
código não precisa mais ficar aditivo. Na mesma data saíram as funções herdadas que
esta instância não usa (import CSV/OFX, lançamento manual, tags, o chat Ask com Gemini,
o score de confiança, onboarding/landing, UPI/UTR e o ano fiscal indiano; migration
`0020_remove_unused_kosh_features`), e pacotes, variáveis de ambiente e identificadores
passaram a usar o nome Horizon.

O que ainda carrega o nome antigo, de propósito:

- o banco PostgreSQL de produção (database e usuário `kosh`, volume `postgres-data`),
  porque renomeá-lo exigiria migrar a instância;
- o histórico das migrations SQL, que nunca é editado;
- tokens MCP emitidos antes da troca (prefixo `kosh_mcp_`), que continuam válidos;
- backups `kosh-*.dump` anteriores à troca, que a retenção trata junto com os `horizon-*.dump`.
