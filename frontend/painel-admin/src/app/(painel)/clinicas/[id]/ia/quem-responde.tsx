"use client";

import { useContext, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  FlaskConical,
  MessageCircle,
  Search,
  UserX,
  Users,
  X,
} from "lucide-react";
import { SomenteLeitura } from "@/components/formulario";
import {
  acaoAlternarGrupo,
  acaoContatoPessoal,
  acaoOndeResponde,
} from "./acoes";

type Onde = "privado" | "privado_grupos" | "so_grupos";
const OPCOES: {
  id: Onde;
  nome: string;
  ajuda: string;
  Icone: typeof Users;
  teste?: boolean;
}[] = [
  {
    id: "privado",
    nome: "Só no privado",
    ajuda: "Responde quem chama no privado. Em grupo, nunca. (padrão)",
    Icone: MessageCircle,
  },
  {
    id: "privado_grupos",
    nome: "No privado e em grupos",
    ajuda: "Responde no privado e nos grupos que você marcar.",
    Icone: Users,
  },
  {
    id: "so_grupos",
    nome: "Só em grupos (teste)",
    ajuda:
      "Ninguém no privado recebe resposta. Só os grupos marcados e o grupo Fale com a IA, onde o número da SYN responde com o prompt deste cliente. Para o dono testar.",
    Icone: FlaskConical,
    teste: true,
  },
];
const fone = (n: string) => {
  const d = n.replace(/\D/g, "").replace(/^55/, "");
  return d.length >= 10
    ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}`
    : n;
};

function Chave({
  ligado,
  mudar,
  rotulo,
  travado,
}: {
  ligado: boolean;
  mudar: () => void;
  rotulo: string;
  travado?: boolean;
}) {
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
      <span
        className={`absolute top-0.5 size-5 rounded-full border-2 border-contorno bg-white transition-all ${ligado ? "left-5" : "left-0.5"}`}
      />
    </button>
  );
}

/**
 * QUEM A IA RESPONDE (09/12/2026; refeito em 10/12/2026 porque estava confuso): três perguntas
 * em sequência. 1) Onde a IA responde? 2) Em quais grupos? (só aparece se tiver grupo)
 * 3) Quem ela nunca responde.
 */
export function QuemResponde({
  clinicaId,
  parte,
  onde,
  grupos,
  pessoais,
  contatos,
}: {
  clinicaId: string;
  /** 10/12/2026: "grupos" fica na aba Grupos; "pessoais" na aba IA. */
  parte: "grupos" | "pessoais";
  onde: Onde;
  grupos: {
    id: string;
    nome: string;
    membros: number | null;
    ligado: boolean;
  }[];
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

  const comGrupos = onde !== "privado";
  // marcados primeiro, depois por nome
  const gruposVistos = grupos
    .filter((g) => g.nome.toLowerCase().includes(buscaGrupo.toLowerCase()))
    .sort((a, b) => Number(b.ligado) - Number(a.ligado));
  const ligados = grupos.filter((g) => g.ligado).length;
  const bloqueadosSet = useMemo(
    () => new Set(pessoais.map((p) => p.numero.replace(/\D/g, "").slice(-8))),
    [pessoais],
  );
  const sugestoes = buscaContato.trim()
    ? contatos
        .filter(
          (c) => !bloqueadosSet.has(c.telefone.replace(/\D/g, "").slice(-8)),
        )
        .filter(
          (c) =>
            `${c.nome ?? ""} ${c.telefone}`
              .toLowerCase()
              .includes(buscaContato.toLowerCase().replace(/[()\s-]/g, "")) ||
            (c.nome ?? "").toLowerCase().includes(buscaContato.toLowerCase()),
        )
        .slice(0, 8)
    : [];

  const escolher = (o: (typeof OPCOES)[number]) => {
    if (o.id === onde) return;
    if (
      o.teste &&
      !confirm(
        "Modo teste: a IA para de responder TODO MUNDO no privado e responde só nos grupos marcados. Ligar?",
      )
    )
      return;
    fazer(() => acaoOndeResponde(clinicaId, o.id));
  };

  // o que acontece agora, numa frase
  const resumo =
    onde === "privado"
      ? "A IA responde quem chama no privado. Em grupo, nunca."
      : onde === "privado_grupos"
        ? `A IA responde no privado${ligados ? ` e em ${ligados} grupo${ligados > 1 ? "s" : ""}` : ", mas ainda não tem nenhum grupo marcado"}.`
        : ligados
          ? `MODO TESTE: a IA responde só em ${ligados} grupo${ligados > 1 ? "s" : ""}. Ninguém no privado recebe resposta.`
          : "MODO TESTE sem grupo marcado: a IA não está respondendo ninguém. Marque um grupo logo abaixo.";

  return (
    <div className="space-y-4">
      {erro && (
        <p className="rounded-xl bg-falha/15 px-3 py-2 text-sm font-bold text-falha">
          {erro}
        </p>
      )}

      {parte === "grupos" && (
        <>
          <p
            className={`rounded-xl border-2 px-3 py-2 text-sm font-bold ${onde === "so_grupos" ? "border-[#b4403a] bg-[#b4403a]/10 text-[#8f2f2a]" : "border-ok bg-ok/10"}`}
          >
            Agora: {resumo}
          </p>

          {/* 1. ONDE */}
          <section className="cartao space-y-3 p-4">
            <h3 className="font-titulo text-lg font-extrabold">Onde a IA responde?</h3>
            <div
              className="grid gap-2 sm:grid-cols-3"
              role="radiogroup"
              aria-label="Onde a IA responde"
            >
              {OPCOES.map((o) => {
                const ativo = onde === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={ativo}
                    disabled={ocupado || somenteLeitura}
                    onClick={() => escolher(o)}
                    className={`rounded-2xl border-2 p-3 text-left transition ${
                      ativo
                        ? o.teste
                          ? "border-[#b4403a] bg-[#b4403a]/15 shadow-[3px_3px_0_var(--sombra)]"
                          : "border-contorno bg-acao text-[#211d3a] shadow-[3px_3px_0_var(--sombra)]"
                        : "border-contorno bg-superficie hover:bg-superficie-2"
                    }`}
                  >
                    <p className="flex items-center gap-2 font-bold">
                      <o.Icone className="size-5" aria-hidden /> {o.nome}
                    </p>
                    <p
                      className={`mt-1 text-xs ${ativo ? "" : "text-tinta-suave"}`}
                    >
                      {o.ajuda}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. QUAIS GRUPOS (só quando a IA responde em grupo) */}
          {comGrupos && (
            <section className="cartao space-y-3 p-4">
              <h3 className="font-titulo text-lg font-extrabold">Em quais grupos?</h3>
              {grupos.length === 0 ? (
                <p className="text-sm text-tinta-suave">
                  Nenhum grupo encontrado. O WhatsApp do cliente precisa estar
                  conectado e participar do grupo (crie o grupo no celular e
                  volte aqui).
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm">
                      Ligue a chave dos grupos onde a IA pode responder.{" "}
                      <b>{ligados}</b> de {grupos.length} ligados.
                    </p>
                    {grupos.length > 6 && (
                      <label className="flex items-center gap-1.5 rounded-full border-2 border-linha px-2.5 py-1 text-sm">
                        <Search
                          className="size-4 text-tinta-suave"
                          aria-hidden
                        />
                        <input
                          value={buscaGrupo}
                          onChange={(e) => setBuscaGrupo(e.target.value)}
                          placeholder="Buscar grupo"
                          className="w-36 bg-transparent outline-none"
                        />
                      </label>
                    )}
                  </div>
                  <ul className="grid max-h-96 gap-2 overflow-y-auto sm:grid-cols-2">
                    {gruposVistos.map((g) => (
                      <li
                        key={g.id}
                        className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 ${g.ligado ? "border-ok bg-ok/10" : "border-linha"}`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold">{g.nome}</p>
                          <p className="text-xs text-tinta-suave">
                            {g.membros ? `${g.membros} participantes · ` : ""}
                            {g.ligado
                              ? "IA responde aqui"
                              : "IA não responde aqui"}
                          </p>
                        </div>
                        <Chave
                          ligado={g.ligado}
                          rotulo={`IA no grupo ${g.nome}`}
                          travado={ocupado || somenteLeitura}
                          mudar={() =>
                            fazer(() =>
                              acaoAlternarGrupo(clinicaId, g.id, !g.ligado),
                            )
                          }
                        />
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </>
      )}

      {/* CONTATOS PESSOAIS */}
      {parte === "pessoais" && (
        <section className="cartao space-y-3 p-4">
          <h3 className="flex items-center gap-2 font-titulo text-lg font-extrabold">
            <UserX className="size-5" aria-hidden /> Quem a IA nunca responde
            (contatos pessoais)
          </h3>
          <p className="text-sm text-tinta-suave">
            Família, amigos, fornecedores… quem estiver aqui nunca recebe
            resposta da IA nem follow-up, de jeito nenhum. As mensagens
            continuam aparecendo em Conversas.
          </p>
          {pessoais.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {pessoais.map((p) => (
                <li
                  key={p.numero}
                  className="flex items-center gap-2 rounded-full border-2 border-falha/60 bg-falha/10 py-1 pr-1 pl-3 text-sm"
                >
                  <Ban className="size-3.5 text-falha" aria-hidden />
                  <span>
                    {p.nome ? <b>{p.nome}</b> : null} {fone(p.numero)}
                  </span>
                  <button
                    type="button"
                    title="Tirar da lista (a IA volta a poder responder)"
                    disabled={ocupado || somenteLeitura}
                    onClick={() =>
                      fazer(() =>
                        acaoContatoPessoal(clinicaId, p.numero, false),
                      )
                    }
                    className="grid size-6 place-items-center rounded-full hover:bg-falha/20"
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm font-bold">
              Nenhum contato pessoal na lista.
            </p>
          )}
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="space-y-2">
              <label className="block text-sm font-bold">
                Escolher dos contatos que já mandaram mensagem
                <input
                  value={buscaContato}
                  onChange={(e) => setBuscaContato(e.target.value)}
                  placeholder="Digite o nome ou o número"
                  className="mt-1 w-full rounded-campo border-2 border-contorno bg-superficie px-3 py-2 text-sm font-normal"
                />
              </label>
              {sugestoes.length > 0 && (
                <ul className="divide-y-2 divide-dashed divide-linha rounded-xl border-2 border-linha">
                  {sugestoes.map((c) => (
                    <li
                      key={c.telefone}
                      className="flex items-center gap-2 px-3 py-1.5 text-sm"
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {c.nome ? <b>{c.nome} </b> : null}
                        {fone(c.telefone)}
                      </span>
                      <button
                        type="button"
                        disabled={ocupado || somenteLeitura}
                        onClick={() =>
                          fazer(() =>
                            acaoContatoPessoal(clinicaId, c.telefone, true),
                          )
                        }
                        className="pilula text-xs text-falha"
                      >
                        <Ban className="size-3.5" aria-hidden /> Nunca responder
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {buscaContato.trim() && sugestoes.length === 0 && (
                <p className="text-xs text-tinta-suave">
                  Ninguém com esse nome ou número. Digite o número ao lado.
                </p>
              )}
            </div>
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (numero.trim())
                  fazer(async () => {
                    const r = await acaoContatoPessoal(clinicaId, numero, true);
                    if (!r) setNumero("");
                    return r;
                  });
              }}
            >
              <label className="block text-sm font-bold">
                Ou digite o número
                <input
                  value={numero}
                  onChange={(e) => setNumero(e.target.value)}
                  inputMode="tel"
                  placeholder="(11) 99999-0000"
                  className="mt-1 w-full rounded-campo border-2 border-contorno bg-superficie px-3 py-2 text-sm font-normal"
                />
              </label>
              <button
                type="submit"
                className="botao botao-secundario"
                disabled={ocupado || somenteLeitura || !numero.trim()}
              >
                <Ban className="size-4" aria-hidden /> Nunca responder este
                número
              </button>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
