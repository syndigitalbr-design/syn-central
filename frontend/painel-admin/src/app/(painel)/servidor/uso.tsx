"use client";

import { useEffect, useState } from "react";
import { Cpu, ExternalLink, HardDrive, MemoryStick, Timer } from "lucide-react";
import { Aviso } from "@/components/ui";
import type { UsoServico, UsoServidor } from "@/lib/integracoes/easypanel";

const INTERVALO_MS = 2_000;

type Resposta = ({ configurado: true } & UsoServidor) | { configurado: false } | { configurado: true; erro: string };

const nf = (n: number, casas = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: casas });
const gb = (mb: number) => `${nf(mb / 1024)} GB`;
const mb = (v: number) => (v >= 1024 ? gb(v) : `${Math.round(v)} MB`);

function tempoLigado(seg: number) {
  const d = Math.floor(seg / 86400);
  const h = Math.floor((seg % 86400) / 3600);
  const m = Math.floor((seg % 3600) / 60);
  if (d) return `${d} ${d === 1 ? "dia" : "dias"} e ${h} h`;
  if (h) return `${h} h e ${m} min`;
  return `${m} min`;
}

const chaveDe = (s: UsoServico) => `${s.projeto}/${s.servico}`;

/** Nome do serviço com selos (novo, parado, tipo) e link para o Easypanel. */
function NomeServico({ s, novo }: { s: UsoServico; novo: boolean }) {
  return (
    <>
      <span className="flex flex-wrap items-center gap-1.5">
        {s.link ? (
          <a href={s.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold hover:underline" title="Abrir no Easypanel">
            {s.nome} <ExternalLink aria-hidden className="size-3 opacity-60" strokeWidth={2.5} />
          </a>
        ) : (
          <span className="font-bold">{s.nome}</span>
        )}
        {novo && <span className="rounded-full bg-acao px-1.5 text-[11px] font-bold text-[#211d3a]">novo</span>}
        {!s.rodando && <span className="rounded-full bg-falha/20 px-1.5 text-[11px] font-bold text-falha">parado</span>}
        <span className="rounded-full bg-superficie-2 px-1.5 text-[11px] text-tinta-suave">{s.tipo}</span>
      </span>
      <span className="block text-xs text-tinta-suave">{s.explicacao}</span>
    </>
  );
}

/** Cor pelo nível de uso: tranquilo, atenção, apertado. */
const corNivel = (pct: number) => (pct >= 85 ? "bg-falha" : pct >= 65 ? "bg-atencao" : "bg-ok");

function Barra({ pct, fina = false }: { pct: number; fina?: boolean }) {
  return (
    <div
      className={`${fina ? "h-2" : "h-3"} overflow-hidden rounded-full border-2 border-contorno bg-superficie-2`}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div className={`h-full ${corNivel(pct)} transition-[width] duration-500`} style={{ width: `${Math.min(100, Math.max(pct > 0 ? 1.5 : 0, pct))}%` }} />
    </div>
  );
}

function Bloco({ icone, titulo, valor, detalhe, pct }: { icone: React.ReactNode; titulo: string; valor: string; detalhe: string; pct?: number }) {
  return (
    <li className="cartao flex flex-col gap-2 p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-tinta-suave">
        {icone}
        {titulo}
      </p>
      <p className="font-titulo text-3xl leading-none font-extrabold tabular-nums">{valor}</p>
      {pct !== undefined && <Barra pct={pct} />}
      <p className="text-sm text-tinta-suave">{detalhe}</p>
    </li>
  );
}

/** Uso de processador, memória e disco, igual ao Easypanel: a máquina inteira e cada serviço. */
export function UsoAoVivo() {
  const [r, setR] = useState<Resposta | null>(null);
  const [semConexao, setSemConexao] = useState(false);
  /** Serviços que já existiam quando a tela abriu: o que surgir depois ganha o selo "novo". */
  const [iniciais, setIniciais] = useState<Set<string> | null>(null);

  useEffect(() => {
    let ativo = true;
    let timer: ReturnType<typeof setTimeout>;
    const ciclo = async () => {
      if (!document.hidden) {
        try {
          const resp = await fetch("/api/servidor/uso", { cache: "no-store" });
          if (resp.status === 401) {
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- recarrega tudo de propósito ao expirar
            window.location.href = "/entrar";
            return;
          }
          const dados = (await resp.json()) as Resposta;
          if (!ativo) return;
          setR(dados);
          if ("servicos" in dados) setIniciais((v) => v ?? new Set(dados.servicos.map(chaveDe)));
          setSemConexao(false);
        } catch {
          if (ativo) setSemConexao(true);
        }
      }
      if (ativo) timer = setTimeout(ciclo, INTERVALO_MS);
    };
    ciclo();
    return () => {
      ativo = false;
      clearTimeout(timer);
    };
  }, []);

  if (r && !r.configurado) {
    return (
      <Aviso tipo="info">
        Para ver o uso de memória, processador e disco de cada serviço, salve o endereço e a chave do Easypanel em{" "}
        <a href="/configuracoes?aba=apis" className="font-bold underline">
          Configurações → APIs
        </a>
        .
      </Aviso>
    );
  }

  const erro = r && "erro" in r ? r.erro : null;
  const uso = r && "maquina" in r ? r : null;
  const m = uso?.maquina;
  const totalServicosMb = uso?.servicos.reduce((s, x) => s + x.memMb, 0) ?? 0;

  return (
    <section className="space-y-4" aria-label="Uso do servidor">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-2xl font-extrabold">Uso do servidor</h2>
        <p className="text-sm text-tinta-suave">Dados do Easypanel, a cada 2 segundos: serviço novo aparece e serviço apagado some sozinho.</p>
      </div>

      {(erro || semConexao) && <Aviso tipo="erro">{erro ?? "Sem conexão com o painel. Tentando de novo…"}</Aviso>}

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Bloco
          icone={<Cpu aria-hidden className="size-4" strokeWidth={2.5} />}
          titulo="Processador"
          valor={m ? `${nf(m.cpuPct)}%` : "—"}
          pct={m?.cpuPct ?? 0}
          detalhe={m ? `${m.nucleos} ${m.nucleos === 1 ? "núcleo" : "núcleos"} no total` : "Carregando…"}
        />
        <Bloco
          icone={<MemoryStick aria-hidden className="size-4" strokeWidth={2.5} />}
          titulo="Memória"
          valor={m ? `${nf(m.memPct)}%` : "—"}
          pct={m?.memPct ?? 0}
          detalhe={m ? `${gb(m.memUsadaMb)} de ${gb(m.memTotalMb)} · livre ${gb(m.memTotalMb - m.memUsadaMb)}` : "Carregando…"}
        />
        <Bloco
          icone={<HardDrive aria-hidden className="size-4" strokeWidth={2.5} />}
          titulo="Disco"
          valor={m ? `${nf(m.discoPct)}%` : "—"}
          pct={m?.discoPct ?? 0}
          detalhe={m ? `${nf(m.discoUsadoGb)} GB de ${nf(m.discoTotalGb)} GB · livre ${nf(m.discoTotalGb - m.discoUsadoGb)} GB` : "Carregando…"}
        />
        <Bloco
          icone={<Timer aria-hidden className="size-4" strokeWidth={2.5} />}
          titulo="Ligado sem reiniciar"
          valor={m ? tempoLigado(m.ligadoHaSeg) : "—"}
          detalhe="Tempo desde o último reinício da máquina."
        />
      </ul>

      {/* celular: um cartão por serviço */}
      <ul className="cartao divide-y-2 divide-dashed divide-linha sm:hidden">
        {!uso && <li className="p-4 text-center text-tinta-suave">{erro ? "Sem dados agora." : "Carregando…"}</li>}
        {uso?.servicos.map((s) => (
          <li key={chaveDe(s)} className="space-y-1.5 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <NomeServico s={s} novo={!!iniciais && !iniciais.has(chaveDe(s))} />
              </div>
              <span className="shrink-0 text-xs tabular-nums text-tinta-suave">processador {nf(s.cpuPct)}%</span>
            </div>
            <div className="flex items-center gap-2 text-sm tabular-nums">
              <span className="w-16 shrink-0">{mb(s.memMb)}</span>
              <div className="flex-1">
                <Barra pct={s.memPct} fina />
              </div>
              <span className="text-xs text-tinta-suave">{nf(s.memPct)}%</span>
            </div>
            {s.discoMb !== null && <p className="text-xs text-tinta-suave">Arquivos no disco: {mb(s.discoMb)}</p>}
          </li>
        ))}
        {uso && (
          <li className="flex justify-between p-3 text-sm font-bold">
            <span>Todos os serviços</span>
            <span className="tabular-nums">{mb(totalServicosMb)} de memória</span>
          </li>
        )}
      </ul>

      <div className="cartao hidden overflow-hidden sm:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Uso de cada serviço</caption>
            <thead className="border-b-2 border-contorno text-left text-tinta-suave">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-bold">Serviço</th>
                <th scope="col" className="px-3 py-2.5 text-right font-bold">Processador</th>
                <th scope="col" className="w-[34%] px-3 py-2.5 font-bold">Memória</th>
                <th scope="col" className="px-4 py-2.5 text-right font-bold">Arquivos no disco</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-dashed divide-linha">
              {!uso && (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-tinta-suave">
                    {erro ? "Sem dados agora." : "Carregando…"}
                  </td>
                </tr>
              )}
              {uso?.servicos.map((s) => (
                <tr key={chaveDe(s)} className={s.rodando ? "" : "opacity-70"}>
                  <th scope="row" className="px-4 py-2.5 text-left font-normal">
                    <NomeServico s={s} novo={!!iniciais && !iniciais.has(chaveDe(s))} />
                  </th>
                  <td className="px-3 py-2.5 text-right tabular-nums">{nf(s.cpuPct)}%</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-3">
                      <span className="w-16 shrink-0 text-right tabular-nums">{mb(s.memMb)}</span>
                      <div className="min-w-16 flex-1">
                        <Barra pct={s.memPct} fina />
                      </div>
                      <span className="w-12 shrink-0 text-right text-xs tabular-nums text-tinta-suave">{nf(s.memPct)}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-tinta-suave">{s.discoMb === null ? "—" : mb(s.discoMb)}</td>
                </tr>
              ))}
            </tbody>
            {uso && m && (
              <tfoot className="border-t-2 border-contorno">
                <tr>
                  <th scope="row" className="px-4 py-2.5 text-left font-bold">Todos os serviços</th>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                    {nf(uso.servicos.reduce((s, x) => s + x.cpuPct, 0))}%
                  </td>
                  <td className="px-3 py-2.5 font-bold tabular-nums">
                    {mb(totalServicosMb)}{" "}
                    <span className="text-xs font-normal text-tinta-suave">
                      (o resto da memória usada é do próprio sistema da máquina)
                    </span>
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      <p className="text-sm text-tinta-suave">
        Processador: quanto do{m && m.nucleos > 1 ? "s núcleos" : " núcleo"} cada serviço está usando agora. Memória: quanto da
        memória da máquina cada um ocupa. Verde é tranquilo, laranja pede atenção e vermelho está apertado.
      </p>
    </section>
  );
}
