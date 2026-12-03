"use client";

import { useEffect } from "react";

/**
 * Envia ao monitoramento um erro capturado por uma página de erro (error.tsx).
 * Erros vindos do servidor chegam com `digest` e já foram registrados lá (onRequestError):
 * só os que nasceram no navegador são enviados.
 */
export function useReportClientError(error: unknown) {
  useEffect(() => {
    const err = error instanceof Error ? error : new Error(String(error));
    if ("digest" in err && err.digest) return;
    const body = JSON.stringify({
      name: err.name,
      message: err.message.slice(0, 1000),
      stack: err.stack?.slice(0, 4000),
      path: window.location.pathname,
    });
    // keepalive: o envio continua mesmo se a pessoa sair da página.
    fetch("/api/client-errors", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(
      () => {},
    );
  }, [error]);
}
