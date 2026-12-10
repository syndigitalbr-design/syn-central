"use client";

import { useContext, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, FlaskConical, Search, UserX, Users, X } from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import { acaoAlternarGrupo, acaoContatoPessoal, acaoModoGrupos, acaoSoGrupos } from "./acoes";

type Modo = "nenhum" | "todos" | "escolhidos";
const MODOS: [Modo, string, string][] = [
  ["nenhum", "Nenhum grupo", "A IA não responde em grupo nenhum (padrão)"],
  ["todos", "Todos os grupos", "Responde em todos; você desliga os que não quer"],
  ["escolhidos", "Só os que eu escolher", "Não responde em grupo, menos nos que você ligar"],
];
const fone = (n: string) => {
  const d = n.replace(/\D/g, "").replace(/^55/, "");
  return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : n;
};

function Chave({ ligado, mudar, rotulo, travado }: { ligado: boolean; mudar: () => void; rotulo: string; travado?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      aria-label={rotulo}
      disabled={travado}
      onClick={mudar}
      className={`relative h-7 w-12 shrink-0 rounded-full border-2 border-contorno transition disabled:opacity-40 ${ligado ? "bg-ok" : "bg-superficie-2"}`}
    >
      <span className={`absolute top-0.5 size-5 rounded-full border-2 border-contorno bg-white transition-all ${ligado ? "left-5" : "left-0.5"}`} />
    </button>
  );
}

/**
 * QUEM A IA RESPONDE (09/12/2026): grupos (nenhum / todos / escolhidos, com chave em cada um) e
 * contatos pessoais que a IA nunca responde (escolhe dos contatos ou digita o número).
 */
