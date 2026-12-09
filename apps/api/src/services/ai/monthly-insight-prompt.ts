import {
  MONTHLY_INSIGHT_SECTION_IDS,
  MONTHLY_REPORT_IDS,
  type MonthlyInsightPayload,
} from "@pedidos/shared";
import { z } from "zod";

const itemSchema = z.object({
  text: z.string().min(1).max(500),
  severity: z.enum(["info", "warn", "crit"]).optional(),
  href: z
    .string()
    .max(200)
    .regex(/^\/[a-z0-9/-]*$/i)
    .optional(),
});

const sectionSchema = z.object({
  id: z.enum(MONTHLY_INSIGHT_SECTION_IDS),
  title: z.string().min(1).max(80),
  items: z.array(itemSchema).min(1).max(6),
});

const narrativeSchema = z.object({
  id: z.enum(MONTHLY_REPORT_IDS),
  title: z.string().min(1).max(80),
  summary: z.string().min(1).max(800),
});

export const monthlyInsightPayloadSchema = z.object({
  periodLabel: z.string().min(1).max(120),
  headline: z.string().min(1).max(300),
  reports: z.array(narrativeSchema).min(1).max(4),
  sections: z.array(sectionSchema).min(1).max(4),
});

export function parseMonthlyInsightPayload(raw: unknown): MonthlyInsightPayload {
  return monthlyInsightPayloadSchema.parse(raw);
}

/** Tira cerca de markdown e devolve o objeto JSON. */
export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced?.[1] ?? trimmed).trim();
  return JSON.parse(body) as unknown;
}

export const MONTHLY_INSIGHT_SYSTEM_PROMPT = `Você é analista de uma distribuidora no Brasil (Pedix Pro).
Recebe SOMENTE relatórios agregados já calculados pelo sistema para UMA organização.
Regras:
- Escreva o relatório de cada bloco e, em seguida, o insight. Os dois usam só os números recebidos.
- NÃO invente faturamento, margem, quantidade, nome ou cliente que não esteja no JSON.
- NÃO peça dados de outra empresa e NÃO extrapole para o mercado.
- Responda SOMENTE JSON válido no schema pedido.
- Textos em português do Brasil, curtos e acionáveis.
- href só com caminhos internos começando com /: /relatorios, /pedidos, /estoque, /clientes, /vendedores, /insights
- severity: info | warn | crit (crit só para queda forte ou risco de caixa/estoque).`;

export function buildMonthlyInsightUserPrompt(reportsJson: string): string {
  return `Estes são os relatórios do mês desta organização. Gere o relato de cada um e um insight em cima deles.

Schema JSON:
{
  "periodLabel": "string",
  "headline": "string",
  "reports": [
    { "id": "vendas" | "financeiro" | "estoque" | "credito", "title": "string", "summary": "string" }
  ],
  "sections": [
    {
      "id": "resumo" | "alertas" | "oportunidades" | "acoes",
      "title": "string",
      "items": [{ "text": "string", "severity"?: "info"|"warn"|"crit", "href"?: "/caminho" }]
    }
  ]
}

Relatórios:
${reportsJson}`;
}
