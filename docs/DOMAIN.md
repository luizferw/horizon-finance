# Domínio financeiro

## Precedência de verdade

`ACTUAL > CONFIRMED > HIGH > MEDIUM > LOW`

O Forecast seleciona somente o evento de maior confiança para uma mesma `logicalKey`. Um evento com `resolvedByTransactionId` fica fora da projeção ativa. Isso impede `estimativa + conta confirmada` e `parcela real + parcela projetada` no mesmo fluxo.

## Convenções do core

| Conceito | Representação |
| --- | --- |
| Dinheiro | `number` inteiro em unidades menores (`amountMinor`); nunca float. |
| Evento de caixa | Sinalizado: entrada positiva, saída negativa. |
| Compromisso lógico | `logicalKey` estável, por exemplo `energy:2026-09`. |
| Confiança | `ACTUAL`, `CONFIRMED`, `HIGH`, `MEDIUM`, `LOW`. |
| Reserva protegida | `hardReserveMinor`, aplicada a cada dia do horizonte. |

### Chaves lógicas em uso

| Origem | `logicalKey` |
| --- | --- |
| Recorrência | `recurring:rule:<ruleId>:<data da ocorrência>` |
| Bill | `recurring:bill:<billId>:<data>` |
| Fatura de cartão | `statement:<cardId>:<statementMonth>` |
| Simulação de compra | `simulation:<optionId>:<n>` |
| Gasto variável estimado (à vista) | `budget:<budgetId>:<mês>:cash:<data>` |
| Gasto variável estimado (cartão) | `budget:<budgetId>:<mês>:card:<cardId>:<statementMonth>` |

## Recorrência × fato (conciliação)

Uma regra recorrente (salário, aluguel) é projeção; a linha do banco é o fato (R2). Cada ocorrência é liquidada por no máximo uma transação do ledger, e cada transação liquida no máximo uma ocorrência (R3). O motor é `reconcileRecurring` em `packages/forecast/src/reconciliation.ts`.

- A série é reconstruída a partir do `nextRunDate` no dia-âncora, nunca antes da criação da regra, nos últimos 45 dias. Não depende de quando o job rodou: salário que cai dois dias antes já é fato; o que atrasa continua devido.
- Janela de data: 5 dias para cada lado (2 em regras semanais). Tolerância de valor no match automático: ±20%, mesmo sinal.
- Evidência, da mais forte para a mais fraca: liquidação já gravada (estável — uma segunda linha que chegue depois vira `duplicateSuspectIds`, não troca o dono); linha que nomeia a regra (`recurringTransactionId`, ex.: rascunho aprovado); match automático na conta da regra, só quando a linha é a única candidata da ocorrência e vice-versa. Fora disso, `NEEDS_REVIEW` — o motor nunca escolhe (§14).
- Status: `SETTLED`, `NEEDS_REVIEW`, `EXPECTED`, `LATE` (passou da data, dentro da janela: projetado hoje com `MEDIUM`), `MISSED` (passou da janela sem fato: reportado, não projetado).
- No forecast, `SETTLED` e `NEEDS_REVIEW` não são projetados — o dinheiro já está no saldo de abertura. As ocorrências seguintes projetam normalmente. O mesmo vale para o comprometido dos budgets.
- Idempotência: `recurring_occurrence_settlements` tem unique `(regra, data da ocorrência)` e unique `(transação)`. A conciliação roda após cada sync Open Finance, commit de import CSV e execução do job. O rascunho pendente do job para uma ocorrência já liquidada é rejeitado e apontado para o fato (pode ser restaurado no detalhe da transação); o job não rascunha ocorrência já liquidada. O dedupe de import ignora rascunhos pendentes, para o crédito real nunca ficar retido como "duplicata" do palpite.
- `get_statement_check` compara o saldo do ledger com o último saldo informado pela instituição e aponta ocorrências reivindicadas por mais de uma linha. Explica, não corrige. Em conta criada pelo Open Finance o saldo inicial é re-resolvido a cada sync, então a diferença aparece só em `suspectedDuplicates`.

## Saldo mínimo

O vale da curva é medido sobre os **fechamentos diários**, não sobre o saldo de abertura.

O saldo de abertura é a posição *antes* de qualquer movimento do dia, e não é um nível que a projeção precise proteger — é justamente dele que sai o dinheiro gasto hoje. Incluí-lo subestimaria o safe-to-spend sempre que o saldo subisse no primeiro dia, e discordaria do gráfico, que plota fechamentos.

