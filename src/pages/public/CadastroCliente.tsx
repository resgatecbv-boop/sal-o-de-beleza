import { Save, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Checkbox, Field, Select } from "../../components/ui";
import { db, errorMessage, rpc, select } from "../../data/api";
import type { Cliente, Profissional } from "../../data/types";
import { maskCep, maskPhone, onlyDigits, UFS, validateCadastro, type CadastroErrors, type CadastroForm } from "../../lib/format";
import { useCliente } from "./clienteContext";

export const VERSAO_TERMOS = "1";

function fromCliente(c: Cliente | null, email: string): CadastroForm {
  return {
    nome: c?.nome ?? "",
    telefone: c ? maskPhone(c.telefone) : "",
    email: c?.email ?? email,
    cep: c ? maskCep(c.cep) : "",
    logradouro: c?.logradouro ?? "",
    numero: c?.numero ?? "",
    complemento: c?.complemento ?? "",
    bairro: c?.bairro ?? "",
    cidade: c?.cidade ?? "",
    uf: c?.uf ?? "",
    aceita_email: c?.aceita_email ?? true,
    aceita_promocoes: c?.aceita_promocoes ?? false,
    periodo_preferido: c?.periodo_preferido ?? "",
    profissional_preferido: c?.profissional_preferido ?? "",
    observacoes: c?.observacoes ?? "",
    aceite_termos: false,
  };
}

/** Busca o endereço pelo CEP (serviço público ViaCEP). Se falhar, o cliente digita. */
async function lookupCep(cep: string) {
  const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
  if (!r.ok) throw new Error();
  const j = await r.json();
  if (j.erro) throw new Error();
  return j as { logradouro: string; bairro: string; localidade: string; uf: string };
}

