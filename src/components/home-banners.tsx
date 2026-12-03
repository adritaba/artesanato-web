import { getImageProps } from "next/image";
import Link from "next/link";
import type { Banner } from "@/db/schema";
import { DESKTOP_SIZE, listLiveBanners, MOBILE_SIZE } from "@/lib/banners";
import { BannerCarousel } from "./banner-carousel";

/** A partir desta largura a loja usa a imagem para computador. */
const DESKTOP_MEDIA = "(min-width: 640px)";

/** Imagem com arte diferente para celular e computador (<picture>), como recomenda a doc do next/image. */
function BannerPicture({ banner, first }: { banner: Banner; first: boolean }) {
  const common = { alt: banner.altText, sizes: "(min-width: 1152px) 1120px, 100vw" };
  const desktop = getImageProps({ ...common, ...DESKTOP_SIZE, src: banner.desktopImageUrl });
  const mobile = banner.mobileImageUrl
    ? getImageProps({ ...common, ...MOBILE_SIZE, src: banner.mobileImageUrl })
    : null;
  // Sem arte para celular, a imagem larga vale para todas as telas.
  const img = (mobile ?? desktop).props;

  return (
    <picture>
      {mobile && (
        <source media={DESKTOP_MEDIA} srcSet={desktop.props.srcSet} width={DESKTOP_SIZE.width} height={DESKTOP_SIZE.height} />
      )}
      <img
        {...img}
        alt={banner.altText}
        // O primeiro banner costuma ser o maior elemento da página: baixa antes.
        loading={first ? "eager" : "lazy"}
        fetchPriority={first ? "high" : undefined}
        className="block h-auto w-full"
      />
    </picture>
  );
}

function BannerSlide({ banner, first }: { banner: Banner; first: boolean }) {
  const picture = <BannerPicture banner={banner} first={first} />;
  if (!banner.linkUrl) return picture;
  if (banner.linkUrl.startsWith("/")) {
    return (
      <Link href={banner.linkUrl} className="block">
        {picture}
      </Link>
    );
  }
  return (
    <a href={banner.linkUrl} className="block" rel="noopener">
      {picture}
    </a>
  );
}

/** Banners de campanha no alto da página inicial. Nada é exibido se não houver banner no ar. */
export async function HomeBanners() {
  const live = await listLiveBanners();
  if (live.length === 0) return null;

  return (
    <BannerCarousel
      slides={live.map((b, i) => ({ id: b.id, label: b.altText, content: <BannerSlide banner={b} first={i === 0} /> }))}
    />
  );
}
