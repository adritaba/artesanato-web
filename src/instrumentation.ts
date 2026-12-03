import type { Instrumentation } from "next";

/**
 * Erros de servidor capturados pelo Next (renderização, Route Handlers, Server Actions)
 * vão para o monitoramento (src/lib/monitoring.ts). Erros já tratados no código não passam aqui.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  // O monitoramento usa o banco (limite de alertas): só no runtime Node.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("@/lib/monitoring");
  await reportError(err, {
    area: `next.${context.routeType}`,
    // Erro em Server Action ou rota (checkout, webhook) é mais grave que uma página que falhou.
    severity: context.routeType === "render" ? "error" : "critical",
    extra: { path: request.path.split("?")[0], method: request.method, route: context.routePath },
  });
};
