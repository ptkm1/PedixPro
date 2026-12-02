import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import { SalesMonitoringHost } from "@/pages/ReportSalesMonitoringPage";

type SalesMonitoringContextValue = {
  isOpen: boolean;
  openWindow: () => void;
  closeWindow: () => void;
};

const SalesMonitoringContext =
  createContext<SalesMonitoringContextValue | null>(null);

export function SalesMonitoringProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const openWindow = useCallback(() => setIsOpen(true), []);
  const closeWindow = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    if (location.pathname.startsWith("/relatorios/vendas/monitoramento")) {
      setIsOpen(true);
    }
  }, [location.pathname]);
  const value = useMemo(
    () => ({ isOpen, openWindow, closeWindow }),
    [isOpen, openWindow, closeWindow],
  );

  return (
    <SalesMonitoringContext.Provider value={value}>
      {children}
      <SalesMonitoringHost open={isOpen} onClose={closeWindow} />
    </SalesMonitoringContext.Provider>
  );
}

export function useSalesMonitoring() {
  const ctx = useContext(SalesMonitoringContext);
  if (!ctx) {
    throw new Error("useSalesMonitoring precisa do SalesMonitoringProvider");
  }
  return ctx;
}