## Safe-to-spend

Para uma previsão com menor saldo $M$ e reserva HARD $R$:

$$safeToSpend = max(0, M - R)$$

Duas propriedades são verificadas por testes de invariante sobre 200 cenários gerados:

1. **Seguro** — gastar exatamente `safeToSpend` hoje nunca leva a projeção abaixo de $R$.
2. **Máximo** — gastar `safeToSpend + 1` sempre viola $R$.

Vale também: nunca é negativo, nunca excede o vale, e nunca cresce quando a reserva cresce.

## Budgets na projeção

Budget é intenção, não previsão (PRD §8): ele nunca entra na projeção como ele mesmo. O que entra é o que ainda resta dele no mês, calculado por `projectBudgetConsumption` e emitido como fonte própria (`sourceType = budget_estimate`), com confiança LOW — é uma estimativa manual (R1).

Por budget e por mês:

$$restante = max(0, planejado - gasto - comprometido)$$

- **gasto**: despesas já lançadas nas categorias, em qualquer conta, medidas como o progresso de budget do Kosh mede;
- **comprometido**: o que a projeção já carrega nessas categorias e ainda vai acontecer no mês — bills, recorrências, eventos persistidos com categoria e as parcelas projetadas de compras já feitas. Descontar isso impede que uma conta ou parcela numa categoria orçada conte como ela mesma e de novo como budget (R3). `committedBySource` decompõe o valor por origem (bill, recorrência, evento persistido, compra no cartão), com nome, ocorrências e valor; as linhas somam exatamente o comprometido.

**O teto é o budget.** O histórico de gasto não aumenta a reserva, mesmo quando é maior que o planejado (decisão de 19/10/2026). Ele só decide a divisão entre cartão e à vista, isto é, quando o dinheiro sai.

Parcelas contam no mês da fatura em que são lançadas, não no mês da compra. É assim que o ledger as registra quando a Pluggy entrega uma transação por parcela (OPEN-FINANCE.md). Uma compra lançada à mão é uma transação de valor cheio, já está em **gasto**, e suas parcelas não viram comprometido.

`none` é a projeção só com compromissos; `forecastForScenario` mostra o custo da reserva sem reler o banco.

O dinheiro sai conforme a divisão de pagamento das categorias nos últimos 3 meses: a parte à vista é espalhada pelos dias restantes do mês; a parte de cada cartão sai no vencimento da fatura aberta no dia do gasto, como **evento separado**. Juntá-la ao total da fatura rotularia um palpite com a confiança da fatura (R7).

Todo centavo do restante vira evento, e `allocations` mostra a parte de cada rota (soma exata do restante) e as datas em que sai. A parte do cartão gasta no fim do mês pode cair numa fatura que vence depois do horizonte — com fechamento no dia 30, o gasto do dia 31 vence no dia 7 de dois meses à frente. Esse evento existe, mas a projeção daquele horizonte não o carrega; ele é reportado como `beyondHorizonMinor` (por rota e por budget) em vez de sumir. Dentro do horizonte, os eventos somam `restante − beyondHorizonMinor`.

Fora da v1: itens de purchase plan não têm categoria e não consomem budget (planejar o mesmo gasto nos dois conta duas vezes); gasto em categoria sem budget continua fora da projeção; uma categoria em dois budgets bloqueia os dois (`CATEGORY_IN_MULTIPLE_BUDGETS`) em vez de contar duas vezes.

## Cartão de crédito

Uma compra no cartão tem duas dimensões separadas:

- **despesa econômica** — datada em `purchase_date`, é o que aparece na análise por categoria;
- **impacto de caixa** — um único evento por ciclo, no `dueAt` da fatura.

`projectStatements` emite **um evento por ciclo**, nunca um por parcela. Somar as duas coisas contaria o mesmo dinheiro duas vezes (R3/R4). As parcelas alimentam o total do ciclo e a utilização do limite; elas não são eventos de caixa.

`nominalCycleFor` decide em qual fatura uma compra cai: comprar no dia 24 e no dia 26, com fechamento no 25, difere em um mês inteiro de float — e errar isso desloca todas as parcelas seguintes. Ciclos reais (`CreditCardBillingCycle`) sobrescrevem a configuração nominal sempre que existirem: um ciclo gravado é dono do seu mês qualquer que seja o vencimento, e o ledger nunca deriva uma segunda fatura para esse mês (nem quando o ciclo gravado já venceu ou o dia de vencimento do cartão mudou).

