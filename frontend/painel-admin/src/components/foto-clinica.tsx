/** Sigla da clínica: "Clínica Sorriso Centro" → "SC". */
export function siglaClinica(nome: string) {
  return (
    nome
      .replace(/^(clínica|clinica|estética|estetica|consultório|consultorio)\s+/i, "")
      .split(/\s+/)
      .filter((p) => /^\p{L}/u.test(p))
      .slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase())
      .join("") || "C"
  );
}

/** Foto do WhatsApp da clínica; sem foto, a sigla num quadrado amarelo. */
export function FotoClinica({
  nome,
  foto,
  tamanho = "size-12",
  texto = "text-xl",
  inclinada = false,
}: {
  nome: string;
  foto: string | null;
  tamanho?: string;
  texto?: string;
  inclinada?: boolean;
}) {
  const base = `${tamanho} shrink-0 rounded-2xl border-2 border-contorno shadow-[3px_3px_0_var(--sombra)] ${inclinada ? "-rotate-3" : ""}`;
  if (foto) {
    // eslint-disable-next-line @next/next/no-img-element -- foto do WhatsApp guardada no banco
    return <img src={foto} alt={`Foto de ${nome}`} className={`${base} object-cover`} />;
  }
  return (
    <span aria-hidden className={`${base} grid place-items-center bg-acao font-titulo font-extrabold text-[#211d3a] ${texto}`}>
      {siglaClinica(nome)}
    </span>
  );
}
