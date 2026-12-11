import Image from "next/image";

// Live games and tools have their own cards in LiveProjects. This section
// is for projects still taking shape: Dealemma and Highlightr. (Sylly, Once
// Upon a Photo and the Winthrop Cipher were removed Dec 2026 for now; their
// cards are in git history.)

function DealemmaArt() {
  return (
    <div className="relative h-40 w-full bg-[#0f1b2e] sm:h-full">
      <Image
        src="/dealemma/box.jpg"
        alt="Dealemma box art — a party game about betting on what everyone else will do"
        fill
        sizes="(min-width: 640px) 33vw, 100vw"
        className="object-cover"
      />
    </div>
  );
}

function HighlightrArt() {
  return (
    <div className="flex h-40 flex-col items-center justify-center gap-3 bg-mw-background">
      <div className="flex items-center text-2xl font-extrabold tracking-tight text-mw-text-dark">
        Highlightr
        <span className="ml-1 h-2 w-2 rounded-full bg-highlightr" />
      </div>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-mw-text-light">
        Coming soon
      </p>
    </div>
  );
}

export default function ProjectCards() {
  return (
    <section className="px-6 max-w-5xl mx-auto pb-14 md:pb-20">
      <div className="relative mb-10 md:mb-12">
        <hr className="border-t border-mw-border" />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-mw-background px-4 text-xs font-bold uppercase tracking-widest text-mw-text-muted">
          More from the studio
        </span>
      </div>

      <div className="relative mb-8 mt-2">
        <hr className="border-t border-mw-border" />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-mw-background px-4 text-xs font-bold uppercase tracking-widest text-mw-text-muted">
          In development
        </span>
      </div>

      <div className="mb-8 flex flex-col overflow-hidden rounded-mw border border-mw-border bg-white shadow-mw sm:flex-row sm:items-stretch">
        <div className="w-full sm:w-[220px]">
          <DealemmaArt />
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-6 text-center sm:text-left">
          <h3 className="text-lg font-bold text-mw-text-dark">Dealemma</h3>
          <p className="-mt-1 text-sm font-semibold text-mw-accent">
            A game about reading the room—and betting on what everyone else
            will do.
          </p>
          <p className="text-sm leading-relaxed text-mw-text-muted">
            Dealemma is a game about predicting people. Each round begins
            with an everyday situation, everyone secretly chooses what
            they&apos;d do, and then the market opens. Bluff, bargain, and
            second-guess your friends before discovering which choices were
            actually worth making.
          </p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <a
          href="https://highlightr.netlify.app"
          target="_blank"
          rel="noreferrer"
          className="mw-focus-ring group flex h-full flex-col overflow-hidden rounded-mw-sm border border-mw-border bg-white shadow-mw transition-shadow hover:shadow-mw-lift"
        >
          <HighlightrArt />
          <div className="flex flex-1 flex-col p-5">
            <h3 className="mb-1 text-sm font-bold text-mw-text-dark">
              Highlightr
            </h3>
            <p className="text-[13px] leading-relaxed text-mw-text-muted">
              Highlightr is a better memory for what you read. Save the
              exact passage that mattered, keep it connected to its source,
              and add a note or topic while the thought is still fresh.
            </p>
          </div>
        </a>
      </div>
    </section>
  );
}
