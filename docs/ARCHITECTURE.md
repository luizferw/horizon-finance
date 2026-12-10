# Arquitetura — Horizon Finance

```text
Next.js (web)          MCP / Horizon
      │                     │
      └────── adapters ─────┘
                │
        apps/web/modules/finance
        queries.ts · simulation.ts · mutations.ts
                │
┌───────────────┴────────────────┐
│ packages/open-finance          │  normalização Pluggy (puro) + cliente REST
│ packages/planning              │  safe-to-spend, simulação, comparador
│ packages/forecast              │  projeção diária, recorrências, faturas, parcelas
│ packages/domain                │  ledger, dedupe, regras, categorias
│ packages/db                    │  PostgreSQL / Drizzle / audit
└────────────────────────────────┘
```

## Regras de fronteira

- `forecast` recebe snapshots e eventos normalizados, em *integer minor units*, e devolve somente dados determinísticos. Não conhece React, Next.js, PostgreSQL nem MCP.
- `planning` usa o Forecast; não recalcula saldo fora dele.
- `open-finance` traduz payloads de provedor em fatos normalizados e não conhece o banco. Um provedor novo entra por aqui e não toca no Forecast (PRD §51).
- Web, MCP e Telegram são adaptadores: não acessam tabelas para fazer cálculo.
- Uma `Transaction` é fato. Um evento previsto é separado e resolvido quando o fato correspondente existir.
- Compra no cartão é despesa econômica; settlement de fatura é impacto de caixa e não cria uma segunda despesa categorizada.
- Uma transferência própria tem duas pernas e efeito líquido zero no consolidado.

## API pública dos pacotes puros

### `@horizon/forecast`

| Função | Garantia |
| --- | --- |
| `buildForecast()` | Trajetória diária; precedência por confidence; projeção resolvida excluída; saldo mínimo sobre os fechamentos diários; validação de datas e minor units. |
| `projectRecurrences()` | Expande regras com cadência diária a anual, re-ancorando fim de mês (31 → 28 → 31, sem drift). |
| `projectStatements()` | Um evento de caixa por ciclo de fatura, no vencimento. Total reconciliado tem precedência sobre a soma das parcelas. |
| `expandInstallmentTail()` | Só `N+1 … M`; a última parcela absorve o resto da divisão. |
| `nominalCycleFor()` / `nominalCycleDueDates()` | Em qual fatura uma compra cai, a partir dos dias de fechamento e vencimento. |
| `resolveProjectedEvents()` | Liga um fato à sua projeção, tirando-a do conjunto ativo. |

### `@horizon/open-finance`

| Função | Garantia |
| --- | --- |
| `amountToMinor()` | Float em unidade maior → inteiro em unidade menor, sem multiplicação em ponto flutuante. |
| `brazilianCalendarDay()` | Meia-noite UTC é lida como data; horário real é deslocado para GMT-3. |
| `normalizeTransaction()` | Resolve o sinal por tipo de conta e pula a perna de pagamento da fatura (R4). |
| `statusFor()` | `PENDING` fica fora do saldo no banco e vira fato no cartão. |
| `matchAccountCandidate()` | Nunca escolhe entre duas contas igualmente plausíveis (§14). |
| `createPluggyClient()` | Único ponto com IO. Só leitura: não existe método que escreva na Pluggy. |

### `@horizon/planning`

| Função | Garantia |
| --- | --- |
| `calculateSafeToSpend()` | Máximo gasto imediato que preserva a reserva HARD em todo o horizonte. Seguro e maximal, provado por invariantes. |
| `comparePaymentOptions()` | Restrições rígidas antes de custo; `status` explícito; `reasons[]` por opção. |
| `simulatePurchase()` | Impacto imediato, mensal, no vale da curva e nas metas, medido no mesmo snapshot. |
| `monthlySettlementEvents()` | Constrói os settlements de uma opção; a soma bate exatamente com o custo total. |

## Camada de adapters (`apps/web/modules/finance`)

