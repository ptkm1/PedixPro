# Redesign do detalhe da venda (mobile)

Evolução da tela `apps/mobile/app/(tabs)/vendas/[id].tsx` para um detalhe de pedido orientado à operação: status e total em destaque, acompanhamento da etapa, contato rápido com o cliente, itens e resumo financeiro — mantendo o padrão visual em vidro (GlassSurface) das abas Clientes e Vendas.

## Visão geral

A tela foi reorganizada em uma hierarquia inspirada em detalhes de pedido de referências como Shopify, Amazon e iFood, adaptada ao contexto B2B. O **acompanhamento** foi movido para o topo: quando o cliente tem latitude/longitude cadastradas, ele aparece sobreposto ao mapa em tela cheia (sem o header tradicional); sem coordenadas, o cabeçalho padrão permanece e o acompanhamento vem logo abaixo dele, antes do resumo.

1. **Mapa do cliente** *(quando há coordenadas)* — mapa em tela cheia com voltar flutuante, título do pedido e acompanhamento sobreposto; painel inferior com endereço e botão **Rota**.
2. **Acompanhamento** — timeline logística ou aviso da exceção (cancelado, liberação de crédito, rascunho, etapa personalizada). Sem mapa, aparece como card logo abaixo do header.
3. **Resumo** — etapa atual, número do pedido, total, volumes e ações principais (PDF e repetir venda).
4. **Cliente** — identidade, documento, cidade, endereço e ações de WhatsApp/telefone, com atalho para a ficha.
5. **Itens** — miniaturas, quantidade, preço unitário, subtotal e total do pedido.
6. **Detalhes da venda** — vendedor, condição de pagamento, tabela de preços e data de criação.
7. **Observação** — anotação do pedido em destaque de citação.

## Fonte de dados

### API — `GET /seller/sales/:id`

O endpoint passou a incluir, de forma aditiva:

| Campo | Uso |
| --- | --- |
| `customer.legalName`, `cnpj`, `cpf` | Documento e razão social no cartão do cliente |
| `customer.phone` | Ações de WhatsApp e telefone |
| `customer.city`, `state`, `neighborhood`, `street`, `number` | Localização e endereço |
| `customer.latitude`, `longitude` | Mapa do cliente no topo (somente quando cadastradas) |
| `paymentCondition.days`, `installmentDays` | Descrição legível do prazo/parcelas |
| `situation.mapsToCancel` | Diferencia etapas que representam cancelamento |

O campo legado `customer.document` foi removido do `select` — o modelo `Customer` usa `cnpj`/`cpf`, e a seleção antiga não corresponde ao schema Prisma. O app mantém suporte a caches offline antigos que ainda tragam `document`.

### Cache offline

Quando a consulta falha, a tela monta um detalhe parcial a partir da listagem em cache (`getCachedSales`), preservando cliente (incluindo `number`, `latitude` e `longitude`, pois a listagem retorna o cliente completo), pagamento, tabela, itens e status. Observações e motivos de crédito não existem nesse cache e ficam ausentes até a reconexão.

## Componentes

| Componente | Papel |
| --- | --- |
| `SaleMapHero` | Mapa do cliente em tela cheia com navegação flutuante, título e acompanhamento sobreposto; painel de endereço com botão de rota |
| `SaleDetailHero` | Etapa, número, total, contagem de itens/volumes e ações |
| `SaleStageCard` | Timeline de acompanhamento e banners de exceção (versão `compact` para sobreposição no mapa) |
| `SaleCustomerCard` | Identidade do cliente, documento, endereço e contato |
| `SaleItemsCard` | Lista de itens com miniatura, subtotal e total |
| `SaleInfoCard` | Vendedor, pagamento, tabela e data |
| `SaleNotesCard` | Observação do pedido |
| `sale-detail-helpers.ts` | Derivações puras de etapa, cliente, pagamento e crédito |

Todos ficam em `apps/mobile/components/molecules/SaleDetailPanel/`. O mapa reusa `MiniMapThumb` (estático do Google quando há chave, `MapView` nativo no build próprio e placeholder com pin como fallback); `MiniMapThumb.d.ts` dá resolução tipada desse módulo ao TypeScript, no mesmo padrão de `RoutePlanMap.d.ts`.

## Mapa do cliente

Inspirado em telas de acompanhamento de entrega: o mapa ocupa o topo (inclusive sob a status bar), com botão de voltar e título do pedido flutuantes e o acompanhamento sobreposto. Não há traçado de entrega — o sistema não rastreia o veículo; o mapa mostra somente a localização cadastrada do cliente.

- **Quando aparece** — somente com latitude/longitude válidas no cadastro (`saleCustomerCoordinates` aceita número, string ou Decimal e rejeita valores fora de faixa e o par `0,0`). Sem coordenadas, a tela usa o header tradicional e o mapa não é renderizado.
- **Acompanhamento sobreposto** — apenas a timeline logística (`OPEN → … → DELIVERED`) vai sobre o mapa, em versão compacta. Banners de exceção (cancelado, crédito, rascunho, etapa personalizada) ficam como cards abaixo do mapa, para não competir com o mapa nem esconder motivos.
- **Toque no mapa / botão Rota** — abre o app de mapas com destino nas coordenadas do cliente (`openGoogleMapsNavigation`, Apple Maps no iOS e Google Maps no Android). Falhas ao abrir são silenciosas e não bloqueiam o detalhe.
- **Scroll** — o mapa rola junto com o conteúdo; o gesto sobre ele não fica retido pelo `Pressable` que abre a rota.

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
| `apps/mobile/app/(tabs)/vendas/[id].tsx` | Tela, header/mapa, estados e composição das ações |
| `apps/mobile/hooks/screens/useSaleDetailScreen.ts` | Consulta, fallback offline, PDF, repetição e tipo `SellerOrderDetail` |
| `apps/mobile/components/molecules/SaleDetailPanel/` | Componentes e helpers do detalhe (inclui `SaleMapHero`) |
| `apps/mobile/components/molecules/MiniMapThumb.d.ts` | Resolução tipada do `MiniMapThumb` para o TypeScript |
| `apps/api/src/routes/seller.ts` | Includes aditivos de cliente (incl. latitude/longitude), pagamento, etapa e vendedor |

## Validação

```bash
pnpm --filter @pedidos/mobile typecheck
```

O typecheck segue reportando apenas os erros **pré-existentes** do repositório (`GlassSurface`, `GrainOverlay` e `StatCard`). A declaração `MiniMapThumb.d.ts` também elimina o erro pré-existente de resolução de `@/components/molecules/MiniMapThumb` (que afetava `DeliveryRecipientCard`).

O fluxo com mapa foi validado no simulador iOS (dev client + cache offline): topo com mapa/pin, acompanhamento sobreposto, painel de endereço com **Rota**, scroll sobre o mapa, retorno pelo botão flutuante e abertura do app de mapas ao tocar no mapa. Sem coordenadas, o header tradicional e o acompanhamento logo abaixo foram conferidos no pedido de outro cliente.

Para validar a API neste ambiente, o Prisma Client pode ser gerado com variáveis de banco fictícias (o `generate` não acessa o banco):

```bash
DATABASE_URL='postgresql://postgres:postgres@localhost:5432/pedidos' \
DIRECT_URL='postgresql://postgres:postgres@localhost:5432/pedidos' \
pnpm db:generate
pnpm --filter @pedidos/api build
```
