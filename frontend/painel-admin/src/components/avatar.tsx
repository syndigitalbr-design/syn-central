/** Foto do perfil (escolhida em Configurações) ou a inicial do nome. */
export function Avatar({ nome, foto, tamanho = "size-10" }: { nome: string; foto: string | null; tamanho?: string }) {
  if (foto) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- foto pequena guardada no banco
      <img src={foto} alt="" className={`${tamanho} shrink-0 rounded-full border-2 border-contorno object-cover`} />
    );
  }
  return (
    <span
      aria-hidden
      className={`${tamanho} ${/(^|\s)(sm:|md:)?text-(xs|sm|base|lg|[2-9]?xl)(\s|$)/.test(tamanho) ? "" : "text-lg"} grid shrink-0 place-items-center rounded-full border-2 border-contorno bg-secundaria font-titulo font-extrabold text-[#211d3a]`}
    >
      {nome.trim().charAt(0).toUpperCase()}
    </span>
  );
}
