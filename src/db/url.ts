/**
 * A Neon entrega as URLs com `sslmode=require`. Hoje o `pg` trata isso como
 * `verify-full` (valida certificado e host), mas no `pg` 9 `require` passará a
 * só cifrar, sem validar. Fixamos `verify-full` para manter a segurança atual
 * e silenciar o aviso. URLs sem `sslmode` (ex.: Postgres local do docker-compose)
 * ficam como estão.
 */
export function withStrictSsl(url: string | undefined): string | undefined {
  if (!url) return url;
  return url.replace(/([?&]sslmode=)(prefer|require|verify-ca)\b/, "$1verify-full");
}
