import { LocationDisclosureScreen } from "@/components/molecules/LocationDisclosure/LocationDisclosureScreen";
import type { LocationDisclosureCopy } from "@/lib/location-disclosure";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { BackHandler, StyleSheet, View } from "react-native";

type LocationDisclosureContextValue = {
  confirm: (copy: LocationDisclosureCopy) => Promise<boolean>;
  /** Esconde a declaração depois que o prompt do sistema terminou. */
  dismiss: () => void;
};

const LocationDisclosureContext =
  createContext<LocationDisclosureContextValue | null>(null);

type ResolveFn = (accepted: boolean) => void;

export function LocationDisclosureProvider({ children }: { children: ReactNode }) {
  const [copy, setCopy] = useState<LocationDisclosureCopy | null>(null);
  const [busy, setBusy] = useState(false);
  const resolveRef = useRef<ResolveFn | null>(null);
  /** Depois do Concordo a tela fica até o prompt do sistema acabar. */
  const agreedRef = useRef(false);

  const dismiss = useCallback(() => {
    agreedRef.current = false;
    resolveRef.current = null;
    setCopy(null);
    setBusy(false);
  }, []);

  const decline = useCallback(() => {
    if (agreedRef.current || !resolveRef.current) return;
    const resolve = resolveRef.current;
    resolveRef.current = null;
    setCopy(null);
    setBusy(false);
    resolve(false);
  }, []);

  const agree = useCallback(() => {
    if (agreedRef.current || !resolveRef.current) return;
    const resolve = resolveRef.current;
    resolveRef.current = null;
    agreedRef.current = true;
    // A tela continua visível: o diálogo do sistema abre por cima dela,
    // não por cima do mapa. `dismiss()` só corre depois do prompt.
    setBusy(true);
    resolve(true);
  }, []);

  const confirm = useCallback((next: LocationDisclosureCopy) => {
    return new Promise<boolean>((resolve) => {
      agreedRef.current = false;
      resolveRef.current = resolve;
      setBusy(false);
      setCopy(next);
    });
  }, []);

  useEffect(() => {
    if (!copy || busy) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      decline();
      return true;
    });
    return () => sub.remove();
  }, [busy, copy, decline]);

  const value = useMemo(
    () => ({ confirm, dismiss }),
    [confirm, dismiss],
  );

  return (
    <LocationDisclosureContext.Provider value={value}>
      <View style={styles.root}>
        {children}
        {copy ? (
          <View style={styles.overlay} pointerEvents="auto">
            <LocationDisclosureScreen
              title={copy.title}
              collected={copy.collected}
              reason={copy.reason}
              confirmLabel={copy.confirmLabel}
              busy={busy}
              onAgree={agree}
              onDecline={decline}
            />
          </View>
        ) : null}
      </View>
    </LocationDisclosureContext.Provider>
  );
}

export function useLocationDisclosure(): LocationDisclosureContextValue {
  const ctx = useContext(LocationDisclosureContext);
  if (!ctx) {
    throw new Error(
      "useLocationDisclosure deve ser usado dentro de LocationDisclosureProvider",
    );
  }
  return ctx;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
    elevation: 1000,
  },
});
