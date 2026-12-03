"use client";

import { ChevronLeft, ChevronRight, CircleHelp, X } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Mascot, type MascotPose } from "@/components/mascot";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type TourStep = {
  /** Valor do atributo data-tour do elemento destacado. Sem alvo, a caixa aparece no centro. */
  target?: string;
  title: string;
  text: string;
  pose?: MascotPose;
};

const PAD = 8; // folga do destaque em volta do elemento
const GAP = 12; // distância entre o destaque e a caixa
const MARGIN = 12; // distância mínima das bordas da tela
const BOX_WIDTH = 380;

type Rect = { top: number; left: number; width: number; height: number };

const subscribeNothing = () => () => {};

/** Elemento do passo, se estiver visível (ex.: o contêiner dos banners fica vazio e oculto sem banner no ar). */
function findTarget(step: TourStep): HTMLElement | null {
  if (!step.target) return null;
  const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
  if (!el) return null;
  const { width, height } = el.getBoundingClientRect();
  return width > 0 && height > 0 ? el : null;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Área do destaque (com folga), em coordenadas da janela. */
function highlightRect(el: HTMLElement): Rect {
  const r = el.getBoundingClientRect();
  return { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
}

/** Posição da caixa: abaixo do destaque, acima, ou presa ao pé da tela se não couber. */
function boxPosition(rect: Rect | null, boxHeight: number): React.CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(BOX_WIDTH, vw - MARGIN * 2);
  if (!rect) return { width, left: (vw - width) / 2, top: Math.max(MARGIN, (vh - boxHeight) / 2) };

  const left = Math.min(Math.max(rect.left + rect.width / 2 - width / 2, MARGIN), vw - width - MARGIN);
  const below = rect.top + rect.height + GAP;
  if (below + boxHeight <= vh - MARGIN) return { width, left, top: below };
  const above = rect.top - GAP - boxHeight;
  if (above >= MARGIN) return { width, left, top: above };
  return { width, left, top: vh - boxHeight - MARGIN };
}

/**
 * Botão "Como usar o site" e o passo a passo: destaca cada elemento marcado com data-tour,
 * escurece o resto e mostra o mascote numa caixa com Anterior / Próximo / Finalizar.
 * Passos cujo elemento não está na página (ex.: sem banners) são pulados.
 * Ao terminar, a página volta à posição de rolagem e ao foco de antes.
 */
export function SiteTour({
  steps,
  compact = false,
  className,
}: {
  steps: TourStep[];
  /** No celular, mostra só o ícone (para caber no cabeçalho). */
  compact?: boolean;
  className?: string;
}) {
  const [active, setActive] = useState<TourStep[] | null>(null);
  const [index, setIndex] = useState(0);
  // Destaque medido para um passo; vale só enquanto esse passo está na tela.
  const [measured, setMeasured] = useState<{ step: TourStep; rect: Rect } | null>(null);
  const [boxHeight, setBoxHeight] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const startScroll = useRef(0);
  const titleId = useId();
  const textId = useId();
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);

  const step = active?.[index];
  const last = active ? index === active.length - 1 : false;
  const rect = measured && measured.step === step ? measured.rect : null;

  const start = () => {
    const available = steps.filter((s) => !s.target || findTarget(s));
    if (available.length === 0) return;
    startScroll.current = window.scrollY;
    setIndex(0);
    setActive(available);
  };

  const finish = useCallback(() => {
    setActive(null);
    setMeasured(null);
    window.scrollTo({ top: startScroll.current, behavior: "instant" });
    buttonRef.current?.focus();
  }, []);

  // Rola até o elemento do passo e acompanha a posição dele (rolagem, redimensionamento).
  useEffect(() => {
    if (!step) return;
    const el = findTarget(step);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "instant" : "smooth" });
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setMeasured({ step, rect: highlightRect(el) }));
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
      ro.disconnect();
    };
  }, [step]);

  // Altura real da caixa, para decidir se ela cabe abaixo ou acima do destaque.
  useLayoutEffect(() => {
    if (!boxRef.current) return;
    const box = boxRef.current;
    const ro = new ResizeObserver(() => setBoxHeight(box.offsetHeight));
    ro.observe(box);
    return () => ro.disconnect();
  }, [active]);

  // Foco na caixa a cada passo, para o leitor de tela anunciar o texto novo.
  useEffect(() => {
    if (step) boxRef.current?.focus();
  }, [step]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!active) return;
    if (e.key === "Escape") {
      e.preventDefault();
      finish();
    } else if (e.key === "ArrowRight" && !last) {
      setIndex((i) => i + 1);
    } else if (e.key === "ArrowLeft" && index > 0) {
      setIndex((i) => i - 1);
    } else if (e.key === "Tab") {
      // Mantém o foco dentro da caixa enquanto o tutorial está aberto.
      const focusables = boxRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)");
      if (!focusables?.length) return;
      const first = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === boxRef.current)) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <>
      <Button
        ref={buttonRef}
        type="button"
        variant="outline"
        onClick={start}
        data-tour="tour-button"
        aria-label={compact ? "Como usar o site" : undefined}
        className={className}
      >
        <CircleHelp />
        <span className={compact ? "hidden sm:inline" : undefined}>Como usar o site</span>
      </Button>

      {mounted &&
        active &&
        step &&
        createPortal(
          <div className="fixed inset-0 z-[100]" onKeyDown={onKeyDown}>
            {/* Clique fora da caixa encerra o tutorial. */}
            <div aria-hidden className="absolute inset-0" onClick={finish} />
            {rect ? (
              // O "buraco" do destaque: uma sombra enorme escurece todo o resto da tela.
              <div
                aria-hidden
                className="pointer-events-none fixed rounded-lg ring-2 ring-white/80 transition-all duration-300 motion-reduce:transition-none"
                style={{ ...rect, boxShadow: "0 0 0 9999px rgba(20, 14, 10, 0.62)" }}
              />
            ) : (
              <div aria-hidden className="pointer-events-none absolute inset-0 bg-[rgba(20,14,10,0.62)]" />
            )}

            <div
              ref={boxRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={textId}
              tabIndex={-1}
              className={cn(
                "fixed flex gap-3 rounded-xl border bg-card p-4 shadow-xl outline-none",
                "transition-[top,left] duration-300 motion-reduce:transition-none",
                boxHeight === 0 && "opacity-0",
              )}
              style={boxPosition(rect, boxHeight)}
            >
              <Mascot pose={step.pose ?? (rect ? "point" : "wave")} mood="happy" className="w-16 self-start sm:w-20" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 id={titleId} className="font-serif text-lg leading-tight">
                    {step.title}
                  </h2>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Finalizar tutorial"
                    title="Finalizar tutorial"
                    onClick={finish}
                    className="-mt-1 -mr-1"
                  >
                    <X />
                  </Button>
                </div>
                <p id={textId} aria-live="polite" className="text-sm text-muted-foreground">
                  {step.text}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-muted-foreground">
                    {index + 1} de {active.length}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIndex((i) => i - 1)}
                      disabled={index === 0}
                    >
                      <ChevronLeft />
                      Anterior
                    </Button>
                    {last ? (
                      <Button type="button" size="sm" onClick={finish}>
                        Concluir
                      </Button>
                    ) : (
                      <Button type="button" size="sm" onClick={() => setIndex((i) => i + 1)}>
                        Próximo
                        <ChevronRight />
                      </Button>
                    )}
                  </div>
                </div>
                {!last && (
                  <button
                    type="button"
                    onClick={finish}
                    className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                  >
                    Finalizar tutorial
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
