"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const INTERVAL_MS = 6000;

type Slide = { id: number; label: string; content: React.ReactNode };

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** Preferência do sistema por menos animação. No servidor, assume que não. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

/**
 * Carrossel dos banners. Com um banner só, mostra a imagem sem controles.
 * Troca sozinho a cada 6 s, exceto com o mouse/foco em cima, pausado pelo botão
 * ou quando o sistema pede menos movimento.
 */
export function BannerCarousel({ slides }: { slides: Slide[] }) {
  const [index, setIndex] = useState(0);
  const [hovering, setHovering] = useState(false);
  const [paused, setPaused] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const multiple = slides.length > 1;
  const autoplay = multiple && !paused && !hovering && !reducedMotion;

  useEffect(() => {
    if (!autoplay) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % slides.length), INTERVAL_MS);
    return () => clearTimeout(t);
  }, [autoplay, index, slides.length]);

  if (!multiple) {
    return <section aria-label="Destaques" className="overflow-hidden rounded-lg">{slides[0].content}</section>;
  }

  const go = (to: number) => setIndex((to + slides.length) % slides.length);

  return (
    <section
      aria-roledescription="carrossel"
      aria-label="Destaques"
      className="group relative overflow-hidden rounded-lg"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setHovering(false);
      }}
    >
      <div aria-live={autoplay ? "off" : "polite"}>
        {slides.map((s, i) => (
          <div
            key={s.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} de ${slides.length}: ${s.label}`}
            // O slide atual ocupa espaço; os outros ficam sobrepostos e invisíveis (fora do foco do teclado).
            inert={i !== index}
            className={cn(
              "transition-opacity duration-500 motion-reduce:transition-none",
              i === index ? "relative opacity-100" : "pointer-events-none absolute inset-x-0 top-0 opacity-0",
            )}
          >
            {s.content}
          </div>
        ))}
      </div>

      <Button
        type="button"
        variant="secondary"
        size="icon"
        aria-label="Banner anterior"
        onClick={() => go(index - 1)}
        className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full bg-white/80 opacity-80 shadow hover:bg-white sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      >
        <ChevronLeft />
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="icon"
        aria-label="Próximo banner"
        onClick={() => go(index + 1)}
        className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full bg-white/80 opacity-80 shadow hover:bg-white sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      >
        <ChevronRight />
      </Button>

      <div className="absolute inset-x-0 bottom-2 flex items-center justify-center gap-1.5">
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            aria-label={`Ir para o banner ${i + 1}`}
            aria-current={i === index}
            onClick={() => go(i)}
            className={cn(
              "h-2 rounded-full bg-white/70 shadow transition-all",
              i === index ? "w-6 bg-white" : "w-2 hover:bg-white",
            )}
          />
        ))}
        {!reducedMotion && (
          <button
            type="button"
            aria-label={paused ? "Retomar a troca automática" : "Pausar a troca automática"}
            onClick={() => setPaused((p) => !p)}
            className="ml-1 flex size-6 items-center justify-center rounded-full bg-white/70 text-ink shadow hover:bg-white [&_svg]:size-3"
          >
            {paused ? <Play /> : <Pause />}
          </button>
        )}
      </div>
    </section>
  );
}
