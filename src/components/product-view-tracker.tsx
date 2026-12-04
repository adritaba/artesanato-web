"use client";

import { useEffect } from "react";

/**
 * Conta uma visualização da página do produto (src/app/api/product-views/route.ts).
 * Roda no navegador, então pré-carregamentos de links e robôs sem JavaScript não contam.
 * Cada navegador conta no máximo uma vez por produto por dia: recarregar a página não infla o número.
 */
export function ProductViewTracker({ productId }: { productId: number }) {
  useEffect(() => {
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }); // AAAA-MM-DD
    const key = `atelie:visto:${productId}`;
    try {
      if (localStorage.getItem(key) === today) return;
      localStorage.setItem(key, today);
    } catch {
      // Navegação privada sem armazenamento: conta mesmo assim.
    }

    const body = JSON.stringify({ productId });
    const sent =
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon("/api/product-views", new Blob([body], { type: "application/json" }));
    if (!sent) {
      fetch("/api/product-views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  }, [productId]);

  return null;
}
