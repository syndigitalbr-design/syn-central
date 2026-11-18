/** Logo: as três lâmpadas (WhatsApp, Telegram, IA) num cartão + o nome. */
export function MarcaSyn({ comNome = true, claro = false }: { comNome?: boolean; claro?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3">
      <span
        aria-hidden
        className="inline-flex -rotate-6 gap-1.5 rounded-xl border-2 border-contorno bg-[#1e1b3a] px-2.5 py-2 shadow-[3px_3px_0_var(--sombra)]"
      >
        <span className="size-2.5 rounded-full bg-[#34d399]" />
        <span className="size-2.5 rounded-full bg-[#fbbf24]" />
        <span className="size-2.5 rounded-full bg-[#fb7185]" />
      </span>
      {comNome && (
        <span className={`font-titulo text-2xl font-extrabold leading-none ${claro ? "text-white" : "text-tinta"}`}>
          SYN Central
        </span>
      )}
    </span>
  );
}