**Dias de fechamento e vencimento.** Num cartão ligado ao Open Finance, as faturas publicadas pela instituição vencem a configuração. A cada sync, o dia configurado é comparado com as três faturas mais recentes: se estiver a até 3 dias de alguma delas (deriva de fim de semana ou feriado), fica; senão, passa a ser o dia observado mais frequente (o mais recente no empate), os ciclos do provedor são rechaveados e as parcelas projetadas vão para o novo dia de vencimento. Sem faturas, vale a configuração. Todo o resto (fatura de uma compra, vencimento das parcelas, data de liquidação no safe-to-spend) usa os dias resultantes.

**Composição da fatura projetada.** O valor que o forecast liquida num ciclo é o total confirmado, quando existe (CONFIRMED), ou a soma das partes (HIGH): (a) no ciclo derivado, a dívida do ledger alocada a ele por `allocateCardDebt`; (b) as parcelas projetadas que vencem nele, e, num ciclo gravado, as parcelas atribuídas a ele; (c) cada ocorrência de bill cobrada no cartão. Uma parcela `billed` já é transação do ledger e está em (a); uma parcela atribuída a um ciclo gravado conta só nesse ciclo — somá-la de novo pelo vencimento duplicava toda compra lançada à mão. A `logicalKey` é sempre `statement:<cardId>:<YYYY-MM>`, também para ciclos gravados, cujo mês é guardado como data.

**Dívida não alocada.** O que o cartão deve hoje e não coube em nenhuma fatura derivada à frente — inclusive o que excede todas as cobranças do ledger — é `cardDebtUnplaced`, nunca descartado em silêncio. Ele se decompõe em `futureInstallmentsMinor` (parcelas projetadas do cartão a partir de hoje, que o forecast fatura uma a uma) e `unexplainedMinor` = max(0, não alocado − parcelas futuras): dívida que nada no forecast explica (atraso, juros, compra não vista).

**Fatura sem valor.** Um ciclo do provedor fechado com total ≤ 0 é `paid`, nunca `overdue`.

### Parcelas

Uma compra é **um** plano de parcelamento. A Pluggy entrega uma transação por parcela e nenhum id de compra; a parcela é reconhecida pelo cartão, pelo prazo, pelo valor da parcela (até R$ 1 de arredondamento) e pelo mês em que a parcela 1 vence (tolerância de um mês). Ela liquida a parcela projetada com o seu número ou, se for anterior a tudo que o plano já viu, estende o plano para trás — as duas ordens de chegada terminam num plano só. Uma transação que já liquidou uma parcela nunca abre outro plano ao ser relida pela janela do sync.

Planos duplicados deixados por syncs antigos são fundidos a cada sync (`repairInstallmentPlans`): mesmo cartão, prazo e valor, nenhum número de parcela com duas cobranças diferentes, e uma cobrança em comum ou o mesmo mês da parcela 1. Fica o plano visto primeiro; as cobranças dos outros passam a ele como parcelas `billed`; os outros planos, com as caudas projetadas duplicadas, são apagados. Transações do ledger nunca são tocadas. Uma transação marcada como parcela n/N que não liquidou parcela nenhuma é ligada pela mesma regra.

Status de uma parcela:

| Status | Significado |
| --- | --- |
| `projected` | Ainda sem cobrança. Entra na fatura que vence no seu `expectedAt`. |
| `billed` | A cobrança existe como transação do ledger. |
| `paid` | Reservado à conciliação explícita de uma fatura paga; o sync não o grava. |
| `cancelled` | Fora de qualquer total. |

O status diz se a cobrança existe, não se ainda é devida. Uma parcela **resta** enquanto o vencimento da sua fatura for hoje ou depois; passado esse dia, a fatura já a cobrou. Uma parcela `projected` cujo vencimento passou sem cobrança nenhuma é **caducada**: não resta, não se sabe se foi paga, e é contada à parte (`lapsedCount`). Ela não volta ao forecast — não há fatura futura onde cair.

### Uso do limite no tempo

Em toda checagem de limite (simular uma compra, comparar opções, recomendar e simular um plano), o que vale é o **pico de uso** no horizonte (`peakCardUsage`), não a soma de tudo o que se cobra. No fim de cada dia, o uso é:

