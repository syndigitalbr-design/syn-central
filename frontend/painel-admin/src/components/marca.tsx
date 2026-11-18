/** Três lâmpadas: WhatsApp, Telegram e IA. */
export function MarcaSyn({ claro = false }: { claro?: boolean }) {
  const fundo = claro ? "bg-white/10 border-white/20" : "bg-tinta border-tinta";
  return (
    <span aria-hidden className={`inline-flex gap-1 rounded-campo border px-2 py-2 ${fundo}`}>
      <span className="size-2 rounded-full bg-ok" />
      <span className="size-2 rounded-full bg-atencao" />
      <span className="size-2 rounded-full bg-[#7fd1c9]" />
    </span>
  );
}
