import { z } from "zod";
import { UFS, ufFromCep } from "@/lib/shipping";

export const checkoutSchema = z
  .object({
  name: z.string().trim().min(3, "Informe seu nome completo"),
  email: z.string().trim().pipe(z.email("E-mail inválido")),
  phone: z
    .string()
    .trim()
    .regex(/^[\d\s()+-]{10,20}$/, "Telefone inválido")
    // DDD + número: 10 dígitos (fixo) ou 11 (celular), com ou sem +55.
    .refine((v) => {
      const d = v.replace(/\D/g, "");
      const n = d.length > 11 && d.startsWith("55") ? d.slice(2) : d;
      return n.length === 10 || n.length === 11;
    }, "Informe o telefone com DDD"),
  zip: z
    .string()
    .trim()
    .regex(/^\d{5}-?\d{3}$/, "CEP inválido"),
  street: z.string().trim().min(2, "Informe a rua"),
  number: z.string().trim().min(1, "Informe o número"),
  complement: z.string().trim().optional(),
  district: z.string().trim().min(2, "Informe o bairro"),
  city: z.string().trim().min(2, "Informe a cidade"),
  state: z
    .string()
    .trim()
    .refine((uf) => UFS.includes(uf.toUpperCase()), "UF inválida"),
  // Id da forma de entrega cotada ("me-1", "tabela"). O preço é cotado de novo no servidor.
  shippingOption: z.string().trim().min(1, "Escolha a forma de entrega").max(20),
  consent: z.literal("on", { error: "É preciso aceitar a política de privacidade" }),
})
  .refine((v) => ufFromCep(v.zip) === v.state.toUpperCase(), {
    message: "A UF não corresponde ao CEP",
    path: ["state"],
  });

export type CheckoutFields = keyof z.infer<typeof checkoutSchema>;

export type CheckoutState = {
  error?: string;
  fieldErrors?: Partial<Record<CheckoutFields, string[]>>;
};