export function QuemResponde({
  clinicaId,
  modo,
  soGrupos,
  grupos,
  pessoais,
  contatos,
}: {
  clinicaId: string;
  modo: Modo;
  soGrupos: boolean;
  grupos: { id: string; nome: string; membros: number | null; ligado: boolean }[];
  pessoais: { numero: string; nome: string | null }[];
  contatos: { telefone: string; nome: string | null }[];
}) {
  const router = useRouter();
  const somenteLeitura = useContext(SomenteLeitura);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, comecar] = useTransition();
  const [buscaGrupo, setBuscaGrupo] = useState("");
  const [buscaContato, setBuscaContato] = useState("");
  const [numero, setNumero] = useState("");
  const fazer = (fn: () => Promise<string | null>) =>
    comecar(async () => {
      const e = await fn();
      setErro(e);
      if (!e) router.refresh();
    });

  const gruposVistos = grupos.filter((g) => g.nome.toLowerCase().includes(buscaGrupo.toLowerCase()));
  const ligados = grupos.filter((g) => g.ligado).length;
  const ligadosTeste = modo === "nenhum" ? 0 : ligados;
  const bloqueadosSet = useMemo(() => new Set(pessoais.map((p) => p.numero.replace(/\D/g, "").slice(-8))), [pessoais]);
  const sugestoes = buscaContato.trim()
    ? contatos
        .filter((c) => !bloqueadosSet.has(c.telefone.replace(/\D/g, "").slice(-8)))
        .filter((c) => `${c.nome ?? ""} ${c.telefone}`.toLowerCase().includes(buscaContato.toLowerCase().replace(/[()\s-]/g, "")) || (c.nome ?? "").toLowerCase().includes(buscaContato.toLowerCase()))
        .slice(0, 8)
    : [];

  return (
    <div className="space-y-4">
      {erro && <p className="rounded-xl bg-falha/15 px-3 py-2 text-sm font-bold text-falha">{erro}</p>}

      {/* TESTAR SÓ NOS GRUPOS */}
      <section className={`cartao flex flex-wrap items-center gap-3 p-4 ${soGrupos ? "border-[#b4403a] bg-[#b4403a]/10" : ""}`}>
        <FlaskConical className="size-6 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <h3 className="font-titulo text-lg font-extrabold">Testar a IA só nos grupos</h3>
          <p className="text-sm text-tinta-suave">
            Ligado, a IA responde <b>só nos grupos liberados abaixo</b> e <b>ninguém no privado</b> recebe resposta. Bom para testar: crie um
            grupo com a equipe, libere só ele em &quot;Só os que eu escolher&quot; e converse com a IA lá.
          </p>
          {soGrupos && (
            <p className="mt-1 text-sm font-bold text-[#8f2f2a]">
              Modo teste ligado: {ligadosTeste === 0 ? "nenhum grupo liberado, então a IA não responde ninguém." : `a IA responde só em ${ligadosTeste} grupo${ligadosTeste > 1 ? "s" : ""}; clientes no privado ficam sem resposta.`}
            </p>
          )}
        </div>
        <Chave
          ligado={soGrupos}
          rotulo="Testar a IA só nos grupos"
          travado={ocupado || somenteLeitura}
          mudar={() => {
            if (!soGrupos && !confirm("Ligar o modo teste? A IA para de responder TODOS os contatos no privado e responde só nos grupos liberados.")) return;
            fazer(() => acaoSoGrupos(clinicaId, !soGrupos));
          }}
        />
      </section>

      {/* GRUPOS */}
      <section className="cartao space-y-3 p-4">
        <h3 className="flex items-center gap-2 font-titulo text-lg font-extrabold">
          <Users className="size-5" aria-hidden /> Grupos do WhatsApp
        </h3>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Em quais grupos a IA responde">
          {MODOS.map(([m, nome, ajuda]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={modo === m}
              disabled={ocupado || somenteLeitura}
              onClick={() => modo !== m && fazer(() => acaoModoGrupos(clinicaId, m))}
              className={`rounded-2xl border-2 border-contorno p-3 text-left transition ${modo === m ? "bg-acao text-[#211d3a] shadow-[3px_3px_0_var(--sombra)]" : "bg-superficie hover:bg-superficie-2"}`}
            >
              <p className="font-bold">{nome}</p>
              <p className={`text-xs ${modo === m ? "" : "text-tinta-suave"}`}>{ajuda}</p>
            </button>
          ))}
        </div>
        {grupos.length === 0 ? (
          <p className="text-sm text-tinta-suave">Nenhum grupo encontrado (o WhatsApp precisa estar conectado para listar os grupos do número).</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                {modo === "nenhum" ? (
                  <span className="text-tinta-suave">A IA não responde em nenhum dos {grupos.length} grupos. Escolha &quot;Todos&quot; ou &quot;Só os que eu escolher&quot; para ligar.</span>
                ) : (
                  <>
                    A IA responde em <b>{ligados}</b> de {grupos.length} grupos.
                  </>
                )}
              </p>
              <label className="flex items-center gap-1.5 rounded-full border-2 border-linha px-2.5 py-1 text-sm">
                <Search className="size-4 text-tinta-suave" aria-hidden />
                <input value={buscaGrupo} onChange={(e) => setBuscaGrupo(e.target.value)} placeholder="Buscar grupo" className="w-36 bg-transparent outline-none" />
              </label>
            </div>
            <ul className={`grid max-h-96 gap-2 overflow-y-auto sm:grid-cols-2 ${modo === "nenhum" ? "opacity-50" : ""}`}>
              {gruposVistos.map((g) => (
                <li key={g.id} className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 ${g.ligado ? "border-ok bg-ok/10" : "border-linha"}`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{g.nome}</p>
                    <p className="text-xs text-tinta-suave">
                      {g.membros ? `${g.membros} participantes · ` : ""}
                      {g.ligado ? "IA responde" : "IA não responde"}
                    </p>
                  </div>
                  <Chave ligado={g.ligado} rotulo={`IA no grupo ${g.nome}`} travado={modo === "nenhum" || ocupado || somenteLeitura} mudar={() => fazer(() => acaoAlternarGrupo(clinicaId, g.id, !g.ligado))} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* CONTATOS PESSOAIS */}
      <section className="cartao space-y-3 p-4">
        <h3 className="flex items-center gap-2 font-titulo text-lg font-extrabold">
          <UserX className="size-5" aria-hidden /> Contatos pessoais: a IA nunca responde
        </h3>
        <p className="text-sm text-tinta-suave">Família, amigos, fornecedores… quem estiver aqui nunca recebe resposta da IA nem follow-up, de jeito nenhum. As mensagens continuam aparecendo em Conversas.</p>
        {pessoais.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {pessoais.map((p) => (
              <li key={p.numero} className="flex items-center gap-2 rounded-full border-2 border-falha/60 bg-falha/10 py-1 pr-1 pl-3 text-sm">
                <Ban className="size-3.5 text-falha" aria-hidden />
                <span>
                  {p.nome ? <b>{p.nome}</b> : null} {fone(p.numero)}
                </span>
                <button
                  type="button"
                  title="Tirar da lista (a IA volta a poder responder)"
                  disabled={ocupado || somenteLeitura}
                  onClick={() => fazer(() => acaoContatoPessoal(clinicaId, p.numero, false))}
                  className="grid size-6 place-items-center rounded-full hover:bg-falha/20"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm font-bold">Nenhum contato pessoal na lista.</p>
        )}
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-sm font-bold">
              Escolher dos contatos que já mandaram mensagem
              <input value={buscaContato} onChange={(e) => setBuscaContato(e.target.value)} placeholder="Digite o nome ou o número" className="mt-1 w-full rounded-campo border-2 border-contorno bg-superficie px-3 py-2 text-sm font-normal" />
            </label>
            {sugestoes.length > 0 && (
              <ul className="divide-y-2 divide-dashed divide-linha rounded-xl border-2 border-linha">
                {sugestoes.map((c) => (
                  <li key={c.telefone} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                    <span className="min-w-0 flex-1 truncate">
                      {c.nome ? <b>{c.nome} </b> : null}
                      {fone(c.telefone)}
                    </span>
                    <button type="button" disabled={ocupado || somenteLeitura} onClick={() => fazer(() => acaoContatoPessoal(clinicaId, c.telefone, true))} className="pilula text-xs text-falha">
                      <Ban className="size-3.5" aria-hidden /> Nunca responder
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {buscaContato.trim() && sugestoes.length === 0 && <p className="text-xs text-tinta-suave">Ninguém com esse nome ou número. Digite o número ao lado.</p>}
          </div>
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (numero.trim()) fazer(async () => {
                const r = await acaoContatoPessoal(clinicaId, numero, true);
                if (!r) setNumero("");
                return r;
              });
            }}
          >
            <label className="block text-sm font-bold">
              Ou digite o número
              <input value={numero} onChange={(e) => setNumero(e.target.value)} inputMode="tel" placeholder="(11) 99999-0000" className="mt-1 w-full rounded-campo border-2 border-contorno bg-superficie px-3 py-2 text-sm font-normal" />
            </label>
            <button type="submit" className="botao botao-secundario" disabled={ocupado || somenteLeitura || !numero.trim()}>
              <Ban className="size-4" aria-hidden /> Nunca responder este número
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
