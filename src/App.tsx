import { BrowserRouter, Route, Routes } from "react-router-dom";
import { BrandingSettingsPage } from "./pages/admin/BrandingSettings";
import { HomePage } from "./pages/Home";
import { PublicLayout } from "./pages/public/PublicLayout";
import { BookingPage, ClientProfilePage, EstablishmentPage, StorePage } from "./pages/public/PublicPages";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/painel/:slug/identidade" element={<BrandingSettingsPage />} />
        <Route path="/:slug" element={<PublicLayout />}>
          <Route index element={<EstablishmentPage />} />
          <Route path="agendar" element={<BookingPage />} />
          <Route path="loja" element={<StorePage />} />
          <Route path="perfil" element={<ClientProfilePage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
