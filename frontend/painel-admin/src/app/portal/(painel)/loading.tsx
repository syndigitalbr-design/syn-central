/** Enquanto a tela carrega: blocos "respirando" no lugar dos cartões (nada de tela parada). */
export default function Carregando() {
  return (
    <div aria-busy="true" aria-label="Carregando" className="space-y-5">
      <div className="space-y-2">
        <div className="syn-esqueleto h-7 w-56 rounded-lg" />
        <div className="syn-esqueleto h-4 w-72 rounded-lg" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="syn-esqueleto h-32 rounded-2xl" style={{ animationDelay: `${i * 120}ms` }} />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.75fr_1fr]">
        <div className="syn-esqueleto h-72 rounded-2xl" />
        <div className="syn-esqueleto h-72 rounded-2xl" style={{ animationDelay: "200ms" }} />
      </div>
    </div>
  );
}
