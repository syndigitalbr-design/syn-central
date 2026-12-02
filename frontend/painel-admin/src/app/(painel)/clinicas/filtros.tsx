"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

type Opcao = [string, string];

const estilo =
  "cursor-pointer rounded-full border-2 border-contorno bg-superficie px-3 py-1.5 text-sm font-bold hover:bg-superficie-2 focus:border-tinta/40 focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--tinta)_10%,transparent)] focus:outline-none";

/** Busca e filtros da lista de clínicas: aplicam sozinhos (a busca espera você parar de digitar). */
export function FiltrosClinicas({ nichos, status }: { nichos: Opcao[]; status: Opcao[] }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const [busca, setBusca] = useState(params.get("busca") ?? "");
  const [carregando, iniciar] = useTransition();

  const aplicar = (chave: string, valor: string) => {
    const p = new URLSearchParams(params.toString());
    if (valor) p.set(chave, valor);
    else p.delete(chave);
    iniciar(() => router.replace(`${caminho}${p.size ? `?${p}` : ""}`, { scroll: false }));
  };

  // busca: aplica 300 ms depois da última tecla
  useEffect(() => {
    if (busca === (params.get("busca") ?? "")) return;
    const t = setTimeout(() => aplicar("busca", busca.trim()), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage à digitação
  }, [busca]);

  const select = (chave: string, rotulo: string, opcoes: Opcao[]) => (
    <select
      aria-label={rotulo}
      value={params.get(chave) ?? ""}
      onChange={(e) => aplicar(chave, e.target.value)}
      className={`${estilo} ${params.get(chave) ? "bg-acao text-[#211d3a] hover:bg-acao" : ""}`}
    >
      <option value="">{rotulo}</option>
      {opcoes.map(([v, t]) => (
        <option key={v} value={v}>{t}</option>
      ))}
    </select>
  );

  const temFiltro = ["busca", "status", "nicho", "whatsapp", "ia", "ordem"].some((k) => params.get(k));

  return (
    <div className={`mb-3 flex flex-wrap items-center gap-2 transition-opacity ${carregando ? "opacity-60" : ""}`}>
      <label className="relative w-full sm:w-72">
        <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-suave" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar nome, nicho, plano, valor, situação ou telefone…"
          aria-label="Buscar cliente"
          className="w-full rounded-full border-2 border-contorno bg-superficie py-1.5 pr-3 pl-9 text-sm"
        />
      </label>
      {select("status", "Situação", status)}
      {select("nicho", "Área", nichos)}
      {select("whatsapp", "WhatsApp", [
        ["conectado", "Conectado"],
        ["desconectado", "Desconectado"],
        ["sem", "Sem WhatsApp"],
      ])}
      {select("ia", "IA", [
        ["ligada", "IA ligada"],
        ["desligada", "IA desligada"],
      ])}
      {select("ordem", "Ordem: a nossa (arrastar)", [
        ["nome", "Nome (A–Z)"],
        ["novas", "Mais novas"],
        ["mensalidade", "Maior mensalidade"],
      ])}
      {temFiltro && (
        <button
          type="button"
          onClick={() => {
            setBusca("");
            iniciar(() => router.replace(caminho, { scroll: false }));
          }}
          className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-bold text-tinta-suave hover:bg-superficie-2 hover:text-tinta"
        >
          <X aria-hidden className="size-4" /> Limpar
        </button>
      )}
    </div>
  );
}
