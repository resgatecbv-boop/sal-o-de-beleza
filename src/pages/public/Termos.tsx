import { useEstablishment } from "./PublicLayout";

/**
 * Termos de uso e política de privacidade (LGPD). Texto padrão com os dados
 * do estabelecimento; o proprietário pode pedir ajustes ao seu advogado.
 */
export function TermsPage() {
  const { est } = useEstablishment();
  const { tradeName, legalName, email, phone, address } = est.branding.info;
  const nome = legalName || tradeName;
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <article className="brand-card space-y-4 p-6 leading-relaxed">
        <h1 className="brand-heading text-2xl font-bold">Termos de uso e política de privacidade</h1>
        <p className="text-muted">Versão 1. Estes termos valem para o site de {tradeName}.</p>

        <h2 className="brand-heading text-lg font-semibold">1. Quais dados coletamos</h2>
        <p>Nome completo, celular, e-mail, endereço, preferências de atendimento e comunicação, histórico de agendamentos, compras e pontos.</p>

        <h2 className="brand-heading text-lg font-semibold">2. Para que usamos</h2>
        <p>
          Para identificar você, confirmar e lembrar seus horários, preparar seus pedidos, calcular seus pontos e benefícios e entrar em contato
          sobre o seu atendimento. Mensagens de novidades e promoções só são enviadas se você autorizar.
        </p>

        <h2 className="brand-heading text-lg font-semibold">3. Quem vê seus dados</h2>
        <p>
          Apenas você e a equipe de {tradeName}. Outros clientes nunca veem seus dados. Não vendemos nem compartilhamos suas informações com
          terceiros, exceto com os serviços necessários para o site funcionar (hospedagem, banco de dados e envio de e-mails).
        </p>

        <h2 className="brand-heading text-lg font-semibold">4. Seus direitos (LGPD)</h2>
        <p>
          Você pode consultar e corrigir seus dados a qualquer momento em "Meu perfil". Para pedir a exclusão dos seus dados ou tirar dúvidas,
          fale com {nome}
          {email ? ` pelo e-mail ${email}` : ""}
          {phone ? ` ou pelo telefone ${phone}` : ""}.
        </p>

        <h2 className="brand-heading text-lg font-semibold">5. Agendamentos e compras</h2>
        <p>
          Ao escolher um horário, ele fica reservado por alguns minutos para você confirmar. Pedidos da loja ficam reservados até o prazo de
          pagamento informado na finalização; depois disso, os produtos voltam para a loja. Cancelamentos e remarcações seguem os prazos
          mostrados no site.
        </p>

        <h2 className="brand-heading text-lg font-semibold">6. Segurança</h2>
        <p>Seus dados ficam em banco de dados protegido, com acesso restrito por regras de permissão. O acesso à sua conta é feito por link enviado ao seu e-mail.</p>

        {address && <p className="text-muted">Endereço: {address}</p>}
      </article>
    </main>
  );
}