- `queries.ts` — leitura. Monta as entradas normalizadas do engine a partir de snapshots de saldo, `projectedEvents`, bills, recorrências e ciclos de cartão; reporta freshness e o breakdown de confiança.
- `simulation.ts` — traduz opções de pagamento (persistidas ou ad hoc) em eventos de caixa, resolvendo as datas pelos ciclos reais do cartão quando existirem.
- `mutations.ts` / `validators.ts` — escrita, com ownership por `userId` e zod espelhando os CHECK constraints do schema.

## Superfície entregue

### Navegação

Quatro abas, uma pergunta cada; toda outra tela pertence a uma delas (`components/app-shell/nav.ts`). Cada bloco tem uma tela dona: as outras mostram no máximo um número com link para ela, nunca a lista de novo.

| Aba | Pergunta | Telas (chips sob o título) |
| --- | --- | --- |
| Today (`/overview`) | Quanto posso gastar e o que ainda vence? | safe-to-spend, o que ainda vence no mês, gasto do mês, orçamentos a vigiar |
| Activity (`/transactions`) | O que aconteceu? | lançamentos; Patterns (`/reports`) pelo botão do cabeçalho |
| Commitments (`/plan/commitments`) | O que já está comprometido? | By month · Bills (`/plan/bills`) · Installments (`/plan/installments`) · Budgets (`/plan/budgets`) |
| Future (`/plan/forecast`) | Para onde estou indo? | Forecast · Goals & reserves (`/plan/goals`) · Purchases (`/plan/purchases`); "Can I afford?" no cabeçalho |

Fora das abas: Accounts (`/accounts`, com Cards em `/plan/cards` e `/plan/cards/[id]`), Automations e Settings. `/plan` redireciona para Commitments e `/plan/reserves` para Goals & reserves.

Commitments › By month empilha os próximos 6 meses, cada um com seu card de totais (sticky dentro do próprio mês no desktop). O switch "Include budgets" é um estado só da página: o servidor manda os totais com e sem as estimativas de orçamento (`getCommitmentsByMonth`, em `modules/commitments/queries.ts`, a mesma leitura da tool `get_commitments_by_month`).

A UI nunca faz aritmética monetária: ela só formata números que o engine já decidiu. O motor fala em unidades menores canônicas — correto para MCP e para trilha de auditoria, errado para tela — e a página de comparação traduz isso em frases.

### Tools MCP (read-only, scope `finance:read`)

`get_position` · `get_projection` · `get_projected_commitments` · `get_commitments_by_month` · `get_credit_cards` · `get_card_statement` · `get_confidence_breakdown` · `get_purchase_plans` · `get_purchase_plan` · `simulate_purchase` · `compare_payment_options`

### Tools MCP de escrita de planos (scope `plans:write`)

`create_purchase_plan` · `update_purchase_plan` · `delete_purchase_plan` · `create_purchase_item` · `update_purchase_item` · `set_purchase_item_active` · `delete_purchase_item`

Gerenciam as listas de planejamento (PRD §19, §43). Valores entram em unidades maiores, na moeda do plano (default: a moeda do usuário); ids vêm de `get_purchase_plans`/`get_purchase_plan`; a conta de um item é informada pelo nome e precisa casar com uma conta do usuário (sem fallback). Cada tool chama o `xCore` de `modules/finance/mutations.ts`, o mesmo da UI, que faz a checagem de ownership (404) e grava o audit log. Em `/api/mcp` uma write tool roda `prepare` e `execute` em sequência, sem cartão de confirmação: as duas exclusões (`risk: sensitive`) dependem da aprovação do próprio cliente MCP.

`get_projected_commitments` é distinta da `get_upcoming_commitments` que já existia, que lista apenas bills cadastradas.

## Qualidade

Pipeline: `lint` · `typecheck` · testes unitários · testes de integração (Postgres) · `build`.

Os pacotes puros carregam testes de propriedade com PRNG semeado: cada falha reporta a seed que a produziu, então o contraexemplo é reproduzível em vez de perseguido. Eles cobrem a identidade diária do saldo, o encadeamento abertura/fechamento, reprodutibilidade, neutralidade de transferência própria, e as duas metades da definição de safe-to-spend (seguro e maximal).

## Fora do escopo

O produto é um *decision-support system*. Ele não movimenta dinheiro: não executa PIX, não paga boleto, não transfere, não acessa banco por automação de browser. Ver PRD §45.
