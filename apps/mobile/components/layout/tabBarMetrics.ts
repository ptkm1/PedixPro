/** Altura da cápsula (ícone + label). */
export const TAB_BAR_HEIGHT = 64;
/** Margem lateral da tab flutuante. */
export const TAB_SIDE_MARGIN = 16;
/** Folga entre a tab e a safe area / borda inferior. */
export const TAB_BOTTOM_GAP = 10;
/** Espaço entre o topo da tab e o FAB "Nova venda". */
export const TAB_FAB_GAP = 12;
export const TAB_FAB_HEIGHT = 54;

/** Inset inferior alto (home indicator ou navegação de 3 botões). */
const TAB_SCROLL_INSET_ALLOWANCE = 48;
const TAB_SCROLL_CLEARANCE = 16;

export function tabBarBottomOffset(bottomInset: number) {
  return Math.max(bottomInset, 8) + TAB_BOTTOM_GAP;
}

/**
 * Folga inferior das listas nas abas.
 * Cobre a tab flutuante e o FAB, inclusive com home indicator.
 */
export const MOBILE_TAB_SCROLL_BOTTOM =
  tabBarBottomOffset(TAB_SCROLL_INSET_ALLOWANCE) +
  TAB_BAR_HEIGHT +
  TAB_FAB_GAP +
  TAB_FAB_HEIGHT +
  TAB_SCROLL_CLEARANCE;
