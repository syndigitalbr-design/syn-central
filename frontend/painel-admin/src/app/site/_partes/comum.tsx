import type { ReactNode } from "react";
import { DesenhoLogoSyn, MARINHO_SYN } from "@/components/logo-syn";

/** Logo oficial, com o "SY" no azul-marinho exato da marca. */
export function Logo({ className = "h-6 w-auto", corSY = MARINHO_SYN }: { className?: string; corSY?: string }) {
  return <DesenhoLogoSyn className={className} corSY={corSY} />;
}

export function IconeWhats({ className = "size-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      aria-hidden
    >
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.83 9.83 0 0 0 12.04 2Zm0 18.15h-.01a8.23 8.23 0 0 1-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.24-8.23 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.41 5.82c0 4.54-3.7 8.23-8.21 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.14.16-.29.18-.54.06-.25-.13-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.35-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.16-.48-.29Z" />
    </svg>
  );
}

export function IconeInstagram({
  className = "size-5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

const variantes = {
  primario:
    "bg-site-azul text-white shadow-[0_8px_20px_-10px_rgb(26_93_240/0.75)] hover:bg-site-azul-escuro hover:shadow-[0_12px_26px_-12px_rgb(26_93_240/0.85)]",
  secundario:
    "border border-site-linha bg-white text-site-marinho hover:border-site-azul/40 hover:text-site-azul",
  whats:
    "bg-site-whats text-white shadow-[0_8px_20px_-10px_rgb(31_168_85/0.7)] hover:bg-[#178a45]",
};

/** Botão do site (link). `externo` abre em outra aba (WhatsApp, Instagram); `contato` abre o formulário. */
export function Botao({
  href,
  children,
  variante = "primario",
  externo = false,
  className = "",
  contato,
}: {
  href: string;
  children: ReactNode;
  variante?: keyof typeof variantes;
  externo?: boolean;
  className?: string;
  /** Abre o formulário "Fale com o time" (ver formulario-contato.tsx): "teste", "conversar" ou "plano:<nome>". */
  contato?: string;
}) {
  return (
    <a
      href={href}
      {...(contato ? { "data-contato": contato } : {})}
      {...(externo ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={`botao-site inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-6 text-[15px] font-semibold ${variantes[variante]} ${className}`}
    >
      {children}
    </a>
  );
}

/** Título de seção: h2 + texto de apoio, alinhados à esquerda (ou ao centro, quando pedido). */
export function TituloSecao({
  titulo,
  texto,
  centro = false,
  id,
  claro = false,
}: {
  titulo: string;
  texto?: string;
  centro?: boolean;
  id?: string;
  /** Texto branco, para seções de fundo escuro. */
  claro?: boolean;
}) {
  return (
    <div className={`max-w-2xl ${centro ? "mx-auto text-center" : ""}`}>
      <h2
        id={id}
        className={`text-[28px] font-semibold sm:text-[36px] lg:text-[42px] ${claro ? "text-white" : "text-site-marinho"}`}
      >
        {titulo}
      </h2>
      {texto && (
        <p className={`mt-4 text-[17px] leading-relaxed ${claro ? "text-[#b4bdd6]" : "text-site-texto"}`}>
          {texto}
        </p>
      )}
    </div>
  );
}
