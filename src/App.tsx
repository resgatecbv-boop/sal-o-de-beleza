import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { RequireAuth } from "./data/auth";
import { BrandingSettingsPage } from "./pages/admin/BrandingSettings";
import { PainelHomePage } from "./pages/admin/PainelHome";
import { HomePage } from "./pages/Home";
import { PublicLayout } from "./pages/public/PublicLayout";
import { BookingPage, ClientProfilePage, EstablishmentPage, StorePage } from "./pages/public/PublicPages";

// Roteador "data router": necessário para o useBlocker (aviso de alterações não salvas).
const router = createBrowserRouter([
  { path: "/", element: <HomePage /> },
  { path: "/painel", element: <RequireAuth><PainelHomePage /></RequireAuth> },
  { path: "/painel/:slug/identidade", element: <RequireAuth><BrandingSettingsPage /></RequireAuth> },
  {
    path: "/:slug",
    element: <PublicLayout />,
    children: [
      { index: true, element: <EstablishmentPage /> },
      { path: "agendar", element: <BookingPage /> },
      { path: "loja", element: <StorePage /> },
      { path: "perfil", element: <ClientProfilePage /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
