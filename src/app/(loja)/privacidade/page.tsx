import type { Metadata } from "next";

export const metadata: Metadata = { title: "Política de privacidade" };

// Texto-base. Revise com um profissional antes de publicar a loja.
export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl space-y-4 leading-relaxed">
      <h1 className="font-serif text-3xl">Política de privacidade</h1>
      <p className="text-sm text-muted-foreground">Última atualização: [data]</p>

      <h2 className="pt-2 text-xl font-medium">Quais dados coletamos</h2>
      <p>
        Nome, e-mail, telefone e endereço de entrega, informados por você ao finalizar uma compra.
        Dados de pagamento (cartão, Pix, boleto) são tratados diretamente pelo Mercado Pago e não
        passam pelos nossos servidores.
      </p>
      <p>
        Também contamos quantas vezes cada página de produto é vista, para saber quais peças despertam mais
        interesse. Guardamos só o total por dia, sem nenhum dado sobre quem visitou. Para não contar a mesma
        visita várias vezes, seu navegador guarda a data em que você viu cada peça.
      </p>
      <p>
        Se você pedir para ser avisado(a) quando uma peça esgotada voltar, guardamos o seu e-mail e a data do
        consentimento só para enviar esse aviso, uma única vez. Para cancelar antes disso, escreva para o contato
        abaixo.
      </p>

      <h2 className="pt-2 text-xl font-medium">Para que usamos</h2>
      <p>
        Exclusivamente para processar o pedido, entregar as peças e avisar sobre o andamento da
        compra (base legal: execução de contrato, art. 7º, V, da LGPD).
      </p>

      <h2 className="pt-2 text-xl font-medium">Com quem compartilhamos</h2>
      <p>
        Mercado Pago (pagamento), transportadora ou Correios (entrega) e provedores de
        infraestrutura (hospedagem, banco de dados e envio de e-mail).
      </p>

      <h2 className="pt-2 text-xl font-medium">Por quanto tempo guardamos</h2>
      <p>Pelo prazo exigido pela legislação fiscal e de defesa do consumidor.</p>

      <h2 className="pt-2 text-xl font-medium">Seus direitos</h2>
      <p>
        Você pode pedir acesso, correção ou exclusão dos seus dados pelo e-mail [contato@seudominio].
      </p>
    </article>
  );
}
