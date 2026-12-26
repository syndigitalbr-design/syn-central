import type { ComponentProps, ReactNode } from "react";

type Variante = "primario" | "secundario" | "perigo" | "discreto";

const estilosBotao: Record<Variante, string> = {
  primario: "botao botao-primario",
  secundario: "botao botao-secundario",
  perigo: "botao botao-perigo",
  discreto: "rounded-full px-3 py-1.5 font-bold text-tinta-suave transition-colors hover:bg-superficie-2 hover:text-tinta",
};

export function Botao({
  variante = "primario",
  className = "",
  ...props
}: ComponentProps<"button"> & { variante?: Variante }) {
  return <button {...props} className={`${estilosBotao[variante]} ${className}`} />;
}

export const estiloCampo =
  "w-full rounded-campo border-2 border-contorno bg-superficie px-3.5 py-2.5 text-[15px] text-tinta placeholder:text-tinta-suave/60 transition-shadow hover:bg-superficie-2 focus:bg-superficie focus:border-tinta/40 focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--tinta)_10%,transparent)] focus:outline-none";

export function Campo({
  rotulo,
  ajuda,
  erro,
  className = "",
  ...props
}: ComponentProps<"input"> & { rotulo: string; ajuda?: string; erro?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-bold">{rotulo}</span>
      {/* campo de número: no celular abre direto o teclado numérico (com vírgula, se aceitar quebrado) */}
      <input {...(props.type === "number" ? { inputMode: props.step ? ("decimal" as const) : ("numeric" as const) } : {})} {...props} className={estiloCampo} />
      {erro ? (
        <span className="mt-1 block text-sm font-semibold text-falha">{erro}</span>
      ) : ajuda ? (
        <span className="mt-1 block text-sm text-tinta-suave">{ajuda}</span>
      ) : null}
    </label>
  );
}

export function AreaTexto({
  rotulo,
  ajuda,
  ...props
}: ComponentProps<"textarea"> & { rotulo: string; ajuda?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold">{rotulo}</span>
      <textarea {...props} className={`${estiloCampo} leading-relaxed`} />
      {ajuda && <span className="mt-1 block text-sm text-tinta-suave">{ajuda}</span>}
    </label>
  );
}

export function Selecao({
  rotulo,
  opcoes,
  ...props
}: ComponentProps<"select"> & { rotulo: string; opcoes: [string, string][] }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold">{rotulo}</span>
      <select {...props} className={`${estiloCampo} cursor-pointer`}>
        {opcoes.map(([valor, texto]) => (
          <option key={valor} value={valor}>
            {texto}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Mensagem de resultado: erro explica o que houve e o que fazer. */
export function Aviso({ tipo, children }: { tipo: "erro" | "ok" | "info"; children: ReactNode }) {
  const cor =
    tipo === "erro"
      ? "border-falha bg-falha/12 text-tinta"
      : tipo === "ok"
        ? "border-ok bg-ok/12 text-tinta"
        : "border-linha-forte bg-superficie-2 text-tinta-suave";
  const icone = tipo === "erro" ? "⚠️" : tipo === "ok" ? "✅" : "💡";
  return (
    <p
      role={tipo === "erro" ? "alert" : "status"}
      className={`flex gap-2 rounded-campo border-2 px-3.5 py-2.5 text-sm font-semibold ${cor}`}
    >
      <span aria-hidden>{icone}</span>
      <span>{children}</span>
    </p>
  );
}

export type EstadoSinal = "ok" | "atencao" | "falha" | "apagado";

const corSinal: Record<EstadoSinal, string> = {
  ok: "bg-ok",
  atencao: "bg-atencao",
  falha: "bg-falha",
  apagado: "bg-apagado",
};

/** A "lâmpada" de status. `viva` faz pulsar (só na tela do Servidor). */
export function Sinal({ estado, rotulo, viva = false }: { estado: EstadoSinal; rotulo: string; viva?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-sm font-semibold" title={rotulo}>
      <span
        aria-hidden
        className={`size-3 shrink-0 rounded-full border-2 border-contorno ${corSinal[estado]} ${viva && estado === "ok" ? "lampada-viva" : ""}`}
      />
      <span>{rotulo}</span>
    </span>
  );
}

const FAIXAS = {
  amarelo: "border-t-[6px] border-t-acao",
  verde: "border-t-[6px] border-t-secundaria",
  roxo: "border-t-[6px] border-t-[#9d8cf0]",
} as const;

/** Bloco de conteúdo com título opcional. `faixa` põe uma tarja colorida no topo. */
export function Painel({
  titulo,
  descricao,
  acoes,
  children,
  className = "",
  faixa,
}: {
  titulo?: string;
  descricao?: string;
  acoes?: ReactNode;
  children: ReactNode;
  className?: string;
  faixa?: keyof typeof FAIXAS;
}) {
  return (
    <section className={`cartao ${faixa ? FAIXAS[faixa] : ""} ${className}`}>
      {(titulo || acoes) && (
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b-2 border-dashed border-linha px-4 py-2.5">
          <div className="min-w-0">
            {titulo && <h2 className="text-base font-extrabold">{titulo}</h2>}
            {descricao && <p className="max-w-prose text-xs text-tinta-suave">{descricao}</p>}
          </div>
          {acoes}
        </header>
      )}
      <div className="px-4 py-3">{children}</div>
    </section>
  );
}

/** Título da tela: compacto, colado no topo, descrição na mesma linha. */
export function Cabecalho({ titulo, descricao, acoes }: { titulo: string; descricao?: string; acoes?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
        <h1 className="text-2xl font-extrabold">{titulo}</h1>
        {descricao && <p className="text-sm text-tinta-suave">{descricao}</p>}
      </div>
      {acoes}
    </div>
  );
}
