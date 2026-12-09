import { prisma } from "../../../db.js";
import { decToNum } from "../../../util/money.js";
import { sellerLabelOrDirect } from "../../../util/order-seller-filter.js";
import {
  currentMonthKey,
  monthWindow,
  periodLabel,
  previousMonthKey,
} from "../monthly-insight-period.js";

const TZ = "America/Sao_Paulo";
const TOP = 5;

function money(value: unknown): number {
  return Math.round(decToNum(value ?? 0) * 100) / 100;
}

function civilDate(value: Date | null | undefined): string | null {
  if (!value) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}

/**
 * Recorte numérico da organização para o assistente.
 * Só agregados. Sem documento, sem lista de clientes e sem a chave da API.
 */
export async function loadChatOrgSnapshot(
  organizationId: string,
): Promise<string> {
  const now = new Date();
  const thisKey = currentMonthKey(now, TZ);
  const prevKey = previousMonthKey(now, TZ);
  const thisMonth = monthWindow(thisKey, TZ);
  const prevMonth = monthWindow(prevKey, TZ);
  const confirmed = { organizationId, status: "CONFIRMED" as const };

  const [org, lifetime, current, previous, customers, products, sellerGroups, productGroups, credit] =
    await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, displayName: true, createdAt: true },
      }),
      prisma.order.aggregate({
        where: confirmed,
        _count: true,
        _sum: { totalAmount: true },
        _min: { createdAt: true },
        _max: { createdAt: true },
      }),
      prisma.order.aggregate({
        where: { ...confirmed, createdAt: { gte: thisMonth.start, lte: thisMonth.end } },
        _count: true,
        _sum: { totalAmount: true },
      }),
      prisma.order.aggregate({
        where: { ...confirmed, createdAt: { gte: prevMonth.start, lte: prevMonth.end } },
        _count: true,
        _sum: { totalAmount: true },
      }),
      prisma.customer.count({ where: { organizationId } }),
      prisma.product.count({ where: { organizationId } }),
      prisma.order.groupBy({
        by: ["sellerId"],
        where: confirmed,
        _count: true,
        _sum: { totalAmount: true },
        orderBy: { _sum: { totalAmount: "desc" } },
        take: TOP,
      }),
      prisma.orderItem.groupBy({
        by: ["productName"],
        where: { order: confirmed },
        _sum: { quantity: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: TOP,
      }),
      prisma.customerCreditTitle.aggregate({
        where: { organizationId, status: "OPEN" },
        _count: true,
        _sum: { amount: true, paidAmount: true },
      }),
    ]);

  if (!org) {
    throw new Error("Organização não encontrada.");
  }

  const sellerIds = sellerGroups
    .map((row) => row.sellerId)
    .filter((id): id is string => Boolean(id));
  const sellers = sellerIds.length
    ? await prisma.seller.findMany({
        where: { organizationId, id: { in: sellerIds } },
        select: { id: true, user: { select: { name: true } } },
      })
    : [];
  const sellerName = new Map(sellers.map((seller) => [seller.id, seller.user.name]));

  const snapshot = {
    empresa: org.displayName?.trim() || org.name,
    contaAbertaEm: civilDate(org.createdAt),
    criterio: "Pedidos confirmados. Valores em reais.",
    vendas: {
      desdeAAbertura: {
        pedidos: lifetime._count,
        totalReais: money(lifetime._sum.totalAmount),
        primeiraVendaEm: civilDate(lifetime._min.createdAt),
        ultimaVendaEm: civilDate(lifetime._max.createdAt),
      },
      mesAtual: {
        rotulo: periodLabel(thisKey),
        pedidos: current._count,
        totalReais: money(current._sum.totalAmount),
      },
      mesAnterior: {
        rotulo: periodLabel(prevKey),
        pedidos: previous._count,
        totalReais: money(previous._sum.totalAmount),
      },
    },
    clientesCadastrados: customers,
    produtosCadastrados: products,
    vendedoresQueMaisVenderam: sellerGroups.map((row) => ({
      nome: row.sellerId
        ? sellerLabelOrDirect(sellerName.get(row.sellerId))
        : "VENDA DIRETA",
      pedidos: row._count,
      totalReais: money(row._sum.totalAmount),
    })),
    produtosMaisVendidos: productGroups.map((row) => ({
      nome: row.productName,
      quantidade: row._sum.quantity ?? 0,
    })),
    creditoEmAberto: {
      titulos: credit._count,
      saldoReais: money(
        decToNum(credit._sum.amount ?? 0) - decToNum(credit._sum.paidAmount ?? 0),
      ),
    },
  };

  return JSON.stringify(snapshot);
}
