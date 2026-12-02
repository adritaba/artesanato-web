/**
 * Expira pedidos `pending_payment` abandonados e devolve as peças ao estoque.
 * Uso: pnpm orders:expire            (usa o prazo padrão, ORDER_HOLD_MINUTES)
 *      pnpm orders:expire -- 0       (prazo em minutos; 0 = todos os pendentes)
 */
import { pool } from "../src/db";
import { expireStaleOrders, ORDER_HOLD_MINUTES } from "../src/lib/payments";

async function main() {
  // Alguns shells/versões do pnpm repassam o "--" de `pnpm orders:expire -- 0`.
  const arg = process.argv.slice(2).find((a) => a !== "--");
  const olderThanMinutes = arg === undefined ? ORDER_HOLD_MINUTES : Number(arg);
  if (!Number.isFinite(olderThanMinutes) || olderThanMinutes < 0) {
    throw new Error(`Prazo inválido: ${arg}`);
  }

  const result = await expireStaleOrders({ olderThanMinutes });
  console.log(`Pedidos pendentes há mais de ${olderThanMinutes} min: ${result.checked}`);
  console.log(`  cancelados (estoque devolvido): ${result.canceled.length}`);
  console.log(`  pagos (webhook perdido):        ${result.paid.length}`);
  console.log(`  mantidos (pagamento em aberto): ${result.keptOpenPayment.length}`);
  console.log(`  com erro (tentar de novo):      ${result.failed.length}`);
  if (result.failed.length > 0) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
