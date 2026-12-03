import { MASCOT_NAME } from "@/components/mascot";
import type { TourStep } from "@/components/site-tour";

/** Passos do tutorial da página inicial. */
export const HOME_TOUR: TourStep[] = [
  {
    title: `Oi, eu sou o ${MASCOT_NAME}!`,
    text: "Vou te mostrar rapidinho como comprar por aqui. Use as setas para avançar ou voltar.",
    pose: "wave",
  },
  {
    target: "banners",
    title: "Campanhas e novidades",
    text: "Aqui aparecem as promoções e coleções do momento. Clique no banner para ver as peças da campanha.",
  },
  {
    target: "product-card",
    title: "As peças",
    text: "Cada peça é feita à mão e quase sempre é única. Clique na foto para ver mais fotos, a descrição e adicionar ao carrinho.",
  },
  {
    target: "cart",
    title: "Seu carrinho",
    text: "As peças escolhidas ficam aqui. No carrinho você revisa tudo, informa o endereço e paga com Pix, cartão ou boleto pelo Mercado Pago.",
  },
  {
    target: "tour-button",
    title: "Sempre que precisar",
    text: "É só clicar neste botão (\"Como usar o site\", com o ponto de interrogação) para ver este passo a passo de novo. Boas compras!",
    pose: "wave",
  },
];
