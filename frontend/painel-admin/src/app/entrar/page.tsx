import { MarcaSyn } from "@/components/marca";
import { FormularioEntrar } from "./formulario";

export default function Entrar() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <MarcaSyn />
          <div>
            <p className="font-titulo text-xl font-bold leading-none">SYN</p>
            <p className="text-sm text-tinta-suave">Central das clínicas</p>
          </div>
        </div>
        <div className="rounded-painel border border-linha bg-superficie p-6">
          <h1 className="mb-5 text-2xl font-bold">Entrar no painel</h1>
          <FormularioEntrar />
        </div>
        <p className="mt-6 text-center text-xs text-tinta-suave">
          Acesso restrito aos sócios da Syngroup.
        </p>
      </div>
    </main>
  );
}
