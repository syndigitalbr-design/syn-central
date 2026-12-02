"use client";

/** Botão para imprimir / salvar como PDF (some na impressão). */
export function BotaoImprimir() {
  return (
    <div className="sem-imprimir mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-black/15 bg-[#f4f4f6] p-3 text-sm text-[#222]">
      <button type="button" onClick={() => window.print()} className="rounded-full bg-[#1a5df0] px-4 py-2 font-bold text-white">
        Imprimir ou salvar em PDF
      </button>
      <span>Na janela que abrir, escolha “Salvar como PDF” para baixar o arquivo.</span>
    </div>
  );
}
