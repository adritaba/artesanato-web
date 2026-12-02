/**
 * Cria um administrador do painel (necessário para o primeiro acesso).
 * Uso: pnpm admin:create -- email@exemplo.com "Nome Completo"
 * A senha vem de ADMIN_PASSWORD; se não for definida, uma senha forte é gerada e exibida.
 * Usa o banco do DATABASE_URL do .env (dev). Para produção, passe a URL na hora.
 */
import { randomBytes } from "node:crypto";
import { pool } from "../src/db";
import { AdminError, createAdmin, newAdminSchema } from "../src/lib/admins";

async function main() {
  // Alguns shells/versões do pnpm repassam o "--" de `pnpm admin:create -- ...`.
  const [email, name] = process.argv.slice(2).filter((a) => a !== "--");
  if (!email || !name) {
    throw new Error('Uso: pnpm admin:create -- email@exemplo.com "Nome Completo"');
  }
  const generated = !process.env.ADMIN_PASSWORD;
  const password = process.env.ADMIN_PASSWORD || randomBytes(12).toString("base64url");

  const input = newAdminSchema.parse({ email, name, password });
  const created = await createAdmin(input);

  const host = new URL(process.env.DATABASE_URL ?? "postgresql://?").hostname;
  console.log(`Administrador criado: ${created.name} <${created.email}> (banco: ${host})`);
  if (generated) console.log(`Senha gerada (guarde agora, ela não será mostrada de novo): ${password}`);
}

main()
  .catch((err) => {
    console.error(err instanceof AdminError ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
