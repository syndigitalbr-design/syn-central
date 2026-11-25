/** Logo: as três lâmpadas (WhatsApp, Telegram, IA) num cartão + o nome. */
export function MarcaSyn({ comNome = true, claro = false }: { comNome?: boolean; claro?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3">
      <span
        aria-hidden
        className="inline-flex -rotate-6 gap-1.5 rounded-xl border-2 border-contorno bg-[#15122a] px-2.5 py-2 shadow-[3px_3px_0_var(--sombra)]"
      >
        <span className="size-2.5 rounded-full bg-[#35d6b0]" />
        <span className="size-2.5 rounded-full bg-[#f5c542]" />
        <span className="size-2.5 rounded-full bg-[#ff6b6b]" />
      </span>
      {comNome && (
        <span className={`font-titulo text-2xl font-extrabold leading-none ${claro ? "text-lateral-tinta" : "text-tinta"}`}>
          SYN Central
        </span>
      )}
    </span>
  );
}
