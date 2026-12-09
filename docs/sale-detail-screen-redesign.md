# Redesign do detalhe da venda (mobile)

Evolução da tela `apps/mobile/app/(tabs)/vendas/[id].tsx` para um detalhe de pedido orientado à operação: status e total em destaque, acompanhamento da etapa, contato rápido com o cliente, itens e resumo financeiro — mantendo o padrão visual em vidro (GlassSurface) das abas Clientes e Vendas.

## Visão geral

A tela foi reorganizada em uma hierarquia inspirada em detalhes de pedido de referências como Shopify, Amazon e iFood, adaptada ao contexto B2B:

1. **Resumo** — etapa atual, número do pedido, total, volumes e ações principais (PDF e repetir venda).
2. **Acompanhamento** — timeline logística ou aviso da exceção (cancelado, liberação de crédito, rascunho, etapa personalizada).
3. **Cliente** — identidade, documento, cidade, endereço e ações de WhatsApp/telefone, com atalho para a ficha.
4. **Itens** — miniaturas, quantidade, preço unitário, subtotal e total do pedido.
5. **Detalhes da venda** — vendedor, condição de pagamento, tabela de preços e data de criação.
6. **Observação** — anotação do pedido em destaque de citação.

## Fonte de dados

### API — `GET /seller/sales/:id`

O endpoint passou a incluir, de forma aditiva:

| Campo | Uso |
| --- | --- |
| `customer.legalName`, `cnpj`, `cpf` | Documento e razão social no cartão do cliente |
| `customer.phone` | Ações de WhatsApp e telefone |
| `customer.city`, `state`, `neighborhood`, `street`, `number` | Localização e endereço |
| `paymentCondition.days`, `installmentDays` | Descrição legível do prazo/parcelas |
| `situation.mapsToCancel` | Diferencia etapas que representam cancelamento |

O campo legado `customer.document` foi removido do `select` — o modelo `Customer` usa `cnpj`/`cpf`, e a seleção antiga não corresponde ao schema Prisma. O app mantém suporte a caches offline antigos que ainda tragam `document`.

### Cache offline

Quando a consulta falha, a tela monta um detalhe parcial a partir da listagem em cache (`getCachedSales`), preservando cliente, pagamento, tabela, itens e status. Observações e motivos de crédito não existem nesse cache e ficam ausentes até a reconexão.

## Componentes

| Componente | Papel |
| --- | --- |
| `SaleDetailHero` | Etapa, número, total, contagem de itens/volumes e ações |
| `SaleStageCard` | Timeline de acompanhamento e banners de exceção |
| `SaleCustomerCard` | Identidade do cliente, documento, endereço e contato |
| `SaleItemsCard` | Lista de itens com miniatura, subtotal e total |
| `SaleInfoCard` | Vendedor, pagamento, tabela e data |
| `SaleNotesCard` | Observação do pedido |
| `sale-detail-helpers.ts` | Derivações puras de etapa, cliente, pagamento e crédito |

Todos ficam em `apps/mobile/components/molecules/SaleDetailPanel/`.

## Etapas e acompanhamento

Fluxo logístico principal (`saleStageStepIndex`):

```
Aberto → Separação → Preparado → Enviado → Entregue
```

- A etapa atual é destacada com a cor da situação.
- Etapas concluídas exibem check e linha de progresso.
- O badge do topo usa o nome configurado na etapa (`situation.name`), com fallback para o status.

Exceções tratadas fora da timeline:

| Situação | Apresentação |
| --- | --- |
| `CANCELLED` ou `situation.mapsToCancel` | Banner vermelho “Pedido cancelado” |
| `PENDING_CREDIT_APPROVAL` ou situação `CREDIT` | Banner âmbar “Aguardando liberação” + motivos de crédito legíveis |
| `DRAFT` ou situação `DRAFT` | Banner neutro “Rascunho” |
| Etapa personalizada fora do fluxo padrão | Banner neutro com o nome da etapa |

Os motivos de crédito (`creditHoldReasons`) são lidos como array de `{ code, message }`; quando só há `code`, a UI mostra “Pendência: CÓDIGO”. Strings avulsas também são aceitas.

## Ações principais

Ficam no rodapé do card de resumo, sempre visíveis no topo da tela:

- **Repetir venda** — apenas para pedidos confirmados com itens repetíveis (`isRepeatableSale`); abre `/quick-sale` com `repeatSaleId`.
- **PDF** — baixa e compartilha o PDF via `sharePdf` (`/seller/sales/:id/pdf`), com spinner e mensagem de erro.
- **Ver ficha** — no cartão do cliente, abre `/customer/:id` quando há `customerId`.
- **WhatsApp / Ligar** — usa o telefone do cliente; WhatsApp cai para chamada se o link não abrir.

## Estados

- **Carregando** — spinner central com “Carregando pedido…”.
- **Erro sem cache** — cartão de erro com mensagem e botão “Tentar novamente”.
- **Conteúdo** — pull-to-refresh (`refetch`) mantém os dados atuais enquanto atualiza.
- **Offline** — se houver cache, o detalhe parcial é exibido em vez da tela de erro.

## Arquivos principais

| Arquivo | Papel |
| --- | --- |
| `apps/mobile/app/(tabs)/vendas/[id].tsx` | Tela, header, estados e composição das ações |
| `apps/mobile/hooks/screens/useSaleDetailScreen.ts` | Consulta, fallback offline, PDF, repetição e tipo `SellerOrderDetail` |
| `apps/mobile/components/molecules/SaleDetailPanel/` | Componentes e helpers do detalhe |
| `apps/api/src/routes/seller.ts` | Includes aditivos de cliente, pagamento, etapa e vendedor |

## Validação

```bash
pnpm --filter @pedidos/mobile typecheck
```

O typecheck segue reportando apenas os erros **pré-existentes** do repositório (`GlassSurface`, `GrainOverlay`, `DeliveryRecipientCard` e `StatCard`).

Para validar a API neste ambiente, o Prisma Client pode ser gerado com variáveis de banco fictícias (o `generate` não acessa o banco):

```bash
DATABASE_URL='postgresql://postgres:postgres@localhost:5432/pedidos' \
DIRECT_URL='postgresql://postgres:postgres@localhost:5432/pedidos' \
pnpm db:generate
pnpm --filter @pedidos/api build
```
