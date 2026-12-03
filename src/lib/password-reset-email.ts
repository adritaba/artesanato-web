/** E-mail de "esqueci minha senha" (exportado para os testes). */
export function buildPasswordResetEmail(name: string, url: string, expiresMinutes: number) {
  const text = [
    `Olá, ${name}.`,
    "",
    "Recebemos um pedido para redefinir a sua senha do painel do Ateliê.",
    `Para criar uma senha nova, abra o link abaixo (vale por ${expiresMinutes} minutos e só pode ser usado uma vez):`,
    "",
    url,
    "",
    "Se não foi você, ignore este e-mail: a sua senha continua a mesma.",
  ].join("\n");
  const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const html = `<!doctype html><html><body style="font-family:sans-serif;color:#2b2420;line-height:1.5">
<p>Olá, ${escape(name)}.</p>
<p>Recebemos um pedido para redefinir a sua senha do painel do Ateliê.</p>
<p><a href="${escape(url)}" style="display:inline-block;background:#9a5230;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Criar senha nova</a></p>
<p style="font-size:13px;color:#6b625c">O link vale por ${expiresMinutes} minutos e só pode ser usado uma vez. Se não foi você, ignore este e-mail: a sua senha continua a mesma.</p>
</body></html>`;
  return { subject: "Redefinição de senha do painel", text, html };
}
