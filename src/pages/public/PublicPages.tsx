import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EstablishmentHome, type ServiceSummary } from "../../components/EstablishmentView";
import { db, select } from "../../data/api";
import { supabase } from "../../data/supabase";
import type { Servico } from "../../data/types";
import { useEstablishment } from "./PublicLayout";

export { BookingPage } from "./Agendar";
export { CheckoutPage, StorePage } from "./Loja";
export { ClientProfilePage } from "./Perfil";
export { TermsPage } from "./Termos";

export function EstablishmentPage() {
  const { est } = useEstablishment();
  const navigate = useNavigate();
  const [services, setServices] = useState<ServiceSummary[] | undefined>(supabase ? undefined : []);
  useEffect(() => {
    if (!supabase) return;
    select<Servico[]>(db().from("servicos").select("*").eq("estabelecimento_id", est.id).eq("ativo", true).order("nome"))
      .then((rows) => setServices(rows.map((s) => ({ id: s.id, name: s.nome, minutes: s.duracao_min, price: Number(s.preco) }))))
      .catch(() => setServices([]));
  }, [est.id]);
  return <EstablishmentHome est={est} services={services} onBook={() => navigate(`/${est.slug}/agendar`)} />;
}
