import { FormField, FormGrid, FormSection } from "@/components/forms";
import { SettingsDetailShell } from "@/components/settings/SettingsDetailShell";
import { AppSelect } from "@/components/ui/app-select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  useAdminSystemSettings,
  type OrderPrintFormat,
} from "@/hooks/useAdminSystemSettings";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/auth/AuthContext";

export function OrderPrintSettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const { settings, isLoading, patch } = useAdminSystemSettings(Boolean(isAdmin));

  if (!user) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/configuracoes" replace />;

  const enabled = settings?.printOrderOnRelease ?? false;
  const format = (settings?.printOrderOnReleaseFormat ?? "A4") as OrderPrintFormat;
  const busy = isLoading || patch.isPending || settings === undefined;

  return (
    <SettingsDetailShell
      title="Impressão de pedidos"
      description="Ao liberar um pedido, o Pedix abre o diálogo de impressão do navegador. A pessoa confirma na impressora."
    >
      <FormSection
        title="Liberação de pedidos"
        description="Vale para a tela Liberação de Pedidos desta empresa."
      >
        <FormGrid cols={2}>
          <label className="flex max-w-xl cursor-pointer items-start gap-3 text-sm text-foreground sm:col-span-2">
            <Checkbox
              className="mt-0.5"
              checked={enabled}
              disabled={busy}
              onCheckedChange={(v) =>
                patch.mutate({ printOrderOnRelease: v === true })
              }
            />
            <span>
              <span className="font-medium">
                Imprimir automaticamente ao liberar
              </span>
              <span className="mt-0.5 block text-muted-foreground">
                Depois de Liberar, abre a telinha de impressão do Chrome. Sem
                este item marcado, a liberação não imprime.
              </span>
            </span>
          </label>
          <FormField
            label="Formato"
            htmlFor="print-order-format"
            className="sm:col-span-2 max-w-xl"
            hint={
              format === "MM80"
                ? "Cupom térmico 80mm (mesma impressão da lista de pedidos)."
                : "PDF A4 do pedido (mesma impressão da lista de pedidos)."
            }
          >
            <AppSelect
              id="print-order-format"
              value={format}
              disabled={busy || !enabled}
              options={[
                { value: "A4", label: "A4" },
                { value: "MM80", label: "Cupom 80mm" },
              ]}
              onValueChange={(v) =>
                patch.mutate({
                  printOrderOnReleaseFormat: v as OrderPrintFormat,
                })
              }
            />
          </FormField>
        </FormGrid>
      </FormSection>
      {patch.isError ? (
        <p className="text-sm text-destructive">
          {(patch.error as Error).message || "Não foi possível salvar."}
        </p>
      ) : null}
    </SettingsDetailShell>
  );
}
