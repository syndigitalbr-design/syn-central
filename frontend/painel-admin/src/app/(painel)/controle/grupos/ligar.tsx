"use client";

import { useContext, useState } from "react";
import { Search } from "lucide-react";
import { SomenteLeitura, type Resultado } from "@/components/formulario";
import { Aviso } from "@/components/ui";

type Opcao = { valor: string; nome: string };

/** Ligar ao painel um grupo do WhatsApp que já existe: escolhe o número, vê os grupos e liga. */
export function LigarGrupo({
  origens,
  clientes,
  funcoes,
  listar,
  ligar,
}: {
  origens: Opcao[];
  clientes: Opcao[];
  funcoes: Opcao[];
  listar: (origem: string) => Promise<{ grupos?: { id: string; nome: string; membros: number | null }[]; erro?: string }>;
  ligar: (d: { origem: string; jid: string; nome: string; funcao: string; clinicaId?: string }) => Promise<Resultado>;
}) {
  const somenteLeitura = useContext(SomenteLeitura);
  const [origem, setOrigem] = useState(origens[0]?.valor ?? "");
  const [grupos, setGrupos] = useState<{ id: string; nome: string; membros: number | null }[] | null>(null);
  const [jid, setJid] = useState("");
  const [funcao, setFuncao] = useState("avisos");
  const [clinicaId, setClinicaId] = useState("");
  const [r, setR] = useState<Resultado>(null);
  const [ocupado, setOcupado] = useState(false);
  const obrigatorio = funcao === "alerta_humano" || funcao === "avisos" || funcao === "ia_dono";
  const campo = "rounded-xl border-2 border-contorno bg-superficie px-3 py-2";

  if (!origens.length) return <p className="text-sm text-tinta-suave">Conecte o número da SYN (aba Número da SYN) ou o WhatsApp de um cliente primeiro.</p>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="mb-1 block text-sm font-bold">Por qual número</span>
          <select value={origem} onChange={(e) => (setOrigem(e.target.value), setGrupos(null), setJid(""))} className={campo}>
            {origens.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.nome}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="botao botao-secundario"
          disabled={ocupado}
          onClick={async () => {
            setOcupado(true);
            setR(null);
            const x = await listar(origem);
            setOcupado(false);
            if (x.erro) setR({ erro: x.erro });
            else setGrupos(x.grupos ?? []);
          }}
        >
          <Search aria-hidden className="size-4" /> {ocupado && !grupos ? "Buscando…" : "Ver grupos desse número"}
        </button>
      </div>
      {grupos && (
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const g = grupos.find((x) => x.id === jid);
            if (!g) return;
            setOcupado(true);
            const x = await ligar({ origem, jid, nome: g.nome, funcao, clinicaId: clinicaId || undefined });
            setOcupado(false);
            setR(x);
            if (x?.ok) setGrupos(null);
          }}
        >
          {grupos.length === 0 ? (
            <p className="text-sm text-tinta-suave">Esse número não está em nenhum grupo.</p>
          ) : (
            <label className="block">
              <span className="mb-1 block text-sm font-bold">Grupo</span>
              <select required value={jid} onChange={(e) => setJid(e.target.value)} className={`${campo} w-full`}>
                <option value="">Escolha…</option>
                {grupos.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nome}
                    {g.membros ? ` (${g.membros} pessoas)` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <label className="block">
              <span className="mb-1 block text-sm font-bold">Função</span>
              <select value={funcao} onChange={(e) => setFuncao(e.target.value)} className={campo}>
                {funcoes.map((f) => (
                  <option key={f.valor} value={f.valor}>
                    {f.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-bold">Cliente {obrigatorio ? "(obrigatório)" : "(opcional)"}</span>
              <select value={clinicaId} onChange={(e) => setClinicaId(e.target.value)} className={campo} required={obrigatorio}>
                <option value="">Nenhum</option>
                {clientes.map((c) => (
                  <option key={c.valor} value={c.valor}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {grupos.length > 0 && (
            <button type="submit" className="botao botao-primario" disabled={ocupado || !jid || somenteLeitura}>
              Ligar ao painel
            </button>
          )}
        </form>
      )}
      {r?.erro && <Aviso tipo="erro">{r.erro}</Aviso>}
      {r?.ok && <Aviso tipo="ok">{r.ok}</Aviso>}
    </div>
  );
}
