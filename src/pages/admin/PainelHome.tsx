import { ExternalLink, LayoutDashboard, Palette, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BUSINESS_TYPES, defaultTheme } from "../../branding/defaults";
import type { BusinessType, Establishment } from "../../branding/types";
import { BrandScope } from "../../components/BrandScope";
import { BrandMark } from "../../components/EstablishmentView";
import { Button, EmptyState, ErrorState, Field, Skeleton } from "../../components/ui";
import { repository, usingSupabase } from "../../data";
import { SignOutButton } from "../../data/auth";
import { BrandingError } from "../../data/repository";

export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Painel da equipe: seus estabelecimentos e cadastro de um novo. */
export function PainelHomePage() {
  const navigate = useNavigate();
  const [list, setList] = useState<Establishment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [type, setType] = useState<BusinessType>("salao");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setError(null);
    setList(null);
    repository
      .listMine()
      .then(setList)
      .catch((e) => setError(e instanceof Error ? e.message : "Não foi possível carregar seus estabelecimentos."));
  }, []);
  useEffect(load, [load]);

  const create = async () => {
    setSaving(true);
    setFormError(null);
    try {
      const est = await repository.createEstablishment(slug, name.trim(), type);
      navigate(`/painel/${est.slug}`);
    } catch (e) {
      setFormError(e instanceof BrandingError ? e.message : "Não foi possível criar. Tente de novo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <BrandScope theme={defaultTheme()} dark={false} className="min-h-dvh">
      <main className="mx-auto max-w-3xl px-4 py-8">
        <div className="mb-6 flex items-center gap-2">
          <div className="flex-1">
            <h1 className="brand-heading text-3xl font-bold">Meus estabelecimentos</h1>
            {!usingSupabase && <p className="text-sm text-muted">Modo demonstração: os dados ficam só neste navegador.</p>}
          </div>
          <SignOutButton />
        </div>

        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !list ? (
          <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        ) : list.length ? (
          <ul className="space-y-3">
            {list.map((est) => (
              <li key={est.id}>
                <BrandScope theme={est.branding.theme} dark={false} className="brand-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <BrandMark est={est} size={44} />
                    <div className="min-w-0">
                      <p className="brand-heading truncate font-semibold">{est.branding.info.tradeName}</p>
                      <p className="text-sm text-muted">/{est.slug}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <Link to={`/painel/${est.slug}`} className="col-span-2 sm:col-span-1"><Button full icon={<LayoutDashboard className="size-5" />}>Gerenciar</Button></Link>
                    <Link to={`/${est.slug}`}><Button full variant="outline" icon={<ExternalLink className="size-5" />}>Ver</Button></Link>
                    <Link to={`/painel/${est.slug}/identidade`}><Button full variant="outline" icon={<Palette className="size-5" />}>Personalizar</Button></Link>
                  </div>
                </BrandScope>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Você ainda não tem estabelecimentos" message="Cadastre o primeiro abaixo. Leva menos de um minuto." />
        )}

        <div className="mt-8">
          {creating ? (
            <form
              className="brand-card space-y-4 p-5"
              onSubmit={(e) => {
                e.preventDefault();
                create();
              }}
            >
              <h2 className="brand-heading text-xl font-semibold">Novo estabelecimento</h2>
              <Field
                label="Nome fantasia"
                value={name}
                maxLength={60}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slugTouched) setSlug(slugify(e.target.value));
                }}
              />
              <Field
                label="Endereço da página"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(slugify(e.target.value));
                }}
                hint={`Sua página: ${location.host}/${slug || "seu-negocio"}`}
              />
              <div>
                <label htmlFor="novo-tipo" className="mb-1.5 block font-medium">Tipo de negócio</label>
                <select id="novo-tipo" value={type} onChange={(e) => setType(e.target.value as BusinessType)} className="min-h-12 w-full rounded-xl border-2 border-line bg-surface px-4 text-base">
                  {Object.entries(BUSINESS_TYPES).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
                </select>
              </div>
              {formError && <p role="alert" className="text-danger">{formError}</p>}
              <div className="grid gap-2 sm:grid-cols-2">
                <Button type="button" variant="outline" onClick={() => setCreating(false)} disabled={saving}>Cancelar</Button>
                <Button type="submit" loading={saving} disabled={!name.trim() || slug.length < 3}>Criar</Button>
              </div>
            </form>
          ) : (
            <Button full variant="outline" icon={<Plus className="size-5" />} onClick={() => setCreating(true)}>
              Cadastrar estabelecimento
            </Button>
          )}
        </div>
      </main>
    </BrandScope>
  );
}
