import { AlertTriangle, CheckCircle2, Inbox, Loader2, RefreshCw, X } from "lucide-react";
import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

type Variant = "brand" | "outline" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  brand: "brand-btn hover:brightness-110 active:brightness-95",
  outline: "border-2 border-line bg-surface text-ink hover:bg-surface-alt rounded-btn",
  ghost: "text-brand-text hover:bg-brand-soft rounded-btn border-2 border-transparent",
  danger: "border-2 border-danger text-danger bg-surface hover:bg-surface-alt rounded-btn",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  loading?: boolean;
  icon?: ReactNode;
  full?: boolean;
}

/** Botão grande (mínimo 48 px de altura) para facilitar o toque no celular. */
export function Button({ variant = "brand", loading, icon, full, children, className = "", disabled, ...rest }: ButtonProps) {
  return (
    <button
      className={`inline-flex min-h-12 items-center justify-center gap-2 px-5 text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${full ? "w-full" : ""} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  multiline?: boolean;
}

export function Field({ label, hint, error, multiline, id, className = "", ...rest }: FieldProps) {
  const fid = id ?? `f-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const cls = `w-full rounded-xl border-2 bg-surface px-4 py-3 text-base text-ink placeholder:text-muted focus:border-brand ${error ? "border-danger" : "border-line"}`;
  return (
    <div className={className}>
      <label htmlFor={fid} className="mb-1.5 block font-medium">
        {label}
      </label>
      {multiline ? (
        <textarea
          id={fid}
          rows={3}
          className={cls}
          value={rest.value as string}
          onChange={rest.onChange as never}
          placeholder={rest.placeholder}
          maxLength={rest.maxLength}
        />
      ) : (
        <input id={fid} className={`${cls} min-h-12`} aria-invalid={!!error} {...rest} />
      )}
      {error ? (
        <p className="mt-1 text-sm text-danger">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-sm text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`mt-0.5 inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition ${checked ? "bg-brand" : "bg-line"}`}
      >
        <span className={`size-6 rounded-full bg-white shadow transition ${checked ? "translate-x-6" : ""}`} />
      </button>
      <span>
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden />;
}

export function LoadingState({ label = "Carregando..." }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-16 text-muted">
      <Loader2 className="size-8 animate-spin text-brand-text" aria-hidden />
      <p>{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="brand-card mx-auto flex max-w-md flex-col items-center gap-3 p-8 text-center">
      <AlertTriangle className="size-10 text-danger" aria-hidden />
      <p className="text-lg font-semibold">Algo deu errado</p>
      <p className="text-muted">{message}</p>
      {onRetry && (
        <Button variant="outline" icon={<RefreshCw className="size-5" />} onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border-2 border-dashed border-line px-6 py-12 text-center">
      <Inbox className="size-10 text-muted" aria-hidden />
      <p className="text-lg font-semibold">{title}</p>
      {message && <p className="max-w-sm text-muted">{message}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export interface ToastData {
  kind: "sucesso" | "erro";
  message: string;
}

export function Toast({ toast, onClose }: { toast: ToastData | null; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, toast.kind === "erro" ? 7000 : 4000);
    return () => clearTimeout(t);
  }, [toast, onClose]);
  if (!toast) return null;
  const ok = toast.kind === "sucesso";
  return (
    <div
      role={ok ? "status" : "alert"}
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-surface p-4 text-ink shadow-2xl ring-2 sm:bottom-6"
      style={{ ["--tw-ring-color" as string]: ok ? "var(--b-success)" : "var(--b-danger)" }}
    >
      {ok ? <CheckCircle2 className="size-6 shrink-0 text-success" /> : <AlertTriangle className="size-6 shrink-0 text-danger" />}
      <p className="flex-1">{toast.message}</p>
      <button onClick={onClose} className="grid size-10 place-items-center rounded-full hover:bg-surface-alt" aria-label="Fechar aviso">
        <X className="size-5" />
      </button>
    </div>
  );
}

const TONES = {
  ok: "bg-[color-mix(in_srgb,var(--b-success)_15%,transparent)] text-success",
  aviso: "bg-amber-100 text-amber-900",
  erro: "bg-[color-mix(in_srgb,var(--b-danger)_15%,transparent)] text-danger",
  neutro: "bg-surface-alt text-muted",
} as const;

export function Badge({ tone = "neutro", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-medium ${TONES[tone]}`}>{children}</span>;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}

export function Select({ label, error, hint, id, className = "", children, ...rest }: SelectProps) {
  const fid = id ?? `s-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <div className={className}>
      <label htmlFor={fid} className="mb-1.5 block font-medium">
        {label}
      </label>
      <select
        id={fid}
        aria-invalid={!!error}
        className={`min-h-12 w-full rounded-xl border-2 bg-surface px-4 text-base text-ink ${error ? "border-danger" : "border-line"}`}
        {...rest}
      >
        {children}
      </select>
      {error ? <p className="mt-1 text-sm text-danger">{error}</p> : hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function Checkbox({ checked, onChange, label, error, children }: { checked: boolean; onChange: (v: boolean) => void; label?: string; error?: string; children?: ReactNode }) {
  return (
    <div>
      <label className="flex min-h-12 cursor-pointer items-start gap-3 py-2">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-[var(--b-primary)]" aria-invalid={!!error} />
        <span>{children ?? label}</span>
      </label>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

/** Janela sobre a página (no celular, ocupa a parte de baixo da tela). */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-surface p-5 text-ink shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center gap-2">
          <h2 className="brand-heading flex-1 text-xl font-semibold">{title}</h2>
          <button onClick={onClose} className="grid size-11 place-items-center rounded-full hover:bg-surface-alt" aria-label="Fechar">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Abas roláveis (cabem no celular). */
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; badge?: number }[]; value: T; onChange: (t: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="-mx-4 mb-5 flex gap-1 overflow-x-auto px-4 pb-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-btn px-4 font-medium ${value === t.id ? "bg-brand text-on-brand" : "bg-surface-alt hover:brightness-95"}`}
        >
          {t.label}
          {!!t.badge && <span className={`rounded-full px-2 text-xs font-bold ${value === t.id ? "bg-surface text-brand-text" : "bg-brand text-on-brand"}`}>{t.badge}</span>}
        </button>
      ))}
    </div>
  );
}

export function StatCard({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: "aviso" | "erro" }) {
  return (
    <div className={`brand-card p-4 ${tone === "erro" ? "ring-2 ring-[var(--b-danger)]" : tone === "aviso" ? "ring-2 ring-amber-400" : ""}`}>
      <p className="text-sm text-muted">{label}</p>
      <p className="brand-heading mt-1 text-2xl font-bold">{value}</p>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
    </div>
  );
}
