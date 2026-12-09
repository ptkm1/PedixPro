import { useAuth } from "@/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { notifyError, notifySuccess } from "@/lib/app-notifications";
import { apiFetch } from "@/lib/api";
import { getErrorMessage } from "@/lib/api-error";
import { isWebAdmin } from "@/lib/staff";
import { cn } from "@/lib/utils";
import type { MonthlyInsightStatus } from "@pedidos/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Lightbulb,
  ListChecks,
  Loader2,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

const SECTION_ICON: Record<string, typeof Sparkles> = {
  resumo: Sparkles,
  alertas: AlertTriangle,
  oportunidades: Lightbulb,
  acoes: ListChecks,
};

function civilMonth(now = new Date()): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
  };
}

function previousMonthKey(now = new Date()): string {
  const { year, month } = civilMonth(now);
  if (month === 1) return `${year - 1}-12`;
  return `${year}-${String(month - 1).padStart(2, "0")}`;
}

function currentMonthKey(now = new Date()): string {
  const { year, month } = civilMonth(now);
  return `${year}-${String(month).padStart(2, "0")}`;
}

function brl(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function MonthlyInsightPage() {
  const { user } = useAuth();
  const admin = isWebAdmin(user?.role);
  const qc = useQueryClient();
  const [periodKey, setPeriodKey] = useState(previousMonthKey);

  const statusQ = useQuery({
    queryKey: ["monthly-insight", periodKey],
    queryFn: () =>
      apiFetch<MonthlyInsightStatus>(
        `/admin/ai/monthly-insights/status?periodKey=${periodKey}`,
      ),
    enabled: admin && /^\d{4}-\d{2}$/.test(periodKey),
  });

  const generate = useMutation({
    mutationFn: () =>
      apiFetch<{ latest: MonthlyInsightStatus["latest"] }>(
        "/admin/ai/monthly-insights/generate",
        {
          method: "POST",
          body: JSON.stringify({ periodKey }),
        },
      ),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["monthly-insight", periodKey] });
      notifySuccess("Insight do mês gerado.");
    },
    onError: (err) => notifyError(getErrorMessage(err), "Falha ao gerar"),
  });

  const maxMonth = useMemo(() => currentMonthKey(), []);

  if (!admin) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Insight mensal</h1>
        <p className="text-sm text-muted-foreground">
          Apenas administradores podem pedir o insight da organização.
        </p>
      </div>
    );
  }

  const status = statusQ.data;
  const latest = status?.latest;
  const reports = latest?.reports;

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <nav className="text-sm text-muted-foreground">
          <Link to="/relatorios" className="hover:text-foreground">
            Relatórios
          </Link>
          <span className="mx-1.5">›</span>
          <span className="text-foreground">Insight mensal</span>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-foreground">
              Insight mensal
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              O Pedix monta os relatórios desta organização e a IA escreve o
              insight em cima desses números. O fechamento do mês também roda
              sozinho no dia 1.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              aria-label="Mês do insight"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={periodKey}
              max={maxMonth}
              onChange={(event) => setPeriodKey(event.target.value)}
            />
            <Button
              type="button"
              disabled={!status?.canGenerate || generate.isPending}
              onClick={() => generate.mutate()}
            >
              {generate.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Gerando…
                </>
              ) : (
                <>
                  <Sparkles className="size-4" />
                  Gerar insight
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {statusQ.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : statusQ.isError ? (
        <p className="text-sm text-destructive">
          {getErrorMessage(statusQ.error)}
        </p>
      ) : status ? (
        <div className="space-y-6">
          <div className="surface-card space-y-1 p-4">
            <p className="text-sm font-medium">{status.periodLabel}</p>
            <p className="text-xs text-muted-foreground">
              {status.reason
                ? status.reason
                : "Pronto para gerar com os dados desta organização."}
            </p>
            <p className="text-xs text-muted-foreground">
              Uso neste mês: {status.usageThisMonth}/{status.maxPerMonth}
              {status.cooldownMinutes > 0
                ? ` · intervalo mínimo ${status.cooldownMinutes} min`
                : ""}
            </p>
          </div>

          {!status.planAllowed ? (
            <div className="rounded-md border border-amber-200 bg-amber-50/60 p-4 text-sm text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-100">
              Seu plano atual não inclui o insight mensal. É preciso o plano
              que libera <code>reports_ai</code>.
            </div>
          ) : null}

          {!status.configured ? (
            <div className="rounded-md border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
              A API ainda não tem GROQ_API_KEY. A chave fica só no servidor.
            </div>
          ) : null}

          {latest && reports ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                  {latest.insight.periodLabel} ·{" "}
                  {latest.source === "cron"
                    ? "gerado no fechamento do mês"
                    : "pedido na tela"}{" "}
                  em {new Date(latest.generatedAt).toLocaleString("pt-BR")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {latest.totalTokens} tokens
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <article className="surface-card space-y-1 p-4">
                  <h2 className="text-sm font-semibold">Vendas</h2>
                  <p className="text-lg font-semibold">
                    {brl(reports.sales.totalAmount)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {reports.sales.orderCount} pedidos · ticket{" "}
                    {brl(reports.sales.avgTicket)}
                  </p>
                </article>
                <article className="surface-card space-y-1 p-4">
                  <h2 className="text-sm font-semibold">Resultado</h2>
                  <p className="text-lg font-semibold">
                    {brl(reports.financial.profit)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Margem {reports.financial.marginPct.toFixed(1)}% ·
                    faturamento {brl(reports.financial.revenue)}
                  </p>
                </article>
                <article className="surface-card space-y-1 p-4">
                  <h2 className="text-sm font-semibold">Estoque</h2>
                  <p className="text-lg font-semibold">
                    {reports.stock.belowMinCount}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    abaixo do mínimo · {reports.stock.stagnantWithStockCount}{" "}
                    parados
                  </p>
                </article>
                <article className="surface-card space-y-1 p-4">
                  <h2 className="text-sm font-semibold">Crédito</h2>
                  <p className="text-lg font-semibold">
                    {brl(reports.credit.openBalance)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    em aberto · {reports.credit.overLimitCustomers} acima do
                    limite
                  </p>
                </article>
              </div>

              <p className="text-sm text-foreground">{latest.insight.headline}</p>

              <div className="grid gap-4 md:grid-cols-2">
                {latest.insight.reports.map((report) => (
                  <article key={report.id} className="surface-card space-y-2 p-4">
                    <h2 className="text-sm font-semibold">{report.title}</h2>
                    <p className="text-sm text-muted-foreground">
                      {report.summary}
                    </p>
                  </article>
                ))}
                {latest.insight.sections.map((section) => {
                  const Icon = SECTION_ICON[section.id] ?? Sparkles;
                  return (
                    <article
                      key={section.id}
                      className="surface-card space-y-3 p-4"
                    >
                      <div className="flex items-center gap-2">
                        <Icon className="size-4 text-primary" />
                        <h2 className="text-sm font-semibold">{section.title}</h2>
                      </div>
                      <ul className="space-y-2">
                        {section.items.map((item, index) => (
                          <li
                            key={`${section.id}-${index}`}
                            className={cn(
                              "text-sm text-foreground",
                              item.severity === "crit" && "text-destructive",
                              item.severity === "warn" &&
                                "text-amber-700 dark:text-amber-200",
                            )}
                          >
                            {item.href ? (
                              <Link
                                to={item.href}
                                className="underline-offset-2 hover:underline"
                              >
                                {item.text}
                              </Link>
                            ) : (
                              item.text
                            )}
                          </li>
                        ))}
                      </ul>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="surface-card p-6 text-sm text-muted-foreground">
              Nenhum insight para {status.periodLabel}. Clique em{" "}
              <strong>Gerar insight</strong> para montar os relatórios deste
              mês e pedir a leitura da IA.
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
