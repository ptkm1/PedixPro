import * as Location from "expo-location";
import { PRIVACY_LINKS } from "./privacy-preferences";

export type LocationDisclosurePurpose =
  | "foreground_map"
  | "foreground_customer"
  | "background_tracking";

/** Texto da declaração em destaque. O botão de consentimento é sempre explícito. */
export type LocationDisclosureCopy = {
  title: string;
  collected: string;
  reason: string;
  confirmLabel: string;
};

/**
 * Resolve `true` quando o usuário toca em concordar.
 * A declaração permanece na tela até `dismiss()` — o prompt do sistema
 * abre por cima dela, nunca por cima do mapa.
 * Resolve `false` (e esconde a declaração) se o usuário recusa.
 */
export type LocationConfirmFn = (
  copy: LocationDisclosureCopy,
) => Promise<boolean>;

export type LocationConsent = {
  confirm: LocationConfirmFn;
  dismiss: () => void;
};

const DISCLOSURES: Record<LocationDisclosurePurpose, LocationDisclosureCopy> = {
  foreground_map: {
    title: "O PedixPro coleta sua localização",
    collected:
      "A localização precisa deste aparelho (GPS), enquanto o app estiver em uso.",
    reason:
      "Para mostrar a sua posição no mapa de rota, listar clientes próximos e registrar o check-in de visitas. Os dados servem só à operação comercial da sua organização e não são vendidos.",
    confirmLabel: "Concordo",
  },
  foreground_customer: {
    title: "O PedixPro coleta sua localização",
    collected:
      "A localização precisa deste aparelho (GPS), uma única vez, neste cadastro.",
    reason:
      "Para gravar as coordenadas do endereço do cliente. Não coletamos localização em segundo plano neste fluxo. Os dados ficam no cadastro da sua organização e não são vendidos.",
    confirmLabel: "Concordo",
  },
  background_tracking: {
    title: "O PedixPro coleta sua localização",
    collected:
      "A localização precisa deste aparelho (GPS) durante o uso do app e também em segundo plano.",
    reason:
      "Para a gestão da sua organização acompanhar rotas e visitas de trabalho. A coleta pode continuar mesmo com o app fechado ou sem uso, até você desativar o rastreamento. Os dados não são vendidos.",
    confirmLabel: "Concordo",
  },
};

/**
 * Declaração própria, imediatamente antes do prompt de localização
 * em segundo plano ("Permitir o tempo todo").
 */
const BACKGROUND_RUNTIME_DISCLOSURE: LocationDisclosureCopy = {
  title: "Localização com o app fechado",
  collected:
    "A localização precisa deste aparelho continua sendo coletada mesmo quando o PedixPro está fechado ou não está em uso.",
  reason:
    "Para o rastreamento de rota não parar no meio da jornada. As coordenadas são enviadas à gestão da sua organização até você desativar o rastreamento. Em seguida, o sistema pede a permissão de localização em segundo plano.",
  confirmLabel: "Concordo",
};

export type LocationPermissionResult = {
  granted: boolean;
  foreground: Location.PermissionStatus;
  background?: Location.PermissionStatus;
  /** Usuário recusou a declaração no app (não chegou ao prompt do sistema). */
  declinedDisclosure?: boolean;
};

export const LOCATION_PRIVACY_POLICY_URL = PRIVACY_LINKS.privacyPolicy;

/**
 * Sai do evento de toque antes do prompt do sistema.
 * A declaração continua montada; só não pode ser no mesmo frame do botão,
 * senão o Android às vezes engole o diálogo de permissão.
 */
function waitForTouchToFinish(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      setTimeout(resolve, 80);
    });
  });
}

async function promptAfterDisclosure(
  consent: LocationConsent,
  copy: LocationDisclosureCopy,
  request: () => Promise<Location.PermissionStatus>,
): Promise<
  | { accepted: false }
  | { accepted: true; status: Location.PermissionStatus }
> {
  const accepted = await consent.confirm(copy);
  if (!accepted) return { accepted: false };
  try {
    await waitForTouchToFinish();
    const status = await request();
    return { accepted: true, status };
  } finally {
    consent.dismiss();
  }
}

/**
 * Único ponto que chama requestForeground/BackgroundPermissions.
 * Ordem obrigatória (Play — prominent disclosure):
 * 1) declaração em destaque no app
 * 2) toque em Concordo
 * 3) só então o prompt do sistema, ainda com a declaração por baixo
 * Sem o concordar, nenhuma chamada de permissão.
 */
export async function requestLocationPermissions(input: {
  purpose: LocationDisclosurePurpose;
  consent: LocationConsent;
}): Promise<LocationPermissionResult> {
  const fgCurrent = await Location.getForegroundPermissionsAsync();
  const needsBackground = input.purpose === "background_tracking";

  const bgCurrent = needsBackground
    ? await Location.getBackgroundPermissionsAsync()
    : null;

  const fgOk = fgCurrent.status === Location.PermissionStatus.GRANTED;
  const bgOk =
    !needsBackground ||
    bgCurrent?.status === Location.PermissionStatus.GRANTED;

  if (fgOk && bgOk) {
    return {
      granted: true,
      foreground: fgCurrent.status,
      background: bgCurrent?.status,
    };
  }

  let foreground = fgCurrent.status;
  if (foreground !== Location.PermissionStatus.GRANTED) {
    const prompted = await promptAfterDisclosure(
      input.consent,
      DISCLOSURES[input.purpose],
      async () => {
        const req = await Location.requestForegroundPermissionsAsync();
        return req.status;
      },
    );
    if (!prompted.accepted) {
      return {
        granted: false,
        foreground,
        background: bgCurrent?.status,
        declinedDisclosure: true,
      };
    }
    foreground = prompted.status;
  }

  if (foreground !== Location.PermissionStatus.GRANTED) {
    return { granted: false, foreground };
  }

  if (!needsBackground) {
    return { granted: true, foreground };
  }

  let background = bgCurrent?.status ?? Location.PermissionStatus.UNDETERMINED;
  if (background === Location.PermissionStatus.GRANTED) {
    return { granted: true, foreground, background };
  }

  const promptedBg = await promptAfterDisclosure(
    input.consent,
    BACKGROUND_RUNTIME_DISCLOSURE,
    async () => {
      const req = await Location.requestBackgroundPermissionsAsync();
      return req.status;
    },
  );
  if (!promptedBg.accepted) {
    return {
      granted: false,
      foreground,
      background,
      declinedDisclosure: true,
    };
  }
  background = promptedBg.status;

  return {
    granted: background === Location.PermissionStatus.GRANTED,
    foreground,
    background,
  };
}

/** Só lê o status atual — nunca chama request*Permissions. */
export async function getForegroundLocationIfGranted(): Promise<{
  status: Location.PermissionStatus;
  coords: { latitude: number; longitude: number } | null;
}> {
  const { status } = await Location.getForegroundPermissionsAsync();
  if (status !== Location.PermissionStatus.GRANTED) {
    return { status, coords: null };
  }
  const pos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  return {
    status,
    coords: {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
    },
  };
}
