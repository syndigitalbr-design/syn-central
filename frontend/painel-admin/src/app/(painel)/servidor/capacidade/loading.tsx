import { LoaderCircle } from "lucide-react";

/**
 * Servidor (01/12/2026): medir o uso e calcular capacidade e custos pede ao Easypanel e ao banco e
 * pode levar alguns segundos. Em vez da tela parada, mostra claramente que está carregando.
 */
export default function CarregandoServidor() {
  return (
    <div aria-busy="true" className="space-y-5">
      <p role="status" className="flex items-center gap-3 rounded-painel border-2 border-linha bg-superficie-2 p-4 font-bold">
        <LoaderCircle aria-hidden className="size-6 shrink-0 animate-spin" />
        <span>
          Medindo o servidor e calculando capacidade e custos…
          <span className="block text-sm font-normal text-tinta-suave">Pode levar até uns 20 segundos. A tela abre sozinha quando terminar.</span>
        </span>
      </p>
      <div className="grid animate-pulse gap-4 sm:grid-cols-3">
        <div className="h-28 rounded-painel bg-superficie-2" />
        <div className="h-28 rounded-painel bg-superficie-2" />
        <div className="h-28 rounded-painel bg-superficie-2" />
      </div>
    </div>
  );
}
