import Image from "next/image";

// Live games and tools have their own cards in LiveProjects. This section
// is for projects still taking shape: YouMeKu, Dealemma and Highlightr. YouMeKu
// is deliberately vague about its rules and has no link yet. (Sylly, Once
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
    <div className="flex h-40 flex-col items-center justify-center gap-3 bg-mw-background sm:h-full">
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
      <div className="relative mb-8 mt-2">
        <hr className="border-t border-mw-border" />
        <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-mw-background px-4 text-xs font-bold uppercase tracking-widest text-mw-text-muted">
          In development
        </span>
      </div>

      <div className="mb-8 flex flex-col overflow-hidden rounded-mw border border-mw-border bg-white shadow-mw sm:flex-row sm:items-stretch">
        <div className="flex w-full items-center justify-center bg-[#FCFBF8] px-8 py-8 sm:w-[320px] sm:shrink-0 sm:px-5">
          <Image
            src="/logos/youmeku-logo.png"
            alt="YouMeKu — Sudoku for two"
            width={848}
            height={204}
            sizes="(min-width: 640px) 260px, 80vw"
            className="h-auto w-full max-w-[300px]"
          />
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-6 text-center sm:text-left">
          <p className="text-[10px] font-bold uppercase tracking-widest text-mw-text-light">
            Two-player strategy game
          </p>
          <h3 className="text-lg font-bold text-mw-text-dark">YouMeKu</h3>
          <p className="text-sm leading-relaxed text-mw-text-muted">
            YouMeKu is Sudoku reimagined as a strategy game for two. Players
            share a puzzle, but not a strategy. Familiar logic meets an
            entirely new dimension of competitive play, where timing and
            judgment matter as much as solving the puzzle itself.
          </p>
          <p className="text-sm font-semibold text-mw-accent">
            Knowing is half the game; knowing when is the other half.
          </p>
        </div>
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

      <a
        href="https://highlightr.netlify.app"
        target="_blank"
        rel="noreferrer"
        className="mw-focus-ring group flex flex-col overflow-hidden rounded-mw border border-mw-border bg-white shadow-mw transition-shadow hover:shadow-mw-lift sm:flex-row sm:items-stretch"
      >
        <div className="w-full sm:w-[220px]">
          <HighlightrArt />
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2 p-6 text-center sm:text-left">
          <h3 className="text-lg font-bold text-mw-text-dark">Highlightr</h3>
          <p className="text-sm leading-relaxed text-mw-text-muted">
            Highlightr is a better memory for what you read. Save the exact
            passage that mattered, keep it connected to its source, and add
            a note or topic while the thought is still fresh.
          </p>
        </div>
      </a>
    </section>
  );
}