- o que o cartão deve hoje, menos as faturas pagas até ali (`debtPaymentsFromForecast`), nunca abaixo de zero, porque um pagamento não libera mais do que a dívida que quita;
- mais toda cobrança feita e ainda não paga.

Uma compra parcelada bloqueia o valor inteiro no dia da compra e libera cada parcela no vencimento da fatura que a cobra, como o emissor faz. A parte dos budgets que vai para o cartão entra como cobrança diária e é liberada no vencimento da fatura correspondente. O resultado (`cardUsage`, ou `cards` no plano) mostra o uso de hoje, o pico sem e com a compra, a data de cada um e quanto passa do limite. O recomendador escolhe item a item, contando o que os itens já escolhidos ocupam do limite.

`expandInstallmentTail` reproduz a regra do Entropy: uma parcela que já existe como fato (`N`) nunca é reprojetada — apenas `N+1 … M`. A última parcela absorve o resto da divisão, de modo que a cauda soma exatamente o valor em aberto.

## Comparator e recomendação

Restrições rígidas, aplicadas nesta ordem (PRD §22):

1. piso de saldo (`NEGATIVE_BALANCE`);
2. reserva HARD (`HARD_RESERVE_VIOLATED`), só quando existe reserva HARD maior que zero — reserva zero é o próprio piso e não é reportada duas vezes;
3. limite do cartão (`CREDIT_LIMIT_EXCEEDED`);
4. prazo da última parcela (`DEADLINE_EXCEEDED`).

**Baseline já abaixo do piso.** Quando a projeção sem a compra já fura o piso (ou uma reserva HARD > 0), rejeitar tudo não responde nada: uma compra cujas parcelas caem todas depois do vale seria recusada por um buraco que já existia. Então a régua vira **não baixar o vale**: passa se o saldo mínimo depois for ≥ ao de antes; se baixar, é rejeitada com o código do nível que fica abaixo. A regra é a mesma em `simulatePurchase`, `comparePaymentOptions`, `simulatePurchasePlan` e `recommendPurchasePlan` (`balanceVerdict`), e todos reportam `baselineBreach` explicitamente.

Só então as opções são ordenadas — as viáveis primeiro; entre as inviáveis, menos restrições quebradas primeiro — por: menor custo total → maior saldo mínimo → menor concentração mensal de parcelas → menor duração da dívida → menor impacto em metas SOFT → **mais limite livre no pico do cartão** (limite − pico de uso; opção fora do cartão conta como a de mais folga) → id (desempate determinístico). A folga vem antes do id porque dois cartões no mesmo número de parcelas empatam em todo o resto, e o id empurrava a compra para o cartão quase cheio enquanto o outro estava vazio. `ranking` traz todas as opções nessa ordem, cada uma com `decidedBy`: o primeiro critério em que perdeu para a de cima.

O recomendador de plano usa, por item: maior vale → menor saída mensal de pico → menor custo total → menos parcelas → mais limite livre no pico (contando os itens já escolhidos no mesmo cartão) → id, e informa o critério que decidiu contra a segunda melhor opção.

Reservas SOFT **avisam**, nunca rejeitam: geram `softReserveImpacts` com o shortfall.

Cada opção carrega `reasons[]` com os números por trás do veredito, para que a recomendação seja explicável sem recalcular nada (R9).

O status da comparação é explícito:

| Status | Significado |
| --- | --- |
| `OK` | Existe recomendação, em `recommendedOptionId`. |
| `NO_FEASIBLE_OPTION` | Toda opção quebra uma restrição rígida; `blockers` diz quais. `leastBadOptionId` aponta a menos ruim do `ranking` — informação, não recomendação. |
| `INSUFFICIENT_DATA` | Não havia o que comparar. |

Nos dois últimos casos `recommendedOptionId` é ausente. O adapter deve mostrar isso honestamente — inventar uma recomendação é pior do que dizer que não há uma (§82).

## Contas a pagar: pagamento registrado

Uma conta é projeção; o pagamento é fato, e fato só vem do Open Finance (R10). "Marcar como paga" (`markBillPaidCore`, usado pela tela, pela API e pela tool `mark_bill_paid`) exige apontar **uma ou mais** transações que já estão no razão — uma conta pode ser paga em partes — e nunca cria transação. Se o pagamento ainda não sincronizou, a conta fica em aberto até ele chegar.

