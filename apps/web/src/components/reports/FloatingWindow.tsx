import { cn } from "@/lib/utils";
import { Maximize2, Minimize2, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

type Box = { x: number; y: number; w: number; h: number };

const MIN_W = 880;
const MIN_H = 480;

function defaultBox(): Box {
  const w = Math.min(1280, Math.max(MIN_W, window.innerWidth * 0.92));
  const h = Math.min(860, Math.max(MIN_H, window.innerHeight * 0.88));
  return {
    x: Math.max(12, (window.innerWidth - w) / 2),
    y: Math.max(12, (window.innerHeight - h) / 2),
    w,
    h,
  };
}

function clampBox(box: Box): Box {
  const maxW = Math.max(MIN_W, window.innerWidth - 16);
  const maxH = Math.max(MIN_H, window.innerHeight - 16);
  const w = Math.min(Math.max(box.w, MIN_W), maxW);
  const h = Math.min(Math.max(box.h, MIN_H), maxH);
  const x = Math.min(Math.max(box.x, 8), window.innerWidth - 48);
  const y = Math.min(Math.max(box.y, 8), window.innerHeight - 48);
  return { x, y, w, h };
}

export function FloatingWindow(props: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  contentRef?: (el: HTMLDivElement | null) => void;
}) {
  const [box, setBox] = useState<Box>(() =>
    typeof window === "undefined" ? { x: 40, y: 40, w: 960, h: 640 } : defaultBox(),
  );
  const [maximized, setMaximized] = useState(false);
  const drag = useRef<{
    kind: "move" | Edge;
    startX: number;
    startY: number;
    origin: Box;
  } | null>(null);

  useEffect(() => {
    if (!props.open) return;
    setBox(clampBox(defaultBox()));
    setMaximized(false);
  }, [props.open]);

  const onMove = useCallback((e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const o = d.origin;
    if (d.kind === "move") {
      setBox(clampBox({ ...o, x: o.x + dx, y: o.y + dy }));
      return;
    }
    let { x, y, w, h } = o;
    const kind = d.kind;
    if (kind.includes("e")) w = o.w + dx;
    if (kind.includes("s")) h = o.h + dy;
    if (kind.includes("w")) {
      w = o.w - dx;
      x = o.x + dx;
    }
    if (kind.includes("n")) {
      h = o.h - dy;
      y = o.y + dy;
    }
    setBox(clampBox({ x, y, w, h }));
  }, []);

  const onUp = useCallback(() => {
    drag.current = null;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  }, [onMove]);

  function startDrag(kind: "move" | Edge, e: ReactPointerEvent) {
    if (maximized) return;
    e.preventDefault();
    drag.current = {
      kind,
      startX: e.clientX,
      startY: e.clientY,
      origin: box,
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  useEffect(() => {
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [onMove, onUp]);

  if (!props.open) return null;

  const style = maximized
    ? { left: 12, top: 12, width: "calc(100vw - 24px)", height: "calc(100dvh - 24px)" }
    : { left: box.x, top: box.y, width: box.w, height: box.h };

  const edges: Array<{ kind: Edge; className: string }> = [
    { kind: "n", className: "inset-x-2 top-0 h-1.5 cursor-n-resize" },
    { kind: "s", className: "inset-x-2 bottom-0 h-1.5 cursor-s-resize" },
    { kind: "e", className: "inset-y-2 right-0 w-1.5 cursor-e-resize" },
    { kind: "w", className: "inset-y-2 left-0 w-1.5 cursor-w-resize" },
    { kind: "ne", className: "right-0 top-0 h-3 w-3 cursor-ne-resize" },
    { kind: "nw", className: "left-0 top-0 h-3 w-3 cursor-nw-resize" },
    { kind: "se", className: "bottom-0 right-0 h-3 w-3 cursor-se-resize" },
    { kind: "sw", className: "bottom-0 left-0 h-3 w-3 cursor-sw-resize" },
  ];

  return createPortal(
    <div
      role="dialog"
      aria-label={props.title}
      data-slot="dialog-content"
      className="fixed z-[60] flex flex-col overflow-hidden rounded-xl border border-border bg-background shadow-2xl"
      style={{ ...style, position: "fixed" }}
    >
      {!maximized
        ? edges.map((edge) => (
            <div
              key={edge.kind}
              className={cn("absolute z-20", edge.className)}
              onPointerDown={(e) => startDrag(edge.kind, e)}
            />
          ))
        : null}
      <header
        className="flex shrink-0 cursor-move items-center gap-2 border-b border-border bg-muted/60 px-3 py-2"
        onPointerDown={(e) => startDrag("move", e)}
        onDoubleClick={() => setMaximized((v) => !v)}
      >
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
          {props.title}
        </h2>
        <button
          type="button"
          className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label={maximized ? "Restaurar" : "Maximizar"}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setMaximized((v) => !v)}
        >
          {maximized ? (
            <Minimize2 className="size-4" />
          ) : (
            <Maximize2 className="size-4" />
          )}
        </button>
        <button
          type="button"
          className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label="Fechar"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={props.onClose}
        >
          <X className="size-4" />
        </button>
      </header>
      <div
        ref={props.contentRef}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        {props.children}
      </div>
    </div>,
    document.body,
  );
}
