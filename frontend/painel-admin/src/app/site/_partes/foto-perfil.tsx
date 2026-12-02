/**
 * Foto de perfil de cada negócio de exemplo (pizzaria, clínica, loja), como aparece no WhatsApp.
 * São ilustrações (SVG), não fotos reais: os negócios são de exemplo. Para trocar por uma imagem,
 * basta colocar um <img> no lugar do SVG do negócio.
 */
import { useId } from "react";

export function FotoPerfil({ id, foto, className = "size-9" }: { id: string; foto?: { emoji: string; de: string; ate: string }; className?: string }) {
  const g = `fp-${id}-${useId().replace(/:/g, "")}`;
  // exemplos novos (02/12/2026): um emoji sobre o degradê do negócio
  if (foto) {
    return (
      <svg aria-hidden viewBox="0 0 40 40" className={`shrink-0 rounded-full ${className}`}>
        <defs>
          <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={foto.de} />
            <stop offset="1" stopColor={foto.ate} />
          </linearGradient>
        </defs>
        <circle cx="20" cy="20" r="20" fill={`url(#${g})`} />
        <text x="20" y="21" textAnchor="middle" dominantBaseline="central" fontSize="21">
          {foto.emoji}
        </text>
      </svg>
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 40 40" className={`shrink-0 rounded-full ${className}`}>
      {id === "pizzaria" && (
        <>
          <defs>
            <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ff8a3d" />
              <stop offset="1" stopColor="#d9381e" />
            </linearGradient>
          </defs>
          <circle cx="20" cy="20" r="20" fill={`url(#${g})`} />
          {/* fatia de pizza */}
          <path d="M9.5 12.5 30.5 12.5 20 32Z" fill="#ffd166" />
          <path d="M8.5 10.5Q20 6 31.5 10.5L30.5 13.5Q20 9.5 9.5 13.5Z" fill="#b5651d" />
          <circle cx="15.8" cy="16.2" r="2" fill="#c1121f" />
          <circle cx="23.6" cy="17" r="2" fill="#c1121f" />
          <circle cx="19.8" cy="23.4" r="1.8" fill="#c1121f" />
          <circle cx="19.6" cy="15" r=".8" fill="#2d6a4f" />
          <circle cx="22" cy="21.6" r=".8" fill="#2d6a4f" />
        </>
      )}
      {id === "odonto" && (
        <>
          <defs>
            <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#3fd0c9" />
              <stop offset="1" stopColor="#0b7f8a" />
            </linearGradient>
          </defs>
          <circle cx="20" cy="20" r="20" fill={`url(#${g})`} />
          {/* dente */}
          <path
            d="M14 9.5c-3.4 0-5.5 2.7-5.5 6.3 0 3 1.1 5 2 8 1.2 4 1.6 8.2 3.8 8.2 2.1 0 2.6-4 3.6-7 .6-1.6 1.6-1.6 2.2 0 1 3 1.5 7 3.6 7 2.2 0 2.6-4.2 3.8-8.2.9-3 2-5 2-8 0-3.6-2.1-6.3-5.5-6.3-2.6 0-3.6 1.4-6 1.4s-3.4-1.4-6-1.4Z"
            fill="#fff"
          />
          <path d="M26.5 12.5l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7Z" fill="#3fd0c9" />
        </>
      )}
      {id !== "pizzaria" && id !== "odonto" && (
        <>
          <defs>
            <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8b7bff" />
              <stop offset="1" stopColor="#4c2fd6" />
            </linearGradient>
          </defs>
          <circle cx="20" cy="20" r="20" fill={`url(#${g})`} />
          {/* sacola */}
          <path d="M15.5 16v-2.5a4.5 4.5 0 0 1 9 0V16" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="10.5" y="15" width="19" height="16" rx="3" fill="#fff" />
          <path d="M16 22.5l2.8 2.8 5.4-5.6" fill="none" stroke="#4c2fd6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}
