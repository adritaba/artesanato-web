"use client";

import { ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ProductImage } from "./product-image";

type GalleryImage = { id: number; url: string };

const isExternal = (url: string) => /^https?:\/\//.test(url);

/** Rola um trilho com scroll-snap até o slide `index`. */
function scrollToSlide(track: HTMLElement | null, index: number, smooth = true) {
  if (!track) return;
  track.scrollTo({ left: index * track.clientWidth, behavior: smooth ? "smooth" : "instant" });
}

/** Índice do slide visível num trilho com scroll-snap. */
function visibleSlide(track: HTMLElement): number {
  return Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
}

/**
 * Foto principal + miniaturas. No celular, desliza com o dedo; no computador, setas.
 * Clicar na foto abre a tela cheia, com zoom (clique) e pinça no celular.
 */
export function ProductGallery({ name, images }: { name: string; images: GalleryImage[] }) {
  const [current, setCurrent] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const many = images.length > 1;

  const goTo = useCallback(
    (i: number) => {
      const next = (i + images.length) % images.length;
      setCurrent(next);
      scrollToSlide(track.current, next);
    },
    [images.length],
  );

  if (images.length === 0) return <ProductImage name={name} src={null} className="rounded-xl" />;

  return (
    <div className="space-y-3">
      <div className="group relative">
        <div
          ref={track}
          onScroll={(e) => setCurrent(visibleSlide(e.currentTarget))}
          className="flex snap-x snap-mandatory overflow-x-auto rounded-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-roledescription="carrossel"
          aria-label={`Fotos de ${name}`}
        >
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setLightbox(true)}
              className="w-full shrink-0 snap-center cursor-zoom-in"
              aria-label={`Ampliar foto ${i + 1} de ${images.length}`}
            >
              <ProductImage
                name={i === 0 ? name : `${name} — foto ${i + 1}`}
                src={img.url}
                sizes="(min-width: 768px) 50vw, 100vw"
                priority={i === 0}
              />
            </button>
          ))}
        </div>

        <span className="pointer-events-none absolute top-3 right-3 flex items-center gap-1 rounded-full bg-black/50 px-2 py-1 text-xs text-white">
          <Expand className="size-3" aria-hidden />
          {many ? `${current + 1}/${images.length}` : "Ampliar"}
        </span>

        {many && (
          <>
            <button
              type="button"
              onClick={() => goTo(current - 1)}
              aria-label="Foto anterior"
              className="absolute top-1/2 left-2 hidden -translate-y-1/2 rounded-full bg-white/80 p-2 shadow transition hover:bg-white md:block md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => goTo(current + 1)}
              aria-label="Próxima foto"
              className="absolute top-1/2 right-2 hidden -translate-y-1/2 rounded-full bg-white/80 p-2 shadow transition hover:bg-white md:block md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
            >
              <ChevronRight className="size-5" />
            </button>
          </>
        )}
      </div>

      {many && (
        <div className="grid grid-cols-5 gap-2" role="list" aria-label="Miniaturas">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              role="listitem"
              onClick={() => goTo(i)}
              aria-label={`Ver foto ${i + 1} de ${images.length}`}
              aria-current={i === current}
              className={cn(
                "overflow-hidden rounded-md ring-offset-2 transition focus-visible:ring-2 focus-visible:ring-ring",
                i === current ? "ring-2 ring-primary" : "opacity-70 hover:opacity-100",
              )}
            >
              <ProductImage name={`${name} — foto ${i + 1}`} src={img.url} sizes="100px" />
            </button>
          ))}
        </div>
      )}

      {lightbox && (
        <Lightbox
          name={name}
          images={images}
          start={current}
          onClose={(last) => {
            setLightbox(false);
            setCurrent(last);
            scrollToSlide(track.current, last, false);
          }}
        />
      )}
    </div>
  );
}

/** Tela cheia: desliza entre as fotos, setas do teclado, Esc fecha, clique alterna o zoom. */
function Lightbox({
  name,
  images,
  start,
  onClose,
}: {
  name: string;
  images: GalleryImage[];
  start: number;
  onClose: (last: number) => void;
}) {
  const [current, setCurrent] = useState(start);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const many = images.length > 1;

  const goTo = useCallback(
    (i: number) => {
      const next = (i + images.length) % images.length;
      setZoom(null);
      setCurrent(next);
      scrollToSlide(track.current, next);
    },
    [images.length],
  );

  useEffect(() => {
    scrollToSlide(track.current, start, false);
    closeButton.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [start]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(current);
      else if (e.key === "ArrowLeft" && many) goTo(current - 1);
      else if (e.key === "ArrowRight" && many) goTo(current + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, goTo, many, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Fotos de ${name}`}
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      <div className="flex items-center justify-between px-4 py-3 text-sm">
        <span aria-live="polite">{many ? `${current + 1} de ${images.length}` : name}</span>
        <button
          ref={closeButton}
          type="button"
          onClick={() => onClose(current)}
          aria-label="Fechar"
          className="rounded-full p-2 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
        >
          <X className="size-6" />
        </button>
      </div>

      <div
        ref={track}
        onScroll={(e) => {
          const i = visibleSlide(e.currentTarget);
          if (i !== current) {
            setZoom(null);
            setCurrent(i);
          }
        }}
        className={cn(
          "flex flex-1 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          zoom ? "overflow-hidden" : "overflow-x-auto",
        )}
      >
        {images.map((img, i) => (
          <div key={img.id} className="relative h-full w-full shrink-0 snap-center overflow-hidden">
            <Image
              src={img.url}
              alt={`${name} — foto ${i + 1}`}
              fill
              sizes="100vw"
              unoptimized={isExternal(img.url)}
              onClick={(e) => {
                if (zoom) return setZoom(null);
                const r = e.currentTarget.getBoundingClientRect();
                setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
              }}
              style={i === current && zoom ? { transform: "scale(2.5)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
              className={cn(
                "object-contain transition-transform duration-200",
                i === current && zoom ? "cursor-zoom-out" : "cursor-zoom-in",
              )}
            />
          </div>
        ))}
      </div>

      {many && (
        <div className="flex items-center justify-center gap-6 py-4">
          <button
            type="button"
            onClick={() => goTo(current - 1)}
            aria-label="Foto anterior"
            className="rounded-full p-2 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
          >
            <ChevronLeft className="size-7" />
          </button>
          <button
            type="button"
            onClick={() => goTo(current + 1)}
            aria-label="Próxima foto"
            className="rounded-full p-2 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
          >
            <ChevronRight className="size-7" />
          </button>
        </div>
      )}
      <p className="pb-3 text-center text-xs text-white/60">Clique ou toque na foto para ampliar</p>
    </div>
  );
}
