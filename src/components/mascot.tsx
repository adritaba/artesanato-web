import { cn } from "@/lib/utils";

/**
 * Tentaculino, o mascote da loja: avatar do polvo de crochê (cabeça bege, olhos grandes,
 * gola de babado e oito tentáculos em espiral nas cores do arco-íris).
 * SVG desenhado à mão, sem ids internos (pode aparecer várias vezes na mesma página).
 * Para trocar por uma arte profissional, basta substituir o desenho deste componente.
 */
export const MASCOT_NAME = "Tentaculino";

export type MascotPose = "idle" | "wave" | "point";
export type MascotMood = "happy" | "excited" | "sad";

const HEAD = { cx: 120, cy: 78, r: 60 };
const INK = "#2b2420";

type Tentacle = { d: string; color: string };

// Ordem de desenho: os de trás primeiro. As cores seguem a peça da foto.
const BACK: Tentacle[] = [
  { d: "M90 140 C80 165 60 180 58 214", color: "#b98ad9" }, // lilás
  { d: "M126 140 C128 175 134 195 130 222", color: "#6ea7de" }, // azul-claro
  { d: "M150 140 C160 165 178 180 182 210", color: "#e2372f" }, // vermelho
];
const FRONT: Tentacle[] = [
  { d: "M78 138 C62 160 34 168 30 205", color: "#b8202f" }, // vinho
  { d: "M102 140 C98 170 86 190 84 218", color: "#6f9a2b" }, // verde
  { d: "M114 140 C112 175 104 195 106 222", color: "#f07a1d" }, // laranja
  { d: "M138 140 C142 170 152 190 156 216", color: "#f5cf3a" }, // amarelo
];
// O tentáculo azul da direita muda conforme a pose.
const BLUE = "#2446c0";
const BLUE_BY_POSE: Record<MascotPose, string> = {
  idle: "M162 138 C180 155 206 165 210 196",
  wave: "M162 136 C188 130 204 100 196 70 C192 56 178 58 182 70",
  point: "M162 136 C185 140 205 132 232 122",
};

/** Pontinhos em "v" imitando os pontos de crochê da cabeça. */
const STITCHES = (() => {
  const parts: string[] = [];
  for (let row = 0, y = HEAD.cy - HEAD.r + 8; y < HEAD.cy + HEAD.r - 4; row++, y += 7) {
    for (let x = HEAD.cx - HEAD.r + (row % 2 ? 7 : 3.5); x < HEAD.cx + HEAD.r; x += 7) {
      if ((x - HEAD.cx) ** 2 + (y - HEAD.cy) ** 2 < (HEAD.r - 5) ** 2) {
        parts.push(`M${x - 2} ${y - 1.5}l2 3l2 -3`);
      }
    }
  }
  return parts.join("");
})();

/** Babado da gola: meia-luas ao longo da base da cabeça. */
const COLLAR = Array.from({ length: 10 }, (_, i) => {
  const x = 75 + i * 10;
  return `M${x - 6} 128 a6 7 0 0 0 12 0Z`;
}).join("");

function TentaclePath({ d, color }: Tentacle) {
  return (
    <g>
      <path d={d} stroke={color} strokeWidth={15} strokeLinecap="round" fill="none" />
      {/* faixas escuras transversais: o efeito de espiral do crochê */}
      <path d={d} stroke="rgba(0,0,0,.2)" strokeWidth={15} strokeDasharray="1.8 5" fill="none" />
    </g>
  );
}

function Face({ mood }: { mood: MascotMood }) {
  return (
    <g>
      {[98, 142].map((x) => (
        <g key={x}>
          <circle cx={x} cy={82} r={13} fill="#fff" />
          <circle cx={x} cy={82} r={10.5} fill={INK} />
          <circle cx={x - 3.5} cy={78.5} r={3} fill="#fff" />
        </g>
      ))}
      {mood !== "sad" && (
        <g fill="#f4a3a3" opacity={0.6}>
          <ellipse cx={82} cy={101} rx={7} ry={4} />
          <ellipse cx={158} cy={101} rx={7} ry={4} />
        </g>
      )}
      {mood === "happy" && (
        <path d="M108 104 Q120 114 132 104" stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none" />
      )}
      {mood === "excited" && <path d="M107 102 Q120 121 133 102 Z" fill="#6b2a1f" stroke={INK} strokeWidth={2} strokeLinejoin="round" />}
      {mood === "sad" && (
        <g stroke={INK} strokeWidth={3} strokeLinecap="round" fill="none">
          <path d="M108 111 Q120 102 132 111" />
          <path d="M87 67 l13 -5" />
          <path d="M153 67 l-13 -5" />
        </g>
      )}
    </g>
  );
}

export function Mascot({
  pose = "idle",
  mood = "happy",
  label,
  animated = true,
  className,
}: {
  pose?: MascotPose;
  mood?: MascotMood;
  /** Texto para leitores de tela. Sem ele, o desenho é decorativo (aria-hidden). */
  label?: string;
  /** Balanço leve e aceno (respeita "reduzir movimento" do sistema). */
  animated?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 240 230"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("h-auto w-24 shrink-0 overflow-visible", className)}
    >
      <g className={animated ? "mascot-bob" : undefined}>
        {BACK.map((t) => (
          <TentaclePath key={t.color} {...t} />
        ))}
        {FRONT.map((t) => (
          <TentaclePath key={t.color} {...t} />
        ))}
        <g className={animated && pose === "wave" ? "mascot-wave" : undefined}>
          <TentaclePath d={BLUE_BY_POSE[pose]} color={BLUE} />
        </g>

        <circle cx={HEAD.cx} cy={HEAD.cy} r={HEAD.r} fill="#ecd7b4" stroke="#d6bb8e" strokeWidth={2} />
        <path d={STITCHES} stroke="#c9ad80" strokeWidth={1.1} strokeLinecap="round" fill="none" opacity={0.55} />
        <ellipse cx={98} cy={44} rx={20} ry={11} fill="#fff" opacity={0.25} transform="rotate(-25 98 44)" />
        {/* gola por cima da base da cabeça, como o babado da peça */}
        <path d={COLLAR} fill="#e6cfa8" stroke="#cfb185" strokeWidth={1.2} />
        <Face mood={mood} />
      </g>
    </svg>
  );
}

/** Mascote com um balão de fala ao lado. */
export function MascotMessage({
  children,
  pose,
  mood,
  className,
  mascotClassName,
}: {
  children: React.ReactNode;
  pose?: MascotPose;
  mood?: MascotMood;
  className?: string;
  mascotClassName?: string;
}) {
  return (
    <div className={cn("flex items-end gap-3", className)}>
      <Mascot pose={pose} mood={mood} className={mascotClassName} />
      <div className="relative mb-4 rounded-2xl rounded-bl-sm border bg-card px-4 py-3 text-sm shadow-sm">{children}</div>
    </div>
  );
}
