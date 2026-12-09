# Redesign da tela Clientes (mobile)

Documento de referência da nova aba **Clientes** (`apps/mobile/app/(tabs)/customers.tsx`), pensada para dar ao vendedor uma visão de carteira — e não apenas uma lista de cadastros.

## Visão geral

A tela combina três camadas de informação:

1. **Cadastro do cliente** — dados de `GET /seller/customers` (razão/fantasia, documento, código, cidade/UF, região, vendedor, GPS, situação de crédito).
2. **Histórico de compras** — cruzamento local com o cache de `GET /seller/sales` (última compra, faturamento confirmado, contagem de pedidos e Curva ABC).
3. **Ações rápidas** — vender, abrir crédito, WhatsApp, ligar e traçar rota.

O cruzamento com vendas acontece **no cliente (mobile)**, usando o cache offline do React Query. Isso mantém a tela útil sem internet e evita um novo endpoint agregado.

## Fonte de dados

### API — `GET /seller/customers`

Passou a retornar, além dos campos já existentes:

| Campo | Descrição |
| --- | --- |
| `creditSituation` | `OK` \| `OPEN` \| `OVERDUE` |
| `creditOpenAmount` | Saldo em aberto (títulos de crédito + boletos/recebíveis) |
| `creditOverdueAmount` | Parte vencida do saldo em aberto |
| `seller.user.name` | Nome do vendedor responsável |
| `region` | Região comercial (`id`, `code`, `name`) |

O enriquecimento é feito pelo helper `attachCustomersCreditSummary` em `apps/api/src/services/credit.ts`, reutilizado por:

- `GET /seller/customers`
- `GET /seller/customers/:id`
- `GET /admin/customers` (antes duplicava a mesma lógica inline)

A situação é derivada assim:

- `OVERDUE` — cliente com `creditBlocked` ou qualquer saldo vencido;
- `OPEN` — possui saldo em aberto, mas nada vencido;
- `OK` — sem saldo em aberto.

Títulos considerados: `customerCreditTitle` com status `OPEN`; recebíveis com status `PENDING`, `PARTIALLY_PAID` ou `OVERDUE`. O valor considerado é `amount - paidAmount`, arredondado em centavos.

### Cache local — vendas

`useCustomersScreen` consulta `SELLER_SALES_KEY` em paralelo à lista de clientes. Regras do cruzamento:

- Pedidos `CANCELLED` são ignorados em contagem e última compra.
- O faturamento (`totalRevenue`) soma apenas pedidos `CONFIRMED`.
- A última compra considera o pedido mais recente por `createdAt` (independente do status, exceto cancelado).
- `daysSinceLastOrder` é calculado em dias corridos a partir de agora.

> O cache SQLite de clientes (`cache_customers`) guarda o payload completo, portanto os novos campos da API funcionam offline automaticamente.

## KPIs do cabeçalho

Três pílulas clicáveis, que também funcionam como atalho de filtro:

| KPI | Definição |
| --- | --- |
| **Na carteira** | Total de clientes carregados. Subtítulo: positivados nos últimos 30 dias. |
| **Sem compra >30d** | Clientes ativos (não `INACTIVE`), não rejeitados, sem compra nos últimos 30 dias — inclui quem nunca comprou. |
| **Alertas / Créd.** | Clientes com alerta de crédito (`creditBlocked`, `OVERDUE` ou valor vencido) ou cadastro `PENDING`/`REJECTED`. |

Clicar na pílula ativa/desativa o filtro correspondente.

## Filtros (chips)

- **Todos**
- **Ativos** — `status !== INACTIVE`
- **Sem compra >30d** — mesma regra do KPI
- **Alertas / Crédito** — mesma regra do KPI
- **Minha carteira** — `customer.sellerId === user.sellerId` (exibido só quando há mistura de carteiras)
- **Com GPS** — coordenadas válidas (latitude/longitude diferentes de `0,0`)
- **Inativos** — `status === INACTIVE` (exibido apenas se houver)

