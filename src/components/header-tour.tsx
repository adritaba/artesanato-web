"use client";

import { usePathname } from "next/navigation";
import { HOME_TOUR } from "@/components/home-tour";
import { SiteTour } from "@/components/site-tour";

/** Botão "Como usar o site" no cabeçalho, só na página inicial (os passos apontam para elementos dela). */
export function HeaderTour() {
  if (usePathname() !== "/") return null;
  return <SiteTour steps={HOME_TOUR} compact />;
}
