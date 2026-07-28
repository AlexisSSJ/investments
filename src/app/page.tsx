const bentoCards = [
  {
    span: "md:col-span-2",
    title: "Registro Espresso",
    body: "Un drawer minimalista. Teclado numérico al frente. Gasto registrado en menos de 5 segundos.",
    accent: "bg-coffee text-cream",
  },
  {
    span: "md:col-span-1",
    title: "Pareja en sync",
    body: "Supabase Realtime actualiza el progreso al instante.",
    accent: "bg-sage text-coffee",
  },
  {
    span: "md:col-span-1",
    title: "Cuentas",
    body: "Carrusel horizontal de balances individuales y colectivos.",
    accent: "bg-cream-deep text-coffee",
  },
  {
    span: "md:col-span-2",
    title: "Espacios compartidos o privados",
    body: "El mismo modelo híbrido que el espresso: transparente, pero con tu propio shot.",
    accent: "bg-amber/30 text-coffee",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-10 px-6 py-12 md:py-20">
      <header className="flex flex-col gap-4">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-coffee-muted">
          Espresso · finanzas con calma
        </p>
        <h1 className="font-display text-5xl leading-[1.05] tracking-tight md:text-6xl">
          Lleva el control de tu dinero
          <br />
          <span className="italic text-sage-deep">sin perder el calor.</span>
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-coffee-soft">
          Un registro de gastos para parejas. Bento grid, fondo crema, acentos
          salvia. Realtime para que ambos vean el mismo café.
        </p>
      </header>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {bentoCards.map((card) => (
          <article
            key={card.title}
            className={`${card.span} rounded-3xl p-6 shadow-[0_1px_0_rgba(44,27,24,0.04)] ring-1 ring-coffee/5 ${card.accent}`}
          >
            <h2 className="font-display text-2xl tracking-tight">
              {card.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed opacity-90">{card.body}</p>
          </article>
        ))}
      </section>

      <footer className="mt-auto font-mono text-xs text-coffee-muted">
        <span>palette: cream · coffee · sage</span>
        <span className="mx-3 opacity-40">/</span>
        <span>layout: bento · rounded-3xl</span>
      </footer>
    </main>
  );
}