Cada transação apontada precisa ser do usuário, estar no razão (`imported`, `reviewed`, `posted`; pendentes e rejeitadas não são dinheiro que saiu), ser saída de dinheiro, estar na moeda da conta e não ser pagamento de nenhuma outra. Reenviar as mesmas transações para a mesma conta não faz nada, então um clique duplo não avança o vencimento duas vezes.

O vínculo fica em `bill_payments`: uma linha por transação, com o vencimento (`dueDate`) que ela quitou. O índice único em `transaction_id` garante que uma transação paga no máximo uma ocorrência. Ao marcar:

- `lastPaidDate` passa a ser a data da transação mais recente do pagamento, e `lastPaidTransactionId` essa transação;
- `nextDueDate` avança um período;
- `transactions.bill_id` aponta para a conta, o que tira as transações da lista de candidatas.

Uma conta variável é projetada pela **soma** das transações do seu último pagamento (o maior `dueDate` em `bill_payments`). Contas pagas antes dessa tabela caem no comportamento anterior: a transação mais recente com `bill_id` da conta.

Antes do R10 havia duas outras formas — informar um valor, que criava uma despesa, e o clique único de conta fixa, que só movia datas. Contas marcadas assim aparecem em `get_bills` com `paidEvidence: marked_only`.

## Regras de automação

Uma regra varre o razão inteiro (qualquer data), nas situações `pending`, `imported`, `reviewed` e `posted`; rejeitadas nunca são tocadas. `matched` conta o que as condições selecionam; `applied`, o que de fato mudou. Uma transação que já está no estado-alvo (mesma categoria, mesmo merchant, tag já presente) conta como `matched` mas não como `applied` — o dry run informa isso como `alreadyInTargetCount`. A ação `mark_reviewed` foi aposentada: não há etapa de revisão (R10), e uma regra antiga que ainda a tenha não faz nada com ela.

## Confiança do Overview

O saldo líquido do índice de confiança é o saldo **líquido** das contas à vista (dinheiro, carteira, banco), não arquivadas, na moeda padrão — o mesmo total de `get_position`. Cheque especial subtrai, então ele pode ser negativo. Somar só os saldos positivos fazia uma conta corrente no vermelho desaparecer, e o fator Obrigações dizia "o que vence está coberto" com o saldo líquido abaixo de zero. Obrigações: contas ativas que vencem nos próximos 14 dias ou já venceram (em qualquer conta, inclusive cartão), pelo valor esperado; 100 se o saldo líquido cobre o total, senão 55, menos 35 por conta vencida.

## Fronteira da LLM

O modelo pode consultar, interpretar, explicar e sugerir. Ele nunca soma saldo, gera forecast, determina parcelas nem calcula safe-to-spend. As tools MCP repassam entrada e devolvem a saída determinística do engine, incluindo `reasons`, `rejections` e `blockers`.

## Situação das transações (PRD R10, R3, R4)

Não existe etapa de aprovação. O sync Open Finance é o único que cria transações, e o que ele grava já é definitivo:

- Linha liquidada, e compra `PENDING` de cartão (despesa na data da compra, R4): `posted`.
- Autorização `PENDING` de conta bancária: `pending`, fora do saldo (R3). É estado do banco, não pendência do usuário; um sync seguinte relê a janela e a passa a `posted` quando o banco liquida.
- `imported` e `reviewed` são situações legadas, de antes de R10. Nada as grava mais; as que existem continuam contando no saldo.

Na releitura, o banco é a fonte da verdade das linhas que mandou: valor, data e situação seguem o que ele informa, inclusive em linha `posted`. O trabalho humano fica: a categoria nunca é tocada, e descrição e merchant só são atualizados enquanto ainda forem o que o banco mandou da última vez (gravado em `transaction_metadata`, chaves `open_finance.description` e `open_finance.merchant`); renomeados, ficam. `raw_description` guarda o primeiro texto do banco e nunca é reescrito. Linha `rejected` (excluída pelo usuário) nunca volta pelo sync.

Duas linhas do banco com ids diferentes são dois movimentos reais. Duplicata só existe entre uma linha nova do banco e uma linha legada sem id do provedor (lançamento manual ou CSV de antes de R10), pelo mesmo hash de import ou pelo mesmo valor a até um dia: a linha do banco é gravada normalmente e herda a categoria da legada, e a legada vai para `rejected`, com `suspected_duplicate_of_id` apontando para a do banco e a chave `open_finance.superseded_by`, na mesma transação do sync.
