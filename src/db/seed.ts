import { db, pool } from "./index";
import { products } from "./schema";

const seedProducts: (typeof products.$inferInsert)[] = [
  {
    slug: "vaso-ceramica-terracota",
    name: "Vaso de cerâmica terracota",
    description: "Vaso modelado à mão em argila, queima em forno a lenha. Peça única, 22 cm de altura.",
    priceCents: 18900,
    stock: 1,
  },
  {
    slug: "cesto-palha-buriti",
    name: "Cesto de palha de buriti",
    description: "Cesto trançado por artesãs do Jalapão. Ideal para organizar mantas e revistas.",
    priceCents: 12900,
    stock: 3,
  },
  {
    slug: "manta-croche-cru",
    name: "Manta de crochê cru",
    description: "Manta em algodão cru com ponto pipoca, 1,20 x 1,60 m.",
    priceCents: 34900,
    stock: 2,
  },
  {
    slug: "colar-sementes-acai",
    name: "Colar de sementes de açaí",
    description: "Colar leve feito com sementes naturais tingidas, fecho em latão.",
    priceCents: 6900,
    stock: 8,
  },
  {
    slug: "tabua-madeira-reaproveitada",
    name: "Tábua de madeira reaproveitada",
    description: "Tábua de servir entalhada em peroba de demolição, acabamento com óleo mineral.",
    priceCents: 15900,
    stock: 1,
  },
  {
    slug: "luminaria-macrame",
    name: "Luminária de macramê",
    description: "Cúpula em macramê com fio de algodão, 35 cm de diâmetro. Acompanha soquete.",
    priceCents: 22900,
    stock: 2,
  },
  {
    slug: "xicaras-esmaltadas-par",
    name: "Par de xícaras esmaltadas",
    description: "Duas xícaras de cerâmica com esmalte azul-cobalto, 200 ml cada.",
    priceCents: 9900,
    stock: 4,
  },
  {
    slug: "bordado-bastidor-flores",
    name: "Bordado em bastidor — flores do cerrado",
    description: "Bordado livre em linho, bastidor de 20 cm pronto para pendurar.",
    priceCents: 11900,
    stock: 1,
  },
];

async function main() {
  const inserted = await db
    .insert(products)
    .values(seedProducts)
    .onConflictDoNothing({ target: products.slug })
    .returning({ slug: products.slug });
  console.log(`Produtos inseridos: ${inserted.length} (os já existentes foram mantidos).`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
