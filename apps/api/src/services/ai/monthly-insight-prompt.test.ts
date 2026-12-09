import { describe, expect, it } from "vitest";
import {
  extractJsonObject,
  parseMonthlyInsightPayload,
} from "./monthly-insight-prompt.js";

const payload = {
  periodLabel: "novembro de 2026",
  headline: "Vendas estáveis e crédito vencido pede cobrança.",
  reports: [
    { id: "vendas", title: "Vendas", summary: "2 pedidos somaram R$ 100." },
    { id: "financeiro", title: "Financeiro", summary: "Lucro final de R$ 40." },
  ],
  sections: [
    {
      id: "resumo",
      title: "Resumo",
      items: [{ text: "O mês fechou com 2 pedidos.", severity: "info" }],
    },
    {
      id: "alertas",
      title: "Alertas",
      items: [{ text: "Há saldo vencido.", severity: "warn", href: "/clientes" }],
    },
  ],
};

describe("parse do insight mensal", () => {
  it("aceita JSON cercado por markdown", () => {
    const raw = "```json\n" + JSON.stringify(payload) + "\n```";
    expect(parseMonthlyInsightPayload(extractJsonObject(raw)).headline).toBe(
      payload.headline,
    );
  });

  it("recusa caminho externo e texto vazio", () => {
    expect(() =>
      parseMonthlyInsightPayload({
        ...payload,
        sections: [
          {
            id: "acoes",
            title: "Ações",
            items: [{ text: "Abrir", href: "https://evil.example" }],
          },
        ],
      }),
    ).toThrow();
    expect(() =>
      parseMonthlyInsightPayload({ ...payload, headline: "" }),
    ).toThrow();
  });
});
