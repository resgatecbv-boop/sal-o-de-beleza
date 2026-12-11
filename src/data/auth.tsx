import type { Session } from "@supabase/supabase-js";
import { LogOut, Mail, MailCheck } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { defaultTheme } from "../branding/defaults";
import { BrandScope } from "../components/BrandScope";
import { Button, Field, LoadingState } from "../components/ui";
import { supabase } from "./supabase";

export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

export function SignOutButton({ full }: { full?: boolean }) {
  if (!supabase) return null;
  return (
    <Button variant="ghost" full={full} icon={<LogOut className="size-5" />} onClick={() => supabase!.auth.signOut()}>
      Sair
    </Button>
  );
}

/** Entrada por link no e-mail: sem senha para lembrar. */
export function LoginCard({ title = "Entrar no painel", text = "Digite seu e-mail. Vamos enviar um link para você entrar, sem precisar de senha." }: { title?: string; text?: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"inicio" | "enviando" | "enviado" | "erro">("inicio");
  const [error, setError] = useState("");
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const send = async () => {
    setState("enviando");
    const { error } = await supabase!.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.href },
    });
    if (error) {
      setError(/rate|limit/i.test(error.message) ? "Muitas tentativas. Aguarde um minuto e tente de novo." : "Não foi possível enviar o link. Confira o e-mail e tente de novo.");
      setState("erro");
    } else setState("enviado");
  };

  return (
      <div className="brand-card w-full max-w-md p-6">
        {state === "enviado" ? (
          <div role="status" className="flex flex-col items-center gap-3 text-center">
            <MailCheck className="size-12 text-success" aria-hidden />
            <h1 className="brand-heading text-2xl font-bold">Confira seu e-mail</h1>
            <p className="text-muted">Enviamos um link de acesso para <strong className="text-ink">{email.trim()}</strong>. Abra o e-mail neste aparelho e toque no link.</p>
            <Button variant="outline" onClick={() => setState("inicio")}>Usar outro e-mail</Button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (valid) send();
            }}
            className="space-y-4"
          >
            <h1 className="brand-heading text-2xl font-bold">{title}</h1>
            <p className="text-muted">{text}</p>
            <Field label="E-mail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={state === "erro" ? error : undefined} />
            <Button type="submit" full disabled={!valid} loading={state === "enviando"} icon={<Mail className="size-5" />}>
              Enviar link de acesso
            </Button>
          </form>
        )}
      </div>
  );
}

function LoginScreen() {
  return (
    <BrandScope theme={defaultTheme()} dark={false} className="grid min-h-dvh place-items-center p-4">
      <LoginCard />
    </BrandScope>
  );
}

/** Exige login quando o Supabase está configurado. No modo demonstração, libera. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const session = useSession();
  if (!supabase) return <>{children}</>;
  if (session === undefined)
    return (
      <BrandScope theme={defaultTheme()} dark={false} className="min-h-dvh">
        <LoadingState label="Verificando acesso..." />
      </BrandScope>
    );
  if (!session) return <LoginScreen />;
  return <>{children}</>;
}