Além dos chips, há um **filtro por cidade/UF** em modal, com contagem por localidade, e a **busca textual** (debounce de 250 ms) que cobre nome, fantasia, razão social, código, CNPJ/CPF, cidade, UF, bairro, logradouro, comprador, vendedor e região — via `matchesCustomerQuery` em `@pedidos/shared`.

## Ordenação

Modal com quatro opções:

| Opção | Critério |
| --- | --- |
| **A–Z** | Nome com `Intl.Collator("pt-BR")`, seções por letra inicial |
| **Mais tempo sem comprar** | Maior `daysSinceLastOrder` primeiro; quem nunca comprou vem antes |
| **Última compra recente** | Data da última compra decrescente |
| **Maior faturamento** | `totalRevenue` confirmado decrescente (mesma ordem da Curva ABC) |

Empates são resolvidos por nome.

## Curva ABC

Calculada em `useCustomersScreen` sobre o faturamento confirmado da carteira carregada:

1. Clientes são ordenados por `totalRevenue` decrescente.
2. Acumula-se o faturamento e observa-se a participação **antes** de somar o cliente:
   - `< 70%` → **A**
   - `< 90%` → **B**
   - caso contrário → **C**
3. Se o faturamento total da carteira for zero, nenhum cliente recebe curva.

A letra aparece como um selo no avatar do card.

## Card do cliente (`CustomerPortfolioCard`)

Estrutura:

1. **Avatar** com iniciais + selo da Curva ABC; cor muda para vermelho em atraso de crédito.
2. **Código interno** (`#123`) em pílula, nome, razão/fantasia (quando diferente) e documento formatado + comprador.
3. **Localização** — bairro/cidade/UF, região comercial e tag `GPS` quando há coordenadas.
4. **Badges** — status (pendente/rejeitado/inativo), crédito (em dia / aberto / vencido / bloqueado), preços especiais e última compra (destacada em âmbar após 30 dias).
5. **Barra de ações** — WhatsApp, ligar, rota (quando há GPS) e botão **Vender** (oculto para cadastros pendentes/rejeitados).

Todas as ações usam `stopPropagation()` para não abrir o detalhe do cliente sem intenção. A borda do card é tingida por rejeição, atraso de crédito ou cadastro pendente.

## Tela de detalhe (`app/customer/[id]`)

Também recebeu os novos dados:

- Badge de código interno e de cliente inativo.
- Badge de crédito em aberto/vencido (ou bloqueado).
- Linhas de **Região** e **Vendedor responsável**.
- Botão de **WhatsApp** ao lado de Ligar/E-mail.
- Observações só aparecem quando preenchidas e diferentes de “não se aplica”.

## Arquivos principais

| Arquivo | Papel |
| --- | --- |
| `apps/mobile/app/(tabs)/customers.tsx` | Tela: KPIs, busca, chips, modais, seções e lista |
| `apps/mobile/hooks/screens/useCustomersScreen.ts` | Métricas de vendas, Curva ABC, filtros, ordenação e navegação |
| `apps/mobile/components/molecules/CustomerPortfolioCard/` | Card rico da carteira |
| `apps/mobile/app/customer/[id]/index.tsx` | Detalhe enriquecido |
| `apps/api/src/services/credit.ts` | `attachCustomersCreditSummary` |
| `apps/api/src/routes/seller.ts` | Enriquecimento de `/customers` e `/customers/:id` |
| `apps/api/src/routes/admin.ts` | Reuso do helper no painel admin |
| `packages/shared/src/customer-form.ts` | Tipos `CustomerCreditSituation` e novos campos de `CustomerRecord` |
| `packages/shared/src/customer-search.ts` | Campos adicionais na busca |

## Validação

```bash
pnpm --filter @pedidos/shared build
pnpm --filter @pedidos/mobile typecheck
```

O typecheck do mobile ainda reporta erros **pré-existentes** e não relacionados a esta entrega (`GlassSurface` blurTarget, `GrainOverlay`, `DeliveryRecipientCard`/`MiniMapThumb`, `StatCard`). O build da API não pode ser validado neste ambiente porque o Prisma Client não está gerado.
