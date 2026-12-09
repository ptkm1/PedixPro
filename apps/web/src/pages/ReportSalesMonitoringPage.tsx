import { useAuth } from "@/auth/AuthContext";
import {
  formatCnpjShort,
  useActiveEstablishment,
} from "@/auth/EstablishmentContext";
import { ReportBreadcrumb } from "@/components/reports/ReportFormKit";
import { FloatingWindow } from "@/components/reports/FloatingWindow";
import { fmtMoney } from "@/components/reports/ReportDataKit";
import { AppSelect } from "@/components/ui/app-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiFetch } from "@/lib/api";
import {
  periodRangeYmd,
  validateCustomPeriod,
  ymdToIsoRange,
} from "@/lib/period-presets";
import { cn } from "@/lib/utils";
import { ORDER_SELLER_FILTER_DIRECT, canRead } from "@pedidos/shared";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Search, Users } from "lucide-react";
import { Fragment, useMemo, useState, type ReactNode } from "react";

type TabId = "sellers" | "suppliers" | "products";
type SortKey =
  | "label"
  | "extra"
  | "orderCount"
  | "customerCount"
  | "productQty"
  | "saleAmount"
  | "cmv"
  | "grossProfit"
  | "marginPct";

type MonitoringRow = {
  id: string;
  label: string;
  extra?: string;
  orderCount: number;
  customerCount: number;
  productQty: number;
  saleAmount: number;
  cmv?: number;
  cmvPct?: number;
  otherVariableExpenses?: number;
  grossProfit?: number;
  marginPct?: number;
};

type SellerRow = MonitoringRow & {
  bySupplier: MonitoringRow[];
  byProduct: MonitoringRow[];
};

type Totals = {
  saleAmount: number;
  orderCount: number;
  productQty: number;
  avgTicket: number;
  positivacao: number;
  discountTotal: number;
  taxTotal: number;
  cmv?: number;
  cmvPct?: number;
  otherVariableExpenses?: number;
  grossProfit?: number;
  marginPct?: number;
  linesMissingCost: number;
};

type Report = {
  period: { from: string; to: string };
  includeProfit: boolean;
  totals: Totals;
  sellers: SellerRow[];
  suppliers: MonitoringRow[];
  products: MonitoringRow[];
};

type Seller = { id: string; user: { name: string } };
type Team = { id: string; name: string };
type Supplier = { id: string; tradeName: string; legalName: string };

function fmtBrl(n: number) {
  return `R$ ${fmtMoney(n)}`;
}

