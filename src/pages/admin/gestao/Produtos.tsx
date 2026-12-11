import { AlertTriangle, History, ImagePlus, PackagePlus, Pencil, Plus, Save, ShoppingBag, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { processImageFile } from "../../../branding/images";
import { Badge, Button, EmptyState, ErrorState, Field, LoadingState, Modal, Select, Switch, Toast, type ToastData } from "../../../components/ui";
import { db, errorMessage, rpc, select } from "../../../data/api";
import { BUCKET, extFromDataUrl } from "../../../data/supabaseMapping";
import type { Foto, MovimentoEstoque, Produto, SituacaoProduto, Variacao } from "../../../data/types";
import { brl, fmtDateTime } from "../../../lib/format";
import { useLoad } from "../../../lib/useLoad";
import { PageHeader, useGestao } from "./GestaoLayout";

const SITUACAO: Record<SituacaoProduto, { label: string; tone: "ok" | "aviso" | "neutro" }> = {
  disponivel: { label: "Disponível", tone: "ok" },
  promocao: { label: "Em promoção", tone: "aviso" },
  indisponivel: { label: "Indisponível", tone: "neutro" },
};

const MOV: Record<MovimentoEstoque["tipo"], string> = {
  entrada: "Entrada",
  saida: "Saída",
  ajuste: "Ajuste (contagem)",
  reserva: "Reserva (pedido)",
  liberacao: "Reserva liberada",
  venda: "Venda",
  cancelamento: "Cancelamento (devolvido)",
};

export function ProdutosPage() {
  const { est, reloadResumo } = useGestao();
  const { data, error, reload } = useLoad(
    () => select<Produto[]>(db().from("produtos").select("*, produto_variacoes(*)").eq("estabelecimento_id", est.id).is("removido_em", null).order("nome")),
    [est.id],
  );
  const [edit, setEdit] = useState<Produto | "novo" | null>(null);
  const [ajuste, setAjuste] = useState<{ p: Produto; v: Variacao } | null>(null);
  const [hist, setHist] = useState<{ p: Produto; v: Variacao } | null>(null);
  const [remover, setRemover] = useState<Produto | null>(null);
  const [filtro, setFiltro] = useState<"todos" | "baixo">("todos");
  const [toast, setToast] = useState<ToastData | null>(null);
  const refresh = (msg?: string) => {
    if (msg) setToast({ kind: "sucesso", message: msg });
    reload();
    reloadResumo();
  };

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <LoadingState />;
  const baixo = (p: Produto) => p.produto_variacoes.some((v) => v.ativo && v.estoque <= p.estoque_minimo);
  const shown = data.filter((p) => filtro === "todos" || baixo(p));

  return (
    <>
      <PageHeader
        title="Produtos e estoque"
        text="Cadastre produtos, acompanhe o estoque e registre entradas, saídas e ajustes."
        action={<Button icon={<Plus className="size-5" />} onClick={() => setEdit("novo")}>Novo produto</Button>}
      />
      <div className="mb-4 flex gap-2">
        <Button variant={filtro === "todos" ? "brand" : "outline"} onClick={() => setFiltro("todos")}>Todos ({data.length})</Button>
        <Button variant={filtro === "baixo" ? "brand" : "outline"} onClick={() => setFiltro("baixo")}>Estoque baixo ({data.filter(baixo).length})</Button>
      </div>
      {shown.length ? (
        <ul className="space-y-3">
          {shown.map((p) => (
            <li key={p.id} className={`brand-card p-4 ${baixo(p) ? "ring-2 ring-[var(--b-danger)]" : ""}`}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface-alt">
                  {p.fotos[0] ? <img src={p.fotos[0].url} alt="" className="h-full w-full object-cover" /> : <ShoppingBag className="size-6 text-muted" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.nome} <Badge tone={SITUACAO[p.situacao].tone}>{SITUACAO[p.situacao].label}</Badge></p>
                  <p className="text-sm text-muted">
                    {p.categoria ? `${p.categoria} · ` : ""}
                    {brl(p.preco)}
                    {p.preco_promocional != null ? ` · promocional ${brl(p.preco_promocional)}` : ""} · mínimo {p.estoque_minimo} un.
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" icon={<Pencil className="size-4" />} onClick={() => setEdit(p)}>Editar</Button>
                  <button className="grid size-12 place-items-center rounded-full hover:bg-surface-alt" aria-label={`Remover ${p.nome}`} onClick={() => setRemover(p)}>
                    <Trash2 className="size-5" />
                  </button>
                </div>
              </div>
              <table className="mt-3 w-full text-sm">
                <thead className="text-left text-muted">
                  <tr><th className="py-1 font-medium">Variação</th><th className="font-medium">Estoque</th><th className="font-medium">Reservado</th><th className="font-medium">Livre</th><th /></tr>
                </thead>
                <tbody>
                  {p.produto_variacoes.filter((v) => v.ativo).sort((a, b) => a.ordem - b.ordem).map((v) => (
                    <tr key={v.id} className="border-t border-line">
                      <td className="py-2">{v.nome}</td>
                      <td className={v.estoque <= p.estoque_minimo ? "font-bold text-danger" : ""}>
                        {v.estoque <= p.estoque_minimo && <AlertTriangle className="mr-1 inline size-4" aria-label="Estoque baixo" />}
                        {v.estoque}
                      </td>
                      <td>{v.reservado}</td>
                      <td>{v.estoque - v.reservado}</td>
                      <td className="text-right whitespace-nowrap">
                        <button className="inline-flex min-h-11 items-center gap-1 px-2 font-medium text-brand-text" onClick={() => setAjuste({ p, v })}><PackagePlus className="size-4" /> Movimentar</button>
                        <button className="inline-flex min-h-11 items-center gap-1 px-2 font-medium text-brand-text" onClick={() => setHist({ p, v })}><History className="size-4" /> Histórico</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={filtro === "baixo" ? "Nenhum produto com estoque baixo" : "Nenhum produto cadastrado"} message={filtro === "todos" ? "Cadastre o primeiro produto para ele aparecer na loja." : undefined} />
      )}
      {edit && <ProdutoForm produto={edit === "novo" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); refresh("Produto salvo."); }} />}
      {ajuste && <AjusteModal {...ajuste} onClose={() => setAjuste(null)} onSaved={() => { setAjuste(null); refresh("Estoque atualizado."); }} />}
      {hist && <HistoricoModal {...hist} onClose={() => setHist(null)} />}
      {remover && (
        <Modal title="Remover produto?" onClose={() => setRemover(null)}>
          <p>{remover.nome} sai da loja. O histórico de vendas e de estoque é mantido.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => setRemover(null)}>Voltar</Button>
            <Button variant="danger" onClick={async () => {
              try {
                await rpc("remover_produto", { p_produto: remover.id });
                setRemover(null);
                refresh("Produto removido da loja.");
              } catch (e) {
                setRemover(null);
                setToast({ kind: "erro", message: errorMessage(e) });
              }
            }}>Remover</Button>
          </div>
        </Modal>
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}

interface VarEdit {
  id?: string;
  nome: string;
  estoque_inicial: number;
  estoque?: number;
}

function ProdutoForm({ produto, onClose, onSaved }: { produto: Produto | null; onClose: () => void; onSaved: () => void }) {
  const { est } = useGestao();
  const [f, setF] = useState({
    nome: produto?.nome ?? "",
    categoria: produto?.categoria ?? "",
    descricao: produto?.descricao ?? "",
    preco: produto ? String(produto.preco) : "",
    preco_promocional: produto?.preco_promocional != null ? String(produto.preco_promocional) : "",
    situacao: produto?.situacao ?? ("disponivel" as SituacaoProduto),
    estoque_minimo: String(produto?.estoque_minimo ?? 0),
    participa_pontos: produto?.participa_pontos ?? true,
  });
  const [fotos, setFotos] = useState<Foto[]>(produto?.fotos ?? []);
  const [vars, setVars] = useState<VarEdit[]>(
    produto ? produto.produto_variacoes.filter((v) => v.ativo).sort((a, b) => a.ordem - b.ordem).map((v) => ({ id: v.id, nome: v.nome, estoque_inicial: 0, estoque: v.estoque })) : [{ nome: "Único", estoque_inicial: 0 }],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const addFoto = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const res = await processImageFile("product", file);
      if (!res.image) throw new Error(res.check.errors[0] ?? "Imagem inválida.");
      const blob = await (await fetch(res.image.url)).blob();
      const path = `${est.id}/produtos/${crypto.randomUUID()}.${extFromDataUrl(res.image.url)}`;
      const { error } = await db().storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
      if (error) throw new Error("Não foi possível enviar a foto. Tente de novo.");
      const { data } = db().storage.from(BUCKET).getPublicUrl(path);
      setFotos((x) => [...x, { url: data.publicUrl, width: res.image!.width, height: res.image!.height }]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await rpc("salvar_produto", {
        p_est: est.id,
        p: {
          id: produto?.id,
          ...f,
          preco: f.preco.replace(",", "."),
          preco_promocional: f.preco_promocional.replace(",", ".") || null,
          estoque_minimo: f.estoque_minimo || 0,
          fotos,
          variacoes: vars.map((v) => ({ id: v.id, nome: v.nome, estoque_inicial: v.estoque_inicial })),
        },
      }, "Não foi possível salvar o produto.");
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={produto ? "Editar produto" : "Novo produto"} onClose={onClose}>
      <div className="space-y-3">
        <Field label="Nome" value={f.nome} maxLength={100} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        <Field label="Categoria" value={f.categoria} maxLength={60} placeholder="Ex.: Cabelo, Unhas, Pele" onChange={(e) => setF({ ...f, categoria: e.target.value })} />
        <Field label="Descrição" multiline value={f.descricao} maxLength={1000} onChange={(e) => setF({ ...f, descricao: e.target.value })} />
        <div>
          <p className="mb-1.5 font-medium">Fotos (até 6)</p>
          <div className="flex flex-wrap gap-2">
            {fotos.map((ft, i) => (
              <div key={ft.url} className="relative size-20 overflow-hidden rounded-xl">
                <img src={ft.url} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
                <button className="absolute top-0.5 right-0.5 grid size-8 place-items-center rounded-full bg-black/60 text-white" aria-label="Remover foto" onClick={() => setFotos(fotos.filter((x) => x !== ft))}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
            {fotos.length < 6 && (
              <button className="grid size-20 place-items-center rounded-xl border-2 border-dashed border-line text-muted" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label="Adicionar foto">
                <ImagePlus className={`size-6 ${uploading ? "animate-pulse" : ""}`} />
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) addFoto(file); }} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Preço de venda (R$)" inputMode="decimal" value={f.preco} onChange={(e) => setF({ ...f, preco: e.target.value })} />
          <Field label="Preço promocional (R$)" inputMode="decimal" value={f.preco_promocional} placeholder="Opcional" onChange={(e) => setF({ ...f, preco_promocional: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Situação" value={f.situacao} onChange={(e) => setF({ ...f, situacao: e.target.value as SituacaoProduto })}>
            <option value="disponivel">Disponível</option>
            <option value="promocao">Em promoção</option>
            <option value="indisponivel">Indisponível</option>
          </Select>
          <Field label="Estoque mínimo" type="number" min={0} inputMode="numeric" value={f.estoque_minimo} onChange={(e) => setF({ ...f, estoque_minimo: e.target.value })} hint="Você recebe um aviso ao chegar nele." />
        </div>
        <fieldset className="space-y-2">
          <legend className="font-medium">Variações (tamanho, cor, modelo)</legend>
          <p className="text-sm text-muted">Sem variações? Deixe só "Único". O estoque de itens já cadastrados muda em "Movimentar".</p>
          {vars.map((v, i) => (
            <div key={v.id ?? `n${i}`} className="flex items-end gap-2">
              <Field className="flex-1" id={`v-nome-${i}`} label="Nome da variação" value={v.nome} maxLength={60} onChange={(e) => setVars(vars.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))} />
              {v.id ? (
                <p className="mb-3 w-28 text-sm text-muted">Estoque: {v.estoque}</p>
              ) : (
                <Field className="w-28" id={`v-qtd-${i}`} label="Estoque inicial" type="number" min={0} inputMode="numeric" value={v.estoque_inicial} onChange={(e) => setVars(vars.map((x, j) => (j === i ? { ...x, estoque_inicial: Number(e.target.value) } : x)))} />
              )}
              {vars.length > 1 && (
                <button className="mb-0.5 grid size-12 place-items-center rounded-full hover:bg-surface-alt" aria-label="Remover variação" onClick={() => setVars(vars.filter((_, j) => j !== i))}>
                  <Trash2 className="size-5" />
                </button>
              )}
            </div>
          ))}
          <Button variant="ghost" icon={<Plus className="size-4" />} onClick={() => setVars([...vars, { nome: "", estoque_inicial: 0 }])}>Adicionar variação</Button>
        </fieldset>
        <Switch checked={f.participa_pontos} onChange={(v) => setF({ ...f, participa_pontos: v })} label="Gera pontos para o cliente" />
        {error && <p role="alert" className="text-danger">{error}</p>}
        <Button full loading={busy} disabled={uploading} icon={<Save className="size-5" />} onClick={save}>Salvar produto</Button>
      </div>
    </Modal>
  );
}

function AjusteModal({ p, v, onClose, onSaved }: { p: Produto; v: Variacao; onClose: () => void; onSaved: () => void }) {
  const [tipo, setTipo] = useState<"entrada" | "saida" | "ajuste">("entrada");
  const [qtd, setQtd] = useState("");
  const [motivo, setMotivo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title={`Movimentar: ${p.nome}${v.nome !== "Único" ? ` — ${v.nome}` : ""}`} onClose={onClose}>
      <p className="mb-3 text-muted">Estoque atual: <strong className="text-ink">{v.estoque}</strong> ({v.reservado} reservado em pedidos)</p>
      <div className="space-y-3">
        <Select label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
          <option value="entrada">Entrada (chegou mercadoria)</option>
          <option value="saida">Saída (uso interno, perda, quebra)</option>
          <option value="ajuste">Ajuste (contei e o estoque real é...)</option>
        </Select>
        <Field label={tipo === "ajuste" ? "Quantidade contada" : "Quantidade"} type="number" min={0} inputMode="numeric" value={qtd} onChange={(e) => setQtd(e.target.value)} />
        <Field label="Motivo" value={motivo} maxLength={200} placeholder="Ex.: compra do fornecedor, nota 123" onChange={(e) => setMotivo(e.target.value)} />
        {error && <p role="alert" className="text-danger">{error}</p>}
        <Button full loading={busy} disabled={qtd === ""} onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await rpc("ajustar_estoque", { p_variacao: v.id, p_tipo: tipo, p_quantidade: Number(qtd), p_motivo: motivo });
            onSaved();
          } catch (e) {
            setError(errorMessage(e));
            setBusy(false);
          }
        }}>Registrar</Button>
      </div>
    </Modal>
  );
}

function HistoricoModal({ p, v, onClose }: { p: Produto; v: Variacao; onClose: () => void }) {
  const { data, error } = useLoad(() => select<MovimentoEstoque[]>(db().from("estoque_movimentos").select("*").eq("variacao_id", v.id).order("id", { ascending: false }).limit(200)), [v.id]);
  return (
    <Modal title={`Histórico: ${p.nome}${v.nome !== "Único" ? ` — ${v.nome}` : ""}`} onClose={onClose}>
      {error ? <ErrorState message={error} /> : !data ? <LoadingState /> : data.length ? (
        <ul className="divide-y divide-line">
          {data.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{MOV[m.tipo]}</p>
                <p className="text-sm text-muted">{fmtDateTime(m.criado_em)}{m.motivo ? ` · ${m.motivo}` : ""}</p>
              </div>
              <div className="text-right">
                <p className={`font-bold ${["reserva", "liberacao"].includes(m.tipo) ? "text-muted" : m.quantidade > 0 ? "text-success" : "text-danger"}`}>
                  {m.quantidade > 0 && !["reserva", "liberacao"].includes(m.tipo) ? "+" : ""}{m.quantidade}
                </p>
                <p className="text-xs text-muted">fica {m.estoque_apos}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">Nenhuma movimentação ainda.</p>
      )}
    </Modal>
  );
}
