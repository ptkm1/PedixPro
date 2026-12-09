import type { AppColors } from "@/lib/theme/types";
import type { SellerOrderDetail } from "@/hooks/screens/useSaleDetailScreen";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import {
  formatBrazilPhoneDigits,
  formatCnpjMask,
  formatCpfMask,
  SYSTEM_SITUATION_CODES,
} from "@pedidos/shared";

export type SaleStageTone = {
  bg: string;
  border: string;
  fg: string;
};

export type SaleCreditReason = {
  code?: string;
  message?: string;
};

/** Etapas do fluxo logístico usadas no acompanhamento do pedido. */
export const SALE_STAGE_STEPS = [
  { code: SYSTEM_SITUATION_CODES.OPEN, label: "Aberto" },
  { code: SYSTEM_SITUATION_CODES.PICKING, label: "Separação" },
  { code: SYSTEM_SITUATION_CODES.PACKED, label: "Preparado" },
  { code: SYSTEM_SITUATION_CODES.SENT, label: "Enviado" },
  { code: SYSTEM_SITUATION_CODES.DELIVERED, label: "Entregue" },
] as const;

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function saleSituationCode(
  order: Pick<SellerOrderDetail, "situation">,
): string | null {
  const code = order.situation?.code?.trim();
  return code || null;
}

export function saleIsCancelled(
  order: Pick<SellerOrderDetail, "status" | "situation">,
): boolean {
  return (
    order.status === "CANCELLED" ||
    order.situation?.mapsToCancel === true ||
    saleSituationCode(order) === SYSTEM_SITUATION_CODES.CANCELLED
  );
}

export function saleIsCreditPending(
  order: Pick<SellerOrderDetail, "status" | "situation">,
): boolean {
  return (
    order.status === "PENDING_CREDIT_APPROVAL" ||
    saleSituationCode(order) === SYSTEM_SITUATION_CODES.CREDIT
  );
}

export function saleIsDraft(
  order: Pick<SellerOrderDetail, "status" | "situation">,
): boolean {
  return (
    order.status === "DRAFT" ||
    saleSituationCode(order) === SYSTEM_SITUATION_CODES.DRAFT
  );
}

export function saleStageTone(
  order: Pick<SellerOrderDetail, "status" | "situation">,
  colors: AppColors,
): SaleStageTone {
  if (saleIsCancelled(order)) {
    return {
      bg: colorWithAlpha(colors.danger, 0.13),
      border: colorWithAlpha(colors.danger, 0.36),
      fg: colors.danger,
    };
  }
  if (saleIsCreditPending(order)) {
    return {
      bg: colorWithAlpha(colors.warning, 0.14),
      border: colorWithAlpha(colors.warning, 0.38),
      fg: colors.warning,
    };
  }
  if (saleIsDraft(order)) {
    return {
      bg: colors.surfaceMuted,
      border: colors.border,
      fg: colors.textSecondary,
    };
  }

  switch (saleSituationCode(order)) {
    case SYSTEM_SITUATION_CODES.DELIVERED:
      return {
        bg: colorWithAlpha(colors.success, 0.14),
        border: colorWithAlpha(colors.success, 0.34),
        fg: colors.success,
      };
    case SYSTEM_SITUATION_CODES.SENT:
      return {
        bg: colorWithAlpha(colors.primary, 0.12),
        border: colorWithAlpha(colors.primary, 0.32),
        fg: colors.primary,
      };
    case SYSTEM_SITUATION_CODES.PACKED:
    case SYSTEM_SITUATION_CODES.PICKING:
      return {
        bg: colorWithAlpha(colors.warning, 0.12),
        border: colorWithAlpha(colors.warning, 0.32),
        fg: colors.warning,
      };
    case SYSTEM_SITUATION_CODES.OPEN:
    default:
      return {
        bg: colorWithAlpha(colors.primary, 0.12),
        border: colorWithAlpha(colors.primary, 0.3),
        fg: colors.primary,
      };
  }
}

export function saleStageStepIndex(
  order: Pick<SellerOrderDetail, "status" | "situation">,
): number {
  if (
    saleIsCancelled(order) ||
    saleIsCreditPending(order) ||
    saleIsDraft(order)
  ) {
    return -1;
  }
  const code = saleSituationCode(order);
  return SALE_STAGE_STEPS.findIndex((step) => step.code === code);
}

export function saleStageDescription(index: number): string {
  switch (index) {
    case 0:
      return "Pedido aberto e aguardando separação.";
    case 1:
      return "Itens em separação no estoque.";
    case 2:
      return "Pedido preparado para envio.";
    case 3:
      return "Pedido enviado para o cliente.";
    case 4:
      return "Pedido entregue ao cliente.";
    default:
      return "";
  }
}

export function saleCustomerName(
  customer: SellerOrderDetail["customer"],
): string {
  return (
    customer?.tradeName?.trim() ||
    customer?.name?.trim() ||
    customer?.legalName?.trim() ||
    "Sem cliente"
  );
}

