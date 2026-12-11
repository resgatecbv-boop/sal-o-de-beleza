// Service worker mínimo: permite instalar a PWA. Não faz cache agressivo
// para que mudanças de identidade visual apareçam imediatamente.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
