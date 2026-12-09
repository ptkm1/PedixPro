# Redesign da tela Vendas (mobile)

Evolução da aba **Vendas** (`apps/mobile/app/(tabs)/vendas/index.tsx`) para uma visão operacional da carteira de pedidos, seguindo o mesmo padrão visual e de interação aplicado à tela de Clientes.

## Visão geral

A tela reúne:

1. **Indicadores acionáveis** — pedidos, faturamento dos últimos 30 dias e pendências.
2. **Busca e filtros** — período, status, carteira do vendedor e ordenação.
3. **Cards ricos** — cliente, etapa, valores, volumes, forma de pagamento, vendedor e ações rápidas.
4. **Fila offline** — aviso clicável quando existem pedidos aguardando sincronização.

Os dados vêm de `GET /seller/sales` e do cache offline local (SQLite/React Query), mantendo a tela funcional sem conexão.

## Fonte de dados

### API — `GET /seller/sales`

A listagem passou a incluir, além do que já existia:

| Campo | Uso |
| --- | --- |
| `situation.mapsToCancel` | Diferencia etapas que representam cancelamento |
| `paymentCondition` (`id`, `code`, `name`, `days`, `installmentDays`) | Badge de condição de pagamento |
| `priceTable` (`id`, `name`) | Disponível para detalhe/expansão futura |

O restante já vinha da API: cliente completo, itens, vendedor, etapa, `orderNumber`, `totalAmount`, `status`, timestamps etc.

### Cache local

`fetchSellerSales` grava o payload completo em SQLite. Os novos campos entram automaticamente no cache offline, e a tela continua funcionando com dados antigos — os badges de pagamento simplesmente não aparecem se o cache não os tiver.

## KPIs

| KPI | Definição | Ação ao tocar |
| --- | --- | --- |
| **Pedidos** | Total de pedidos carregados. Subtítulo: pedidos criados hoje. | Filtra “Todos” |
| **Faturamento 30d** | Soma de pedidos `CONFIRMED` nos últimos 30 dias (incluindo hoje). Subtítulo: ticket médio confirmado do período. | Filtra “30 dias” |
| **Pendentes** | Pedidos `PENDING_CREDIT_APPROVAL`. Subtítulo: valor total em análise. | Filtra “Pendentes” |

Valores monetários grandes são compactados no KPI (`R$ 12,4 mil`, `R$ 1,2 mi`); o valor completo aparece no card e no detalhe.

## Filtros (chips)

- **Todos**
- **Hoje**
- **7 dias** — hoje + 6 dias anteriores
- **30 dias** — hoje + 29 dias anteriores
- **Confirmados** — `status === CONFIRMED`
- **Pendentes** — `status === PENDING_CREDIT_APPROVAL`
- **Rascunhos** — `status === DRAFT` (exibido se houver)
- **Cancelados** — `status === CANCELLED` (exibido se houver)
- **Minhas vendas** — `sellerId` igual ao vendedor logado (exibido para staff quando há mistura de carteiras)

Os contadores dos chips vêm do conjunto total carregado, não do resultado da busca.

## Busca

Debounce de 250 ms. Pesquisa por:

- número do pedido (`#123`);
- nome, fantasia e razão social do cliente;
- cidade, UF, bairro e logradouro;
- telefone, CNPJ e CPF do cliente;
- vendedor responsável;
- etapa/situação;
- condição de pagamento e tabela de preços;
- nome dos produtos dos itens.

## Ordenação

| Opção | Critério |
| --- | --- |
| **Mais recentes** (padrão) | `createdAt` decrescente, com seções por dia (`Hoje`, `Ontem`, data) |
| **Mais antigas** | `createdAt` crescente |
| **Maior valor** | `totalAmount` decrescente |
| **Menor valor** | `totalAmount` crescente |
| **Cliente (A–Z)** | Nome do cliente com `Intl.Collator("pt-BR")` |

Empates são resolvidos pela data mais recente.

## Card do pedido (`SalesOrderCard`)

Estrutura:

1. **Topo** — ícone da etapa colorido, pílula com número do pedido (`#123` ou “Pedido”), nome do cliente, razão/fantasia, data relativa e cidade/UF; total à direita (verde quando confirmado, riscado quando cancelado).
2. **Resumo de itens** — até dois produtos no formato `3× Produto A · 2× Produto B · +N`.
3. **Badges** — etapa (cor por situação), condição de pagamento, vendedor (staff) e volumes (`7 un. · 3 itens`).
4. **Ações rápidas**:
   - **WhatsApp** do cliente (quando há telefone);
   - **PDF** do pedido (download + compartilhamento nativo, com spinner por card);
   - **Repetir** venda (somente pedidos confirmados com itens repetíveis);
   - **Detalhes** como CTA alternativo quando não é possível repetir.

A borda do card é tingida em vermelho para cancelados e âmbar para pendentes de crédito. Todas as ações usam `stopPropagation()` para não abrir o detalhe sem intenção.

## Cabeçalho e estados

- Título “Vendas” com contagem total e confirmados.
- Ação de cabeçalho para abrir o seletor de **repetir venda** (o FAB global continua criando uma nova venda).
- Banner de **fila offline** com quantidade pendente/erro, levando à tela de sincronização.
- Empty state sem pedidos: CTA “Nova venda”.
- Empty state com filtros: CTA “Limpar filtros”.
- Pull-to-refresh recarrega a lista.

## Arquivos principais

| Arquivo | Papel |
| --- | --- |
| `apps/mobile/app/(tabs)/vendas/index.tsx` | Tela: KPIs, busca, chips, ordenação, seções e modais |
| `apps/mobile/hooks/screens/useSalesScreen.ts` | Enriquecimento, métricas, filtros, ordenação e ações |
| `apps/mobile/hooks/screens/useSalesListScreen.ts` | Tipo da listagem e dados base/cache |
| `apps/mobile/components/molecules/SalesOrderCard/` | Card rico do pedido |
| `apps/api/src/routes/seller.ts` | Inclusão de pagamento, tabela e `mapsToCancel` na listagem |

Detalhe do pedido: [`sale-detail-screen-redesign.md`](./sale-detail-screen-redesign.md).

## Validação

```bash
pnpm --filter @pedidos/mobile typecheck
```

O typecheck segue reportando apenas os erros **pré-existentes** do repositório (`GlassSurface`, `GrainOverlay`, `DeliveryRecipientCard` e `StatCard`). O build da API não é validável neste ambiente por falta do Prisma Client gerado.
