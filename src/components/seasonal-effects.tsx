import type { CSSProperties, ReactNode } from "react";
import type { SeasonalTheme } from "@/lib/seasonal-themes";
import { cn } from "@/lib/utils";

// Efeitos visuais das épocas do ano: só SVG e CSS (animações em globals.css), sem JavaScript no navegador.
// São enfeite: ficam atrás do conteúdo, não recebem cliques e são ignorados por leitores de tela.

function Snowflake() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="#7fa3c2" strokeWidth="1.6" strokeLinecap="round">
      {[0, 60, 120].map((angle) => (
        <path key={angle} transform={`rotate(${angle} 12 12)`} d="M12 2v20M9 4l3 3 3-3M9 20l3-3 3 3" />
      ))}
    </svg>
  );
}

function SnowDot() {
  return (
    <svg viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="6" fill="#9dbad3" />
    </svg>
  );
}

function Bunny() {
  return (
    <svg viewBox="0 0 48 60">
      <g fill="#d9c3ae" stroke="#a98a70" strokeWidth="1.5">
        <ellipse cx="17" cy="14" rx="5" ry="13" transform="rotate(-8 17 14)" />
        <ellipse cx="31" cy="14" rx="5" ry="13" transform="rotate(8 31 14)" />
        <ellipse cx="24" cy="47" rx="13" ry="12" />
        <circle cx="24" cy="30" r="12" />
      </g>
      <g fill="#efb4b0">
        <ellipse cx="17" cy="14" rx="2" ry="8" transform="rotate(-8 17 14)" />
        <ellipse cx="31" cy="14" rx="2" ry="8" transform="rotate(8 31 14)" />
        <ellipse cx="24" cy="32.5" rx="2" ry="1.5" />
      </g>
      <ellipse cx="24" cy="49" rx="7" ry="8" fill="#f7eee3" />
      <g fill="#4a3a30">
        <circle cx="19.5" cy="28" r="1.6" />
        <circle cx="28.5" cy="28" r="1.6" />
      </g>
    </svg>
  );
}

