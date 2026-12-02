import { z } from "zod";
import { shippingCostCents } from "@/lib/shipping";

export const checkoutSchema = z.object({
  name: z.string().trim().min(3, "Informe seu nome completo"),
  email: z.email("E-mail inválido"),
  phone: z
    .string()
    .trim()
    .regex(/^[\d\s()+-]{10,20}$/, "Telefone inválido"),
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
    .refine((uf) => shippingCostCents(uf) !== null, "UF inválida"),
  consent: z.literal("on", { error: "É preciso aceitar a política de privacidade" }),
});

export type CheckoutFields = keyof z.infer<typeof checkoutSchema>;

export type CheckoutState = {
  error?: string;
  fieldErrors?: Partial<Record<CheckoutFields, string[]>>;
};
