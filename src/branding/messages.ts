import { buildPalette } from "./color";
import type { Branding } from "./types";

export interface EmailContent {
  subject: string;
  preheader?: string;
  heading: string;
  paragraphs: string[];
  button?: { label: string; url: string };
}

export interface EmailOptions {
  /**
   * Muitos serviços e programas de e-mail bloqueiam imagens embutidas (data URL).
   * Quando `false`, a logo é trocada pelo nome da empresa em texto.
   */
  allowEmbeddedImages?: boolean;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Gera o HTML de um e-mail com a identidade do estabelecimento.
 * Usa tabelas e estilos inline, o formato aceito pela maioria dos programas de e-mail.
 */
export function renderBrandedEmail(branding: Branding, content: EmailContent, opts: EmailOptions = {}): string {
  const { info, theme, assets } = branding;
  const pal = buildPalette(theme.primaryColor, theme.secondaryColor, false);
  const logoUrl = assets.logo?.url;
  const canShowLogo = !!logoUrl && (opts.allowEmbeddedImages || !logoUrl.startsWith("data:"));
  const radius = theme.buttonShape === "pilula" ? "999px" : theme.buttonShape === "reto" ? "4px" : "12px";
  const headingFont =
    theme.fontStyle === "elegante" ? "Georgia, 'Times New Roman', serif" : "Arial, Helvetica, sans-serif";

  const header = canShowLogo
    ? `<img src="${esc(logoUrl!)}" alt="${esc(info.tradeName)}" height="56" style="display:block;margin:0 auto;max-height:56px;border:0">`
    : `<div style="font:700 22px ${headingFont};color:${pal.onPrimary}">${esc(info.tradeName)}</div>`;

  const contact = [info.address, info.phone, info.whatsapp && `WhatsApp ${info.whatsapp}`, info.email]
    .filter(Boolean)
    .map((x) => esc(String(x)))
    .join(" · ");

  const button = content.button
    ? `<tr><td align="center" style="padding:8px 32px 32px"><a href="${esc(content.button.url)}" style="display:inline-block;background:${pal.primary};color:${pal.onPrimary};text-decoration:none;font:600 16px Arial,sans-serif;padding:14px 28px;border-radius:${radius}">${esc(content.button.label)}</a></td></tr>`
    : "";

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(content.subject)}</title></head>
<body style="margin:0;padding:0;background:${pal.bg}">
<span style="display:none;max-height:0;overflow:hidden">${esc(content.preheader ?? "")}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${pal.bg}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid ${pal.border}">
<tr><td align="center" style="background:${canShowLogo ? "#ffffff" : pal.primary};padding:24px;border-bottom:4px solid ${pal.secondary}">${header}</td></tr>
<tr><td style="padding:32px 32px 8px;font:700 22px ${headingFont};color:${pal.text}">${esc(content.heading)}</td></tr>
${content.paragraphs.map((p) => `<tr><td style="padding:8px 32px;font:16px/1.6 Arial,sans-serif;color:${pal.text}">${esc(p)}</td></tr>`).join("\n")}
${button}
<tr><td style="padding:20px 32px;background:${pal.surfaceAlt};font:13px/1.5 Arial,sans-serif;color:${pal.muted}">
<strong style="color:${pal.text}">${esc(info.tradeName)}</strong>${contact ? `<br>${contact}` : ""}
</td></tr>
</table></td></tr></table>
</body></html>`;
}

/** Mensagem de texto (WhatsApp/SMS): sem cores, mas com nome e contatos da empresa. */
export function renderTextMessage(branding: Branding, lines: string[]): string {
  const { info } = branding;
  const footer = [info.address && `📍 ${info.address}`, info.phone && `📞 ${info.phone}`].filter(Boolean);
  return [`*${info.tradeName}*`, "", ...lines, ...(footer.length ? ["", ...footer] : [])].join("\n");
}

/** Exemplo de confirmação de agendamento, usado na prévia e nos envios. */
export function bookingConfirmation(
  branding: Branding,
  data: { clientName: string; service: string; when: string; professional?: string; link: string },
) {
  const by = data.professional ? ` com ${data.professional}` : "";
  return {
    email: renderBrandedEmail(branding, {
      subject: `Agendamento confirmado — ${branding.info.tradeName}`,
      preheader: `${data.service} em ${data.when}`,
      heading: `Tudo certo, ${data.clientName}!`,
      paragraphs: [
        `Seu horário de ${data.service}${by} está confirmado para ${data.when}.`,
        "Se precisar remarcar ou cancelar, use o botão abaixo.",
      ],
      button: { label: "Ver meu agendamento", url: data.link },
    }),
    text: renderTextMessage(branding, [
      `Olá, ${data.clientName}! Seu horário está confirmado ✅`,
      `${data.service}${by}`,
      `🗓️ ${data.when}`,
      "",
      `Remarcar ou cancelar: ${data.link}`,
    ]),
  };
}
