import type { ComponentProps, ReactNode } from "react";

type Variante = "primario" | "secundario" | "perigo" | "discreto";

const estilosBotao: Record<Variante, string> = {
  primario: "bg-acao text-white hover:bg-acao-escura",
  secundario: "bg-superficie text-tinta border border-linha-forte hover:bg-papel",
  perigo: "bg-superficie text-falha border border-falha/50 hover:bg-falha hover:text-white",
  discreto: "text-tinta-suave hover:text-tinta underline-offset-4 hover:underline",
};

export function Botao({
  variante = "primario",
  className = "",
  ...props
}: ComponentProps<"button"> & { variante?: Variante }) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-campo px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${estilosBotao[variante]} ${className}`}
    />
  );
}

export function Campo({
  rotulo,
  ajuda,
  erro,
  className = "",
  ...props
}: ComponentProps<"input"> & { rotulo: string; ajuda?: string; erro?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-medium">{rotulo}</span>
      <input
        {...props}
        className="w-full rounded-campo border border-linha-forte bg-superficie px-3 py-2 text-[15px] placeholder:text-apagado focus:border-acao focus:outline-none"
      />
      {erro ? (
        <span className="mt-1 block text-sm text-falha">{erro}</span>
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
      <span className="mb-1 block text-sm font-medium">{rotulo}</span>
      <textarea
        {...props}
        className="w-full rounded-campo border border-linha-forte bg-superficie px-3 py-2 text-[15px] leading-relaxed focus:border-acao focus:outline-none"
      />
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
      <span className="mb-1 block text-sm font-medium">{rotulo}</span>
      <select
        {...props}
        className="w-full rounded-campo border border-linha-forte bg-superficie px-3 py-2 text-[15px] focus:border-acao focus:outline-none"
      >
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
      ? "border-falha/40 bg-falha/5 text-falha"
      : tipo === "ok"
        ? "border-ok/40 bg-ok/5 text-ok"
        : "border-linha bg-superficie text-tinta-suave";
  return (
    <p role={tipo === "erro" ? "alert" : "status"} className={`rounded-campo border px-3 py-2 text-sm ${cor}`}>
      {children}
    </p>
  );
}

export type EstadoSinal = "ok" | "atencao" | "falha" | "apagado";

const corSinal: Record<EstadoSinal, string> = {
  ok: "bg-ok shadow-[0_0_0_3px_rgb(31_138_91/0.18)]",
  atencao: "bg-atencao shadow-[0_0_0_3px_rgb(199_134_26/0.2)]",
  falha: "bg-falha shadow-[0_0_0_3px_rgb(178_58_58/0.18)]",
  apagado: "bg-apagado",
};

/** A "lâmpada" de status da mesa de controle. */
export function Sinal({ estado, rotulo }: { estado: EstadoSinal; rotulo: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm" title={rotulo}>
      <span aria-hidden className={`size-2.5 rounded-full ${corSinal[estado]}`} />
      <span>{rotulo}</span>
    </span>
  );
}

/** Bloco de conteúdo com título opcional (sem sombra: a borda separa). */
export function Painel({
  titulo,
  descricao,
  acoes,
  children,
  className = "",
}: {
  titulo?: string;
  descricao?: string;
  acoes?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-painel border border-linha bg-superficie ${className}`}>
      {(titulo || acoes) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-linha px-5 py-4">
          <div>
            {titulo && <h2 className="text-lg font-semibold">{titulo}</h2>}
            {descricao && <p className="mt-0.5 max-w-prose text-sm text-tinta-suave">{descricao}</p>}
          </div>
          {acoes}
        </header>
      )}
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

export function Cabecalho({ titulo, descricao, acoes }: { titulo: string; descricao?: string; acoes?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-bold leading-tight">{titulo}</h1>
        {descricao && <p className="mt-1 max-w-prose text-tinta-suave">{descricao}</p>}
      </div>
      {acoes}
    </div>
  );
}
