import { ExternalLink, LayoutDashboard, Palette } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BUSINESS_TYPES, defaultTheme } from "../branding/defaults";
import type { Establishment } from "../branding/types";
import { BrandScope } from "../components/BrandScope";
import { BrandMark } from "../components/EstablishmentView";
import { Button, EmptyState, ErrorState, Skeleton } from "../components/ui";
import { repository } from "../data";

/** Lista de estabelecimentos. Cada cartão usa a identidade do próprio estabelecimento. */
export function HomePage() {
  const [list, setList] = useState<Establishment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => {
    setError(null);
    setList(null);
    repository.list().then(setList).catch(() => setError("Não conseguimos carregar a lista. Verifique sua internet."));
  };
  useEffect(load, []);

  return (
    <BrandScope theme={defaultTheme()} dark={false} className="min-h-dvh">
      <main className="mx-auto max-w-4xl px-4 py-10">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <h1 className="brand-heading text-3xl font-bold">Estabelecimentos</h1>
            <p className="mt-1 text-muted">Cada estabelecimento tem a sua própria identidade visual.</p>
          </div>
          <Link to="/painel">
            <Button variant="outline" icon={<LayoutDashboard className="size-5" />}>Área do estabelecimento</Button>
          </Link>
        </div>
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !list ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-44" />)}
          </div>
        ) : !list.length ? (
          <EmptyState title="Nenhum estabelecimento cadastrado" />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {list.map((est) => (
              <li key={est.id}>
                <BrandScope theme={est.branding.theme} dark={false} className="brand-card overflow-hidden">
                  <div className="h-3" style={{ background: "linear-gradient(90deg, var(--b-primary), var(--b-secondary))" }} />
                  <div className="p-5">
                    <div className="flex items-center gap-3">
                      <BrandMark est={est} size={48} />
                      <div className="min-w-0">
                        <p className="brand-heading truncate text-lg font-semibold">{est.branding.info.tradeName}</p>
                        <p className="text-sm text-muted">
                          {BUSINESS_TYPES[est.branding.info.businessType].label}
                          {est.branding.usingDefaultTheme && " · tema padrão"}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <Link to={`/${est.slug}`}>
                        <Button full icon={<ExternalLink className="size-5" />}>Ver página</Button>
                      </Link>
                      <Link to={`/painel/${est.slug}/identidade`}>
                        <Button full variant="outline" icon={<Palette className="size-5" />}>Personalizar</Button>
                      </Link>
                    </div>
                  </div>
                </BrandScope>
              </li>
            ))}
          </ul>
        )}
      </main>
    </BrandScope>
  );
}