function fmtPct(n: number) {
  return `${n.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

function fmtInt(n: number) {
  return n.toLocaleString("pt-BR");
}

function sortRows(
  rows: MonitoringRow[],
  key: SortKey,
  dir: "asc" | "desc",
): MonitoringRow[] {
  const mul = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = a[key] ?? a.label;
    const bv = b[key] ?? b.label;
    if (typeof av === "string" || typeof bv === "string") {
      return mul * String(av).localeCompare(String(bv), "pt-BR");
    }
    return mul * (Number(av) - Number(bv));
  });
}

function Kpi({
  label,
  value,
  hint,
  negative,
}: {
  label: string;
  value: string;
  hint?: string;
  negative?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-card px-3 py-2">
      <p className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 truncate text-sm font-semibold tabular-nums",
          negative ? "text-destructive" : "text-foreground",
        )}
      >
        {value}
      </p>
      {hint ? (
        <p className="truncate text-[10px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function SortHead(props: {
  label: string;
  k: SortKey;
  sort: { key: SortKey; dir: "asc" | "desc" };
  onSort: (k: SortKey) => void;
  align?: "left" | "right";
}) {
  const active = props.sort.key === props.k;
  return (
    <TableHead
      className={cn(
        "h-9 cursor-pointer select-none whitespace-nowrap px-2 text-xs",
        props.align === "right" && "text-right",
      )}
      onClick={() => props.onSort(props.k)}
    >
      {props.label}
      {active ? (props.sort.dir === "asc" ? " ↑" : " ↓") : ""}
    </TableHead>
  );
}

function FilterField({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </label>
  );
}

function MoneyCell({ n }: { n: number | undefined }) {
  if (n == null) return <TableCell className="px-2 py-1.5 text-right">—</TableCell>;
  return (
    <TableCell
      className={cn(
        "px-2 py-1.5 text-right tabular-nums",
        n < 0 && "text-destructive",
      )}
    >
      {fmtBrl(n)}
    </TableCell>
  );
}

export function SalesMonitoringHost({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [portalEl, setPortalEl] = useState<HTMLDivElement | null>(null);
  return (
    <FloatingWindow
      open={open}
      title="Monitoramento de vendas"
      onClose={onClose}
      contentRef={setPortalEl}
    >
      {open ? <MonitoringBody portalContainer={portalEl} /> : null}
    </FloatingWindow>
  );
}

export function ReportSalesMonitoringPage() {
  const { user } = useAuth();
  const canReports = Boolean(
    user && canRead(user.role, "reports", user.permissions),
  );

  if (!canReports) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Monitoramento de vendas</h1>
        <p className="text-sm text-muted-foreground">
          Você não tem permissão para acessar relatórios.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <ReportBreadcrumb current="Monitoramento de vendas" />
        <h1 className="text-2xl font-semibold text-foreground">
          Monitoramento de vendas
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          A consulta abre em uma janela flutuante e continua visível se você
          mudar de tela. Feche pelo X da janela.
        </p>
      </div>
    </div>
  );
}

function MonitoringBody({
  portalContainer,
}: {
  portalContainer: HTMLElement | null;
}) {
  const month = periodRangeYmd("this_month");
  const [from, setFrom] = useState(month.from);
  const [to, setTo] = useState(month.to);
  const [sellerId, setSellerId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [operation, setOperation] = useState("");
  const [teamId, setTeamId] = useState("");
  const [establishmentIds, setEstablishmentIds] = useState<string[]>([]);
  const [applied, setApplied] = useState({
    from: month.from,
    to: month.to,
    sellerId: "",
    supplierId: "",
    operation: "",
    teamId: "",
    establishmentIds: [] as string[],
  });
  const [tab, setTab] = useState<TabId>("sellers");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "saleAmount",
    dir: "desc",
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const periodError = validateCustomPeriod(from, to);
  const { establishments } = useActiveEstablishment();

  const sellersQ = useQuery({
    queryKey: ["admin", "sellers"],
    queryFn: () => apiFetch<Seller[]>("/admin/sellers"),
  });
  const teamsQ = useQuery({
    queryKey: ["admin", "teams"],
    queryFn: () => apiFetch<Team[]>("/admin/teams"),
  });
  const suppliersQ = useQuery({
    queryKey: ["admin", "suppliers"],
    queryFn: () => apiFetch<Supplier[]>("/admin/suppliers"),
  });

  const queryPath = useMemo(() => {
    const err = validateCustomPeriod(applied.from, applied.to);
    if (err) return null;
    const range = ymdToIsoRange(applied.from, applied.to);
    const q = new URLSearchParams({ from: range.from, to: range.to });
    if (applied.sellerId) q.set("sellerId", applied.sellerId);
    if (applied.supplierId) q.set("supplierId", applied.supplierId);
    if (applied.operation) q.set("operation", applied.operation);
    if (applied.teamId) q.set("teamId", applied.teamId);
    if (applied.establishmentIds.length) {
      q.set("establishmentIds", applied.establishmentIds.join(","));
    }
    return q.toString();
  }, [applied]);

  const reportQ = useQuery({
    queryKey: ["admin", "reports", "sales-monitoring", queryPath],
    queryFn: () =>
      apiFetch<Report>(`/admin/reports/sales-monitoring?${queryPath}`),
    enabled: queryPath != null,
  });

  function consult() {
    if (periodError) return;
    setExpandedId(null);
    setApplied({
      from,
      to,
      sellerId,
      supplierId,
      operation,
      teamId,
      establishmentIds,
    });
  }

  function clearFilters() {
    const m = periodRangeYmd("this_month");
    setFrom(m.from);
    setTo(m.to);
    setSellerId("");
    setSupplierId("");
    setOperation("");
    setTeamId("");
    setEstablishmentIds([]);
    setExpandedId(null);
    setApplied({
      from: m.from,
      to: m.to,
      sellerId: "",
      supplierId: "",
      operation: "",
      teamId: "",
      establishmentIds: [],
    });
  }

  function onSort(k: SortKey) {
    setSort((s) =>
      s.key === k ? { key: k, dir: s.dir === "asc" ? "desc" : "asc" } : { key: k, dir: "desc" },
    );
  }

  const data = reportQ.data;
  const profit = Boolean(data?.includeProfit);
  const t = data?.totals;

  const rows = useMemo(() => {
    if (!data) return [];
    const src =
      tab === "sellers"
        ? data.sellers
        : tab === "suppliers"
          ? data.suppliers
          : data.products;
    return sortRows(src, sort.key, sort.dir);
  }, [data, tab, sort]);

  const estLabel =
    establishmentIds.length === 0
      ? "Todas"
      : establishmentIds.length === 1
        ? formatCnpjShort(
            establishments.find((e) => e.id === establishmentIds[0])?.cnpj,
          )
        : `${establishmentIds.length} empresas`;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3">
      <div className="relative z-10 shrink-0 space-y-2 rounded-lg border border-border bg-card p-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <FilterField label="Período" className="sm:col-span-2">
            <div className="flex min-w-0 items-center gap-1">
              <DatePicker
                value={from}
                onChange={setFrom}
                className="min-w-0 flex-1 px-2"
              />
              <span className="shrink-0 text-xs text-muted-foreground">a</span>
              <DatePicker
                value={to}
                onChange={setTo}
                className="min-w-0 flex-1 px-2"
              />
            </div>
          </FilterField>
          <FilterField label="Vendedor">
            <AppSelect
              value={sellerId}
              onValueChange={setSellerId}
              emptyLabel="Todos"
              options={[
                {
                  value: ORDER_SELLER_FILTER_DIRECT,
                  label: "Venda direta",
                },
                ...(sellersQ.data ?? []).map((s) => ({
                  value: s.id,
                  label: s.user.name,
                })),
              ]}
            />
          </FilterField>
          <FilterField label="Fornecedor">
            <AppSelect
              value={supplierId}
              onValueChange={setSupplierId}
              emptyLabel="Todos"
              options={(suppliersQ.data ?? []).map((s) => ({
                value: s.id,
                label: s.tradeName || s.legalName,
              }))}
            />
          </FilterField>
          <FilterField label="Operação">
            <AppSelect
              value={operation}
              onValueChange={setOperation}
              emptyLabel="Todas"
              options={[{ value: "SALE", label: "Venda" }]}
            />
          </FilterField>
          <FilterField label="Equipe">
            <AppSelect
              value={teamId}
              onValueChange={setTeamId}
              emptyLabel="Todas"
              options={(teamsQ.data ?? []).map((t) => ({
                value: t.id,
                label: t.name,
              }))}
            />
          </FilterField>
          <FilterField label="Empresa / CNPJ">
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 w-full min-w-0 justify-between font-normal"
                >
                  <span className="truncate">{estLabel}</span>
                  <ChevronDown className="size-4 shrink-0 opacity-60" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className="z-[100] w-72 p-2"
                container={portalContainer}
              >
                <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                  <Checkbox
                    checked={establishmentIds.length === 0}
                    onCheckedChange={() => setEstablishmentIds([])}
                  />
                  Todas
                </label>
                {establishments.map((e) => {
                  const checked = establishmentIds.includes(e.id);
                  return (
                    <label
                      key={e.id}
                      className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) => {
                          setEstablishmentIds((ids) => {
                            if (v === true) return [...ids, e.id];
                            return ids.filter((id) => id !== e.id);
                          });
                        }}
                      />
                      <span className="truncate">
                        {e.tradeName || e.legalName} · {formatCnpjShort(e.cnpj)}
                      </span>
                    </label>
                  );
                })}
              </PopoverContent>
            </Popover>
          </FilterField>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {periodError ? (
            <p className="text-xs text-destructive">{periodError}</p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Combine os filtros e consulte. A margem usa o custo da venda
              (ou o cadastro, se o item antigo não tiver custo gravado).
            </p>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
              Limpar filtros
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={Boolean(periodError) || reportQ.isFetching}
              onClick={consult}
            >
              <Search className="size-4" />
              Consultar
            </Button>
          </div>
        </div>
      </div>

      {t ? (
        <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          <Kpi label="Total de vendas" value={fmtBrl(t.saleAmount)} />
          <Kpi label="Pedidos" value={fmtInt(t.orderCount)} />
          <Kpi label="Produtos vendidos" value={fmtInt(t.productQty)} />
          <Kpi label="Ticket médio" value={fmtBrl(t.avgTicket)} />
          <Kpi label="Positivação" value={`${fmtInt(t.positivacao)} clientes`} />
          {profit ? (
            <>
              <Kpi
                label="CMV"
                value={fmtBrl(t.cmv ?? 0)}
                hint={t.cmvPct != null ? fmtPct(t.cmvPct) : undefined}
              />
              <Kpi
                label="Lucro bruto"
                value={fmtBrl(t.grossProfit ?? 0)}
                negative={(t.grossProfit ?? 0) < 0}
              />
              <Kpi
                label="Margem"
                value={fmtPct(t.marginPct ?? 0)}
                negative={(t.marginPct ?? 0) < 0}
              />
            </>
          ) : (
            <>
              <Kpi label="Descontos" value={fmtBrl(t.discountTotal)} />
              <Kpi label="Impostos" value={fmtBrl(t.taxTotal)} />
              <Kpi label="—" value="—" hint="Lucro restrito" />
            </>
          )}
        </div>
      ) : null}

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as TabId);
          setExpandedId(null);
        }}
        className="flex min-h-0 flex-1 flex-col gap-2"
      >
        <TabsList>
          <TabsTrigger value="sellers">
            <Users className="size-3.5" />
            Vendedores
          </TabsTrigger>
          <TabsTrigger value="suppliers">Fornecedores</TabsTrigger>
          <TabsTrigger value="products">Produtos</TabsTrigger>
        </TabsList>

        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border">
          {reportQ.isLoading ? (
            <p className="p-4 text-sm text-muted-foreground">Carregando…</p>
          ) : reportQ.isError ? (
            <p className="p-4 text-sm text-destructive">
              {reportQ.error instanceof Error
                ? reportQ.error.message
                : "Não foi possível carregar o monitoramento."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {tab === "sellers" ? <TableHead className="w-8 px-2" /> : null}
                  <SortHead
                    label={
                      tab === "sellers"
                        ? "Vendedor"
                        : tab === "suppliers"
                          ? "Fornecedor"
                          : "Produto"
                    }
                    k="label"
                    sort={sort}
                    onSort={onSort}
                  />
                  {tab === "sellers" ? (
                    <SortHead label="Equipe" k="extra" sort={sort} onSort={onSort} />
                  ) : null}
                  <SortHead
                    label="Pedidos"
                    k="orderCount"
                    sort={sort}
                    onSort={onSort}
                    align="right"
                  />
                  <SortHead
                    label="Clientes"
                    k="customerCount"
                    sort={sort}
                    onSort={onSort}
                    align="right"
                  />
                  <SortHead
                    label="Produtos"
                    k="productQty"
                    sort={sort}
                    onSort={onSort}
                    align="right"
                  />
                  <SortHead
                    label="Total de vendas"
                    k="saleAmount"
                    sort={sort}
                    onSort={onSort}
                    align="right"
                  />
                  {profit ? (
                    <>
                      <SortHead
                        label="CMV"
                        k="cmv"
                        sort={sort}
                        onSort={onSort}
                        align="right"
                      />
                      <SortHead
                        label="Lucro bruto"
                        k="grossProfit"
                        sort={sort}
                        onSort={onSort}
                        align="right"
                      />
                      <SortHead
                        label="Margem"
                        k="marginPct"
                        sort={sort}
                        onSort={onSort}
                        align="right"
                      />
                    </>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={tab === "sellers" ? (profit ? 10 : 7) : profit ? 8 : 5}
                      className="px-3 py-6 text-center text-sm text-muted-foreground"
                    >
                      Nenhum resultado para os filtros.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => {
                    const seller = row as SellerRow;
                    const open = tab === "sellers" && expandedId === row.id;
                    return (
                      <Fragment key={row.id}>
                        <TableRow
                          className={cn(tab === "sellers" && "cursor-pointer")}
                          onClick={() => {
                            if (tab !== "sellers") return;
                            setExpandedId((id) => (id === row.id ? null : row.id));
                          }}
                        >
                          {tab === "sellers" ? (
                            <TableCell className="px-2 py-1.5">
                              {open ? (
                                <ChevronDown className="size-4 text-muted-foreground" />
                              ) : (
                                <ChevronRight className="size-4 text-muted-foreground" />
                              )}
                            </TableCell>
                          ) : null}
                          <TableCell className="px-2 py-1.5 font-medium">
                            {row.label}
                          </TableCell>
                          {tab === "sellers" ? (
                            <TableCell className="px-2 py-1.5 text-muted-foreground">
                              {row.extra ?? "—"}
                            </TableCell>
                          ) : null}
                          <TableCell className="px-2 py-1.5 text-right tabular-nums">
                            {fmtInt(row.orderCount)}
                          </TableCell>
                          <TableCell className="px-2 py-1.5 text-right tabular-nums">
                            {fmtInt(row.customerCount)}
                          </TableCell>
                          <TableCell className="px-2 py-1.5 text-right tabular-nums">
                            {fmtInt(row.productQty)}
                          </TableCell>
                          <MoneyCell n={row.saleAmount} />
                          {profit ? (
                            <>
                              <MoneyCell n={row.cmv} />
                              <MoneyCell n={row.grossProfit} />
                              <TableCell
                                className={cn(
                                  "px-2 py-1.5 text-right tabular-nums",
                                  (row.marginPct ?? 0) < 0 && "text-destructive",
                                )}
                              >
                                {row.marginPct != null ? fmtPct(row.marginPct) : "—"}
                              </TableCell>
                            </>
                          ) : null}
                        </TableRow>
                        {open ? (
                          <TableRow key={`${row.id}-detail`}>
                            <TableCell
                              colSpan={profit ? 10 : 7}
                              className="bg-muted/40 px-4 py-3"
                            >
                              <SellerDetail seller={seller} profit={profit} />
                            </TableCell>
                          </TableRow>
                        ) : null}
                      </Fragment>
                    );
                  })
                )}
              </TableBody>
              {t ? (
                <TableFooter>
                  <TableRow>
                    {tab === "sellers" ? <TableCell /> : null}
                    <TableCell className="px-2 py-1.5 font-medium">Total</TableCell>
                    {tab === "sellers" ? <TableCell /> : null}
                    <TableCell className="px-2 py-1.5 text-right tabular-nums">
                      {fmtInt(t.orderCount)}
                    </TableCell>
                    <TableCell className="px-2 py-1.5 text-right tabular-nums">
                      {fmtInt(t.positivacao)}
                    </TableCell>
                    <TableCell className="px-2 py-1.5 text-right tabular-nums">
                      {fmtInt(t.productQty)}
                    </TableCell>
                    <MoneyCell n={t.saleAmount} />
                    {profit ? (
                      <>
                        <MoneyCell n={t.cmv} />
                        <MoneyCell n={t.grossProfit} />
                        <TableCell className="px-2 py-1.5 text-right tabular-nums">
                          {t.marginPct != null ? fmtPct(t.marginPct) : "—"}
                        </TableCell>
                      </>
                    ) : null}
                  </TableRow>
                </TableFooter>
              ) : null}
            </Table>
          )}
        </div>
      </Tabs>

      {t ? (
        <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-border pt-2 sm:grid-cols-3 lg:grid-cols-6">
          <Kpi label="Descontos" value={fmtBrl(t.discountTotal)} />
          <Kpi label="Impostos" value={fmtBrl(t.taxTotal)} />
          {profit ? (
            <>
              <Kpi
                label="CMV %"
                value={fmtPct(t.cmvPct ?? 0)}
                hint={fmtBrl(t.cmv ?? 0)}
              />
              <Kpi
                label="Outras desp. variáveis"
                value={fmtBrl(t.otherVariableExpenses ?? 0)}
                hint="Comissões"
              />
              <Kpi
                label="Lucro bruto"
                value={fmtBrl(t.grossProfit ?? 0)}
                negative={(t.grossProfit ?? 0) < 0}
              />
              <Kpi
                label="Margem de lucro"
                value={fmtPct(t.marginPct ?? 0)}
                negative={(t.marginPct ?? 0) < 0}
              />
            </>
          ) : (
            <p className="col-span-2 self-center text-xs text-muted-foreground sm:col-span-3">
              CMV, despesas variáveis e lucro exigem a permissão de percentual de
              lucro.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function SellerDetail({
  seller,
  profit,
}: {
  seller: SellerRow;
  profit: boolean;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <MiniTable title="Por fornecedor" rows={seller.bySupplier} profit={profit} />
      <MiniTable title="Por produto" rows={seller.byProduct} profit={profit} />
    </div>
  );
}

function MiniTable({
  title,
  rows,
  profit,
}: {
  title: string;
  rows: MonitoringRow[];
  profit: boolean;
}) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <div className="overflow-auto rounded-md border border-border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="h-8 px-2 text-xs">Nome</TableHead>
              <TableHead className="h-8 px-2 text-right text-xs">Vendas</TableHead>
              {profit ? (
                <>
                  <TableHead className="h-8 px-2 text-right text-xs">CMV</TableHead>
                  <TableHead className="h-8 px-2 text-right text-xs">
                    Lucro
                  </TableHead>
                </>
              ) : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={profit ? 4 : 2}
                  className="px-2 py-3 text-xs text-muted-foreground"
                >
                  Sem detalhe.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="px-2 py-1 text-xs">{r.label}</TableCell>
                  <TableCell className="px-2 py-1 text-right text-xs tabular-nums">
                    {fmtBrl(r.saleAmount)}
                  </TableCell>
                  {profit ? (
                    <>
                      <TableCell className="px-2 py-1 text-right text-xs tabular-nums">
                        {fmtBrl(r.cmv ?? 0)}
                      </TableCell>
                      <TableCell className="px-2 py-1 text-right text-xs tabular-nums">
                        {fmtBrl(r.grossProfit ?? 0)}
                      </TableCell>
                    </>
                  ) : null}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
