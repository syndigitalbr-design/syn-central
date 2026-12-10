/** Aparece na hora do clique na aba IA, enquanto ela carrega (09/12/2026). */
export default function CarregandoIa() {
  return (
    <div aria-busy="true" aria-label="Carregando a IA" className="animate-pulse space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-32 rounded-painel bg-superficie-2" />
        <div className="h-32 rounded-painel bg-superficie-2" />
      </div>
      <div className="h-96 rounded-painel bg-superficie-2" />
      <div className="h-40 rounded-painel bg-superficie-2" />
    </div>
  );
}
