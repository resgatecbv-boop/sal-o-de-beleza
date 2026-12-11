import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { RequireAuth } from "./data/auth";
import { BrandingSettingsPage } from "./pages/admin/BrandingSettings";
import { AgendaPage } from "./pages/admin/gestao/Agenda";
import { ClientesPage } from "./pages/admin/gestao/Clientes";
import { ConfiguracoesPage } from "./pages/admin/gestao/Configuracoes";
import { GestaoLayout } from "./pages/admin/gestao/GestaoLayout";
import { MensagensPage } from "./pages/admin/gestao/Mensagens";
import { PedidosPage } from "./pages/admin/gestao/Pedidos";
import { PontosPage } from "./pages/admin/gestao/Pontos";
import { ProdutosPage } from "./pages/admin/gestao/Produtos";
import { ResumoPage } from "./pages/admin/gestao/Resumo";
import { PainelHomePage } from "./pages/admin/PainelHome";
import { HomePage } from "./pages/Home";
import { PublicLayout } from "./pages/public/PublicLayout";
import { BookingPage, CheckoutPage, ClientProfilePage, EstablishmentPage, StorePage, TermsPage } from "./pages/public/PublicPages";

// Roteador "data router": necessário para o useBlocker (aviso de alterações não salvas).
const router = createBrowserRouter([
  { path: "/", element: <HomePage /> },
  { path: "/painel", element: <RequireAuth><PainelHomePage /></RequireAuth> },
  { path: "/painel/:slug/identidade", element: <RequireAuth><BrandingSettingsPage /></RequireAuth> },
  {
    path: "/painel/:slug",
    element: <RequireAuth><GestaoLayout /></RequireAuth>,
    children: [
      { index: true, element: <ResumoPage /> },
      { path: "agenda", element: <AgendaPage /> },
      { path: "pedidos", element: <PedidosPage /> },
      { path: "produtos", element: <ProdutosPage /> },
      { path: "clientes", element: <ClientesPage /> },
      { path: "pontos", element: <PontosPage /> },
      { path: "mensagens", element: <MensagensPage /> },
      { path: "configuracoes", element: <ConfiguracoesPage /> },
    ],
  },
  {
    path: "/:slug",
    element: <PublicLayout />,
    children: [
      { index: true, element: <EstablishmentPage /> },
      { path: "agendar", element: <BookingPage /> },
      { path: "loja", element: <StorePage /> },
      { path: "loja/finalizar", element: <CheckoutPage /> },
      { path: "termos", element: <TermsPage /> },
      { path: "perfil", element: <ClientProfilePage /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
