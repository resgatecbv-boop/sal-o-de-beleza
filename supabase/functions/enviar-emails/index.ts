// Envia os e-mails da fila (tabela notificacoes, canal "email") pelo Resend.
// Só marca como "enviada" quando o Resend confirma; falhas ficam registradas
// e são tentadas de novo (até 3 vezes) antes de virar "falhou".
//
// Segredos necessários (Supabase > Edge Functions > Secrets):
//   RESEND_API_KEY  chave do Resend (resend.com)
//   EMAIL_REMETENTE ex.: "NEXO BEAUTY <avisos@seudominio.com.br>" (domínio verificado no Resend)
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem automaticamente nas Edge Functions.
import { createClient } from "npm:@supabase/supabase-js@2";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

Deno.serve(async () => {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("EMAIL_REMETENTE");
  if (!apiKey || !from) return new Response("Configure RESEND_API_KEY e EMAIL_REMETENTE.", { status: 500 });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: fila, error } = await db.rpc("pegar_emails_para_envio", { p_limite: 30 });
  if (error) return new Response(error.message, { status: 500 });

  const cores = new Map<string, { nome: string; cor: string }>();
  let enviados = 0;
  for (const n of fila ?? []) {
    try {
      if (!n.email_destino) throw new Error("Sem e-mail de destino");
      if (!cores.has(n.estabelecimento_id)) {
        const { data } = await db.from("identidade_visual").select("nome_fantasia, cor_principal").eq("estabelecimento_id", n.estabelecimento_id).maybeSingle();
        cores.set(n.estabelecimento_id, { nome: data?.nome_fantasia ?? "", cor: data?.cor_principal ?? "#7c3a5c" });
      }
      const marca = cores.get(n.estabelecimento_id)!;
      const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #eee;border-radius:12px;overflow:hidden">
        <div style="background:${marca.cor};color:#fff;padding:16px 20px;font-size:18px;font-weight:bold">${esc(marca.nome)}</div>
        <div style="padding:20px;font-size:16px;line-height:1.5;color:#222"><p style="font-weight:bold">${esc(n.titulo)}</p><p>${esc(n.mensagem)}</p></div></div>`;
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [n.email_destino], subject: n.titulo, html, text: n.mensagem }),
      });
      if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 300)}`);
      await db.rpc("registrar_envio", { p_id: n.id, p_ok: true });
      enviados++;
    } catch (e) {
      await db.rpc("registrar_envio", { p_id: n.id, p_ok: false, p_erro: String((e as Error).message ?? e) });
    }
  }
  return Response.json({ processados: fila?.length ?? 0, enviados });
});