export function CadastroClienteForm({ novo, email, cliente, onSaved }: { novo: boolean; email: string; cliente?: Cliente; onSaved: (c: Cliente) => void }) {
  const { est } = useCliente();
  const [f, setF] = useState<CadastroForm>(() => fromCliente(cliente ?? null, email));
  const [errors, setErrors] = useState<CadastroErrors>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [cepState, setCepState] = useState<"" | "buscando" | "nao-achou">("");
  const [profs, setProfs] = useState<Profissional[]>([]);

  useEffect(() => {
    select<Profissional[]>(db().from("profissionais").select("*").eq("estabelecimento_id", est.id).eq("ativo", true).order("nome"))
      .then(setProfs)
      .catch(() => setProfs([]));
  }, [est.id]);

  const set = <K extends keyof CadastroForm>(k: K, v: CadastroForm[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setMessage(null);
  };

  const onCep = async (v: string) => {
    set("cep", maskCep(v));
    const d = onlyDigits(v);
    if (d.length !== 8) return;
    setCepState("buscando");
    try {
      const a = await lookupCep(d);
      setF((x) => ({ ...x, logradouro: a.logradouro || x.logradouro, bairro: a.bairro || x.bairro, cidade: a.localidade || x.cidade, uf: a.uf || x.uf }));
      setCepState("");
    } catch {
      setCepState("nao-achou");
    }
  };

  const submit = async () => {
    const e = validateCadastro(f, novo);
    setErrors(e);
    if (Object.keys(e).length) {
      setMessage({ ok: false, text: "Confira os campos destacados." });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const saved = await rpc<Cliente>(
        "salvar_meu_cadastro",
        {
          p_est: est.id,
          p: {
            ...f,
            telefone: onlyDigits(f.telefone),
            cep: onlyDigits(f.cep),
            periodo_preferido: f.periodo_preferido || null,
            profissional_preferido: f.profissional_preferido || null,
            versao_termos: VERSAO_TERMOS,
          },
        },
        "Não foi possível salvar seu cadastro. Tente de novo.",
      );
      setMessage({ ok: true, text: novo ? "Cadastro criado!" : "Dados atualizados." });
      onSaved(saved);
    } catch (err) {
      setMessage({ ok: false, text: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <fieldset className="brand-card space-y-4 p-5">
        <legend className="brand-heading px-1 text-lg font-semibold">Seus dados</legend>
        <Field label="Nome completo" autoComplete="name" value={f.nome} maxLength={120} onChange={(e) => set("nome", e.target.value)} error={errors.nome} />
        <Field label="Celular (com DDD)" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(11) 91234-5678" value={f.telefone} onChange={(e) => set("telefone", maskPhone(e.target.value))} error={errors.telefone} />
        <Field label="E-mail" type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} error={errors.email} />
      </fieldset>

      <fieldset className="brand-card space-y-4 p-5">
        <legend className="brand-heading px-1 text-lg font-semibold">Endereço</legend>
        <div className="flex items-end gap-2">
          <Field className="flex-1" label="CEP" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" value={f.cep} onChange={(e) => onCep(e.target.value)} error={errors.cep}
            hint={cepState === "buscando" ? "Buscando endereço..." : cepState === "nao-achou" ? "CEP não encontrado. Preencha o endereço abaixo." : "Preenchemos a rua, o bairro e a cidade para você."} />
          {cepState === "buscando" && <Search className="mb-4 size-5 animate-pulse text-muted" aria-hidden />}
        </div>
        <Field label="Rua" autoComplete="address-line1" value={f.logradouro} onChange={(e) => set("logradouro", e.target.value)} error={errors.logradouro} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Número" inputMode="numeric" value={f.numero} maxLength={20} onChange={(e) => set("numero", e.target.value)} error={errors.numero} />
          <Field label="Complemento" autoComplete="address-line2" placeholder="Opcional" value={f.complemento} maxLength={80} onChange={(e) => set("complemento", e.target.value)} />
        </div>
        <Field label="Bairro" value={f.bairro} onChange={(e) => set("bairro", e.target.value)} error={errors.bairro} />
        <div className="grid grid-cols-[1fr_110px] gap-3">
          <Field label="Cidade" autoComplete="address-level2" value={f.cidade} onChange={(e) => set("cidade", e.target.value)} error={errors.cidade} />
          <Select label="Estado" value={f.uf} onChange={(e) => set("uf", e.target.value)} error={errors.uf}>
            <option value="">UF</option>
            {UFS.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </Select>
        </div>
      </fieldset>

      <fieldset className="brand-card space-y-3 p-5">
        <legend className="brand-heading px-1 text-lg font-semibold">Preferências</legend>
        <Select label="Melhor período para atendimento" value={f.periodo_preferido} onChange={(e) => set("periodo_preferido", e.target.value as CadastroForm["periodo_preferido"])}>
          <option value="">Sem preferência</option>
          <option value="manha">Manhã</option>
          <option value="tarde">Tarde</option>
          <option value="noite">Noite</option>
        </Select>
        {profs.length > 1 && (
          <Select label="Profissional preferido" value={f.profissional_preferido} onChange={(e) => set("profissional_preferido", e.target.value)}>
            <option value="">Sem preferência</option>
            {profs.map((p) => (
              <option key={p.id} value={p.id}>{p.nome}</option>
            ))}
          </Select>
        )}
        <Field label="Observações para o atendimento" multiline placeholder="Ex.: alergias, sensibilidade, tipo de cabelo" value={f.observacoes} maxLength={500} onChange={(e) => set("observacoes", e.target.value)} />
        <Checkbox checked={f.aceita_email} onChange={(v) => set("aceita_email", v)} label="Quero receber confirmações e lembretes por e-mail" />
        <Checkbox checked={f.aceita_promocoes} onChange={(v) => set("aceita_promocoes", v)} label="Aceito receber novidades e promoções" />
      </fieldset>

      {novo && (
        <div className="brand-card p-5">
          <Checkbox checked={f.aceite_termos} onChange={(v) => set("aceite_termos", v)} error={errors.aceite_termos}>
            Li e aceito os{" "}
            <Link to={`/${est.slug}/termos`} target="_blank" className="font-semibold text-brand-text underline">
              termos de uso e a política de privacidade
            </Link>
            .
          </Checkbox>
        </div>
      )}

      {message && (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "font-medium text-success" : "font-medium text-danger"}>
          {message.text}
        </p>
      )}
      <Button type="submit" full loading={saving} icon={<Save className="size-5" />} className="min-h-14 text-lg">
        {novo ? "Criar cadastro" : "Salvar alterações"}
      </Button>
    </form>
  );
}