/** Razão social/fantasia adicional quando difere do nome principal. */
export function saleCustomerSubtitle(
  customer: SellerOrderDetail["customer"],
): string | null {
  if (!customer) return null;
  const label = normalize(saleCustomerName(customer));
  const legal = customer.legalName?.trim() ?? "";
  if (legal && normalize(legal) !== label) return legal;
  const trade = customer.tradeName?.trim() ?? "";
  if (trade && normalize(trade) !== label) return trade;
  const name = customer.name?.trim() ?? "";
  if (name && normalize(name) !== label) return name;
  return null;
}

export function saleCustomerDocument(
  customer: SellerOrderDetail["customer"],
): { label: string; value: string } | null {
  if (!customer) return null;
  const raw =
    [customer.cnpj, customer.document, customer.cpf]
      .map((candidate) => candidate?.trim())
      .find((candidate) => Boolean(candidate)) ?? "";
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 14) {
    return { label: "CNPJ", value: formatCnpjMask(digits) };
  }
  if (digits.length === 11) {
    return { label: "CPF", value: formatCpfMask(digits) };
  }
  return { label: "Documento", value: raw || digits };
}

export function saleCustomerCity(
  customer: SellerOrderDetail["customer"],
): string | null {
  const city = customer?.city?.trim() ?? "";
  if (!city) return null;
  const state = customer?.state?.trim().toUpperCase() ?? "";
  return state ? `${city}/${state}` : city;
}

export function saleCustomerAddressLine(
  customer: SellerOrderDetail["customer"],
): string | null {
  const street = customer?.street?.trim() ?? "";
  const number = customer?.number?.trim() ?? "";
  const neighborhood = customer?.neighborhood?.trim() ?? "";
  const streetLine = [street, number].filter(Boolean).join(", ");
  if (streetLine && neighborhood) return `${streetLine} · ${neighborhood}`;
  return streetLine || neighborhood || null;
}

function parseCoordinate(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const parsed = Number(value.trim().replace(",", "."));
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === "object") {
    const decimal = value as {
      toNumber?: () => number;
      toString?: () => string;
    };
    if (typeof decimal.toNumber === "function") {
      const parsed = decimal.toNumber();
      return Number.isFinite(parsed) ? parsed : null;
    }
    if (typeof decimal.toString === "function") {
      const parsed = Number(decimal.toString());
      return Number.isFinite(parsed) ? parsed : null;
    }
  }
  return null;
}

/** Coordenadas válidas do cliente (latitude/longitude são opcionais no cadastro). */
export function saleCustomerCoordinates(
  customer: SellerOrderDetail["customer"],
): { latitude: number; longitude: number } | null {
  const latitude = parseCoordinate(customer?.latitude);
  const longitude = parseCoordinate(customer?.longitude);
  if (latitude == null || longitude == null) return null;
  if (latitude < -90 || latitude > 90) return null;
  if (longitude < -180 || longitude > 180) return null;
  // 0,0 costuma indicar preenchimento acidental no cadastro.
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

export function saleCustomerPhone(
  customer: SellerOrderDetail["customer"],
): string | null {
  const phone = customer?.phone?.trim() ?? "";
  if (!phone) return null;
  return formatBrazilPhoneDigits(phone);
}

export function formatSaleDateTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "—";
  const formatted = date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return formatted.replace(", ", " às ");
}

export function salePaymentName(
  paymentCondition: SellerOrderDetail["paymentCondition"],
): string | null {
  if (!paymentCondition) return null;
  const name = paymentCondition.name?.trim();
  if (name) return name;
  const days = paymentCondition.days ?? 0;
  return days === 0 ? "À vista" : `${days} dias`;
}

export function salePaymentDetail(
  paymentCondition: SellerOrderDetail["paymentCondition"],
): string | null {
  if (!paymentCondition) return null;
  const parts: string[] = [];
  const code = paymentCondition.code?.trim();
  if (code) parts.push(`Cód. ${code}`);

  const name = normalize(paymentCondition.name ?? "");
  const installments = (paymentCondition.installmentDays ?? []).filter(
    (day) => Number.isFinite(day) && day >= 0,
  );

  if (installments.length > 1) {
    parts.push(
      `${installments.length} parcelas em ${installments.join("/")} dias`,
    );
  } else if (installments.length === 1) {
    parts.push(`Parcela em ${installments[0]} dias`);
  } else {
    const days = paymentCondition.days ?? 0;
    if (days === 0 && !name.includes("vista")) {
      parts.push("Pagamento à vista");
    } else if (days > 0 && !name.includes(String(days))) {
      parts.push(`Prazo de ${days} dias`);
    }
  }

  return parts.length > 0 ? parts.join(" · ") : null;
}

export function parseSaleCreditReasons(raw: unknown): SaleCreditReason[] {
  if (!Array.isArray(raw)) return [];
  const out: SaleCreditReason[] = [];
  for (const entry of raw) {
    if (typeof entry === "string") {
      const message = entry.trim();
      if (message) out.push({ message });
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    const row = entry as { code?: unknown; message?: unknown };
    const code =
      typeof row.code === "string" && row.code.trim()
        ? row.code.trim()
        : undefined;
    const message =
      typeof row.message === "string" && row.message.trim()
        ? row.message.trim()
        : undefined;
    if (code || message) out.push({ code, message });
  }
  return out;
}

export function saleTotalUnits(order: Pick<SellerOrderDetail, "items">): number {
  return order.items.reduce(
    (acc, item) => acc + (Number(item.quantity) || 0),
    0,
  );
}
