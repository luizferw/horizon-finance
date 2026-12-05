# Upstream

## Origem

- **Upstream:** [`kzekiue/kosh`](https://github.com/kzekiue/kosh)
- **Fork:** [`luizferw/hermes-finance`](https://github.com/luizferw/hermes-finance)
- **Base inicial:** `665b893f11ee65cf0de013a44ffdac8d71d53d23` (`feat: redesign landing and auth pages (#10)`)
- **Licença preservada:** AGPL-3.0-only

## Remotes

```text
origin   git@github.com:luizferw/hermes-finance.git
upstream git@github.com:kzekiue/kosh.git
```

## Política

A infraestrutura existente do Kosh — autenticação, Next.js, PostgreSQL, Drizzle, jobs, backup, migrations e MCP opt-in — deve ser preservada. O domínio Horizon Finance entra de forma aditiva em `packages/forecast`, `packages/planning` e futuras tabelas específicas em `packages/db`.

Antes de absorver upstream:

1. `git fetch upstream`
2. revisar migrations, schema, MCP e domínio afetados;
3. aplicar em branch própria;
4. rodar lint, typecheck, testes, build e rehearsal de migration.

## Divergências locais

| Área | Decisão |
| --- | --- |
| IA externa | `KOSH_AI_ENABLED=false` por padrão; cálculos são código determinístico. |
| Forecast | Novo pacote puro, sem Next.js, PostgreSQL ou MCP. |
| Planning | Novo pacote que depende apenas do Forecast. |
| Cartões BR | Modelado em tabelas explícitas (`credit_cards`, `credit_card_billing_cycles`, `credit_card_purchases`, `installment_plans`, `installments`); cartão não é somente uma conta genérica. |
| Domínio aditivo | Migration `0008` acrescenta as tabelas de finance/planning. Fora a exceção da linha abaixo, nenhuma tabela do Kosh foi alterada, o que mantém o merge de upstream previsível. |
| Autenticação (exceção aprovada) | Migration `0019_two_factor` acrescenta a coluna `two_factor_enabled` em `users`, tabela do Kosh, e cria a tabela `two_factor`, ambas exigidas pelo plugin `twoFactor` do Better Auth (2FA por app autenticador). É a única alteração deliberada numa tabela do Kosh, aprovada pelo dono. Num merge de upstream que mexa em `users` ou em `lib/auth.ts`, conferir esta coluna e o plugin. |
| Cadastro fechado | `emailAndPassword.disableSignUp`: o Horizon tem um único usuário. `KOSH_ALLOW_SIGN_UP=true` reabre o endpoint só em desenvolvimento e testes (produção recusa); o primeiro usuário de uma instância nova vem de `pnpm user:create`. A página `/register` do Kosh virou redirect para `/login`. |
| Imports | `packages/domain/src/imports/ofx.ts` é aditivo e reutiliza o `dedupe.ts` do Kosh. |
| MCP | Tools financeiras entram em `readTools` do registry existente, sob o scope `finance:read` já presente. |
| Compose | O serviço `db` passa a publicar a porta em `127.0.0.1` para permitir migrations e testes a partir do host. |
