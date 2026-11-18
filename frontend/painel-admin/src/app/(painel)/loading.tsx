/** Aparece na hora do clique, enquanto a próxima tela carrega. */
export default function Carregando() {
  return (
    <div aria-busy="true" aria-label="Carregando" className="animate-pulse space-y-5">
      <div className="h-9 w-56 rounded-full bg-superficie-2" />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="h-28 rounded-painel bg-superficie-2" />
        <div className="h-28 rounded-painel bg-superficie-2" />
        <div className="h-28 rounded-painel bg-superficie-2" />
      </div>
      <div className="h-72 rounded-painel bg-superficie-2" />
    </div>
  );
}
