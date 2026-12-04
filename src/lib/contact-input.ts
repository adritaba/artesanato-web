/**
 * Ajudas de digitação do checkout (rodam no navegador): máscara de telefone e
 * sugestão de correção para domínios de e-mail digitados errado.
 */

/** (31) 99999-9999 para celular, (31) 3333-4444 para fixo, enquanto digita ou cola. Aceita +55. */
export function formatPhone(value: string): string {
  let d = value.replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const rest = d.slice(2);
  // Com 11 dígitos é celular (5 + 4); até 10, fixo (4 + 4).
  const split = d.length === 11 ? 5 : 4;
  if (rest.length <= split) return `(${ddd}) ${rest}`;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

/** Domínios mais usados no Brasil. */
const COMMON_DOMAINS = [
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "yahoo.com.br",
  "yahoo.com",
  "icloud.com",
  "live.com",
  "hotmail.com.br",
  "outlook.com.br",
  "bol.com.br",
  "uol.com.br",
  "terra.com.br",
  "msn.com",
  "globo.com",
  "ig.com.br",
];

/** Distância de edição (Damerau, com troca de letras vizinhas: "gmial" → "gmail" = 1). */
function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * Se o domínio do e-mail parece um domínio comum digitado errado, devolve o e-mail corrigido
 * ("maria@gmial.com" → "maria@gmail.com"). null se estiver certo ou não houver palpite seguro.
 */
export function suggestEmail(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at < 1 || at === trimmed.length - 1) return null;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  if (COMMON_DOMAINS.includes(domain)) return null;

  let best: { domain: string; distance: number } | null = null;
  for (const candidate of COMMON_DOMAINS) {
    const distance = editDistance(domain, candidate);
    if (!best || distance < best.distance) best = { domain: candidate, distance };
  }
  // Até 2 erros, e só em domínios de tamanho parecido (evita "ab.com" → "msn.com").
  if (!best || best.distance === 0 || best.distance > 2) return null;
  if (Math.abs(best.domain.length - domain.length) > 2 || domain.length < 5) return null;
  return `${local}@${best.domain}`;
}