function Carrot() {
  return (
    <svg viewBox="0 0 32 60">
      <g fill="none" stroke="#6f9a58" strokeWidth="4" strokeLinecap="round">
        <path d="M16 19V4M16 19 8 8M16 19l8-11" />
      </g>
      <path d="M6 22c0-6 20-6 20 0 0 12-6 28-10 35C12 50 6 34 6 22Z" fill="#e58a45" />
      <path d="M8 29h7M18 36h6M11 43h5" stroke="#bf6a2c" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function Child({ girl }: { girl: boolean }) {
  const hair = girl ? "#7a4a2b" : "#4a3427";
  const outfit = girl ? "#dd7f9c" : "#5a8fc0";
  const skin = girl ? "#d9a27c" : "#f0c39f";
  return (
    <svg viewBox="0 0 60 104">
      {/* Balão de festa na mão */}
      <path d="M47 27c-3 12 2 20-1 33" fill="none" stroke="#a08c7c" strokeWidth="1.2" />
      <ellipse cx="47" cy="14" rx="10" ry="12" fill={girl ? "#8fbf8a" : "#eab54d"} />
      <path d="m47 25-3 4h6Z" fill={girl ? "#8fbf8a" : "#eab54d"} />
      {/* Braços e pernas */}
      <g stroke={skin} strokeWidth="5" strokeLinecap="round">
        <path d="M18 63 9 73M31 63l14-3M20 82v13M29 82v13" />
      </g>
      <path d="M17 98h4M28 98h4" stroke="#6b5140" strokeWidth="5" strokeLinecap="round" />
      {girl ? (
        <path d="M18 56h13l8 30H10Z" fill={outfit} />
      ) : (
        <>
          <rect x="15" y="56" width="19" height="19" rx="5" fill={outfit} />
          <path d="M16 73h17v14h-7l-1.5-6-1.5 6h-7Z" fill="#7b684f" />
        </>
      )}
      {/* Cabeça e cabelo */}
      {girl && (
        <g fill={hair}>
          <circle cx="8" cy="45" r="6" />
          <circle cx="41" cy="45" r="6" />
        </g>
      )}
      <circle cx="24.5" cy="43" r="14" fill={skin} />
      <path d={girl ? "M10 43a14.5 14.5 0 0 1 29 0c-5-8-10-9-14-9s-10 2-15 9Z" : "M10 41a14.5 14.5 0 0 1 29 0c-6-1-9-4-11-7-4 5-10 7-18 7Z"} fill={hair} />
      <g fill="#3d2d24">
        <circle cx="19.5" cy="44" r="1.7" />
        <circle cx="29.5" cy="44" r="1.7" />
      </g>
      <path d="M20 49c2.5 3 6.5 3 9 0" fill="none" stroke="#3d2d24" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Balão de São João: papel colorido em gomos, com a chama embaixo. */
function JuneBalloon({ colors: [a, b] }: { colors: [string, string] }) {
  return (
    <svg viewBox="0 0 48 64">
      <path d="M24 2 44 24 32 50H16L4 24Z" fill={a} />
      <path d="M24 2 34 24 28 50h-8l-6-26Z" fill={b} />
      <path d="M4 24h40" stroke="#fff" strokeOpacity=".7" strokeWidth="2" />
      <path d="M16 50h16l-2 4H18Z" fill="#8a5a3a" />
      <path d="M24 53c4 4 3 9 0 10-3-1-4-6 0-10Z" fill="#f0a23c" />
    </svg>
  );
}

function Bonfire() {
  return (
    <svg viewBox="0 0 100 110">
      <ellipse cx="50" cy="62" rx="48" ry="46" fill="#f6c56b" className="season-glow" />
      <g className="season-flame">
        <path d="M50 12c6 18 26 28 24 52-1 16-12 24-24 24S27 80 26 64c-1-14 9-18 11-32 5 3 7 8 7 12 5-8 8-18 6-32Z" fill="#e2703a" />
        <path d="M51 38c3 11 14 17 13 31-1 11-7 17-14 17s-14-6-14-16c0-9 6-12 8-20 3 3 4 5 4 8 3-5 4-12 3-20Z" fill="#f3b047" />
      </g>
      <g strokeWidth="10" strokeLinecap="round">
        <path d="m18 100 62-18" stroke="#8a5a3a" />
        <path d="m82 100-62-18" stroke="#6f4529" />
      </g>
    </svg>
  );
}

type Piece = { art: ReactNode; size: number };

type Scene = {
  direction: "fall" | "rise";
  count: number;
  /** Segundos para atravessar a tela: quanto maior, mais suave. */
  seconds: number;
  opacity: number;
  pieces: Piece[];
  fires?: boolean;
};

const SCENES: Record<SeasonalTheme, Scene> = {
  natal: {
    direction: "fall",
    count: 36,
    seconds: 20,
    opacity: 0.65,
    pieces: [
      { art: <SnowDot />, size: 14 },
      { art: <Snowflake />, size: 20 },
      { art: <SnowDot />, size: 20 },
    ],
  },
  pascoa: {
    direction: "fall",
    count: 16,
    seconds: 30,
    opacity: 0.65,
    pieces: [
      { art: <Bunny />, size: 38 },
      { art: <Carrot />, size: 24 },
    ],
  },
  criancas: {
    direction: "rise",
    count: 14,
    seconds: 34,
    opacity: 0.5,
    pieces: [
      { art: <Child girl />, size: 44 },
      { art: <Child girl={false} />, size: 44 },
    ],
  },
  junina: {
    direction: "rise",
    count: 14,
    seconds: 32,
    opacity: 0.5,
    fires: true,
    pieces: [
      { art: <JuneBalloon colors={["#d9574a", "#f0b84a"]} />, size: 34 },
      { art: <JuneBalloon colors={["#4d86b8", "#f3e3b5"]} />, size: 28 },
      { art: <JuneBalloon colors={["#5f9a5b", "#ee9a4d"]} />, size: 32 },
    ],
  },
};

/** Fração "embaralhada" mas sempre igual para o mesmo índice, para os itens não ficarem alinhados. */
const spread = (i: number, step: number) => (i * step) % 1;

/**
 * Efeito da época do ano. Na loja, cobre a janela atrás do conteúdo.
 * Com `preview`, fica dentro do elemento pai (que precisa ser `relative`), com menos itens.
 */
export function SeasonalEffects({ theme, preview = false }: { theme: SeasonalTheme; preview?: boolean }) {
  const scene = SCENES[theme];
  const count = preview ? Math.ceil(scene.count / 2) : scene.count;

  return (
    <div
      aria-hidden="true"
      data-season={theme}
      className={cn(
        "season-scene pointer-events-none inset-0 overflow-hidden select-none print:hidden",
        preview ? "absolute" : "fixed -z-10",
      )}
    >
      {Array.from({ length: count }, (_, i) => {
        const { art, size } = scene.pieces[i % scene.pieces.length];
        const duration = scene.seconds * (0.8 + spread(i, 0.37) * 0.5);
        const style = {
          left: `${spread(i + 0.5, 0.618) * 100}%`,
          width: size * (0.8 + spread(i, 0.53) * 0.4),
          opacity: scene.opacity,
          "--season-duration": `${duration.toFixed(1)}s`,
          // Atraso negativo: a cena já começa com itens espalhados pela tela.
          "--season-delay": `-${(spread(i, 0.7548) * duration).toFixed(1)}s`,
          "--season-rest": `${Math.round(spread(i, 0.7548) * 90)}cqh`,
        } as CSSProperties;
        return (
          // No celular, metade dos itens: a tela é menor e o aparelho, mais modesto.
          <div key={i} style={style} className={cn(`season-item season-${scene.direction}`, !preview && i >= count / 2 && "max-sm:hidden")}>
            <div className="season-sway">{art}</div>
          </div>
        );
      })}
      {scene.fires && (
        <>
          <div className={cn("absolute bottom-1 left-[2%]", preview ? "w-14" : "w-20 lg:w-28")} style={{ opacity: 0.6 }}>
            <Bonfire />
          </div>
          <div className={cn("absolute right-[2%] bottom-1", preview ? "w-14" : "w-20 lg:w-28")} style={{ opacity: 0.6 }}>
            <Bonfire />
          </div>
        </>
      )}
    </div>
  );
}
