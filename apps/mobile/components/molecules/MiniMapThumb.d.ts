/**
 * Resolução tipada para `@/components/molecules/MiniMapThumb`.
 *
 * Em runtime o Metro escolhe `MiniMapThumb.native.tsx` (iOS/Android) ou
 * `MiniMapThumb.web.tsx` (web). Esta declaração existe apenas para o
 * TypeScript, que não considera as extensões de plataforma — mesmo padrão
 * de `RoutePlanMap.d.ts`.
 */
export type { MiniMapThumbProps } from "./MiniMapThumb/MiniMapThumb.types";

import type { ComponentType } from "react";
import type { MiniMapThumbProps } from "./MiniMapThumb/MiniMapThumb.types";

export declare const MiniMapThumb: ComponentType<MiniMapThumbProps>;
