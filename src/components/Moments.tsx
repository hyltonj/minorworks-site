import LoopVideo from "./LoopVideo";

// Looping clips recorded from the live sites (see tools/moments/README.md).
// To change a tile, edit MOMENTS and re-run tools/moments/capture.py for it.
// `href` omitted = shown but not linked (projects still in development).
// `still` = no clip: a quiet static tile (used where gameplay is unpublished).

type Moment = {
  id: string;
  name: string;
  caption: string;
  href?: string;
  still?: { src: string; bg: string };
};

const MOMENTS: Moment[] = [
  { id: "ripple", name: "Dappled", caption: "Ripple", href: "https://dappled.minorworks.co/ripple" },
  { id: "ballpark", name: "Ballpark", caption: "Guess the number", href: "https://playballpark.app" },
  { id: "echopic", name: "EchoPic", caption: "Motion in one picture" },
  { id: "venny", name: "Venny", caption: "Where ideas overlap", href: "https://playvenny.app" },
  { id: "smear", name: "Dappled", caption: "Smear", href: "https://dappled.minorworks.co/smear" },
  { id: "outlier", name: "Outlier", caption: "Spot the odd one out", href: "https://outlier.minorworks.co" },
  { id: "youmeku", name: "YouMeKu", caption: "Sudoku for two", still: { src: "/logos/youmeku-logo.png", bg: "#FCFBF8" } },
  { id: "threestars", name: "Three Stars", caption: "Name the movie", href: "https://threestars.minorworks.co" },
  { id: "fireflies", name: "Dappled", caption: "Fireflies", href: "https://dappled.minorworks.co/fireflies" },
];

function Tile({ m }: { m: Moment }) {
  const inner = (
    <>
      <div
        className="relative aspect-square w-full overflow-hidden rounded-mw-sm border border-mw-border"
        style={{ backgroundColor: m.still?.bg ?? "#ffffff" }}
      >
        {m.still ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={m.still.src}
            alt={m.name}
            className="absolute inset-0 m-auto w-4/5"
            loading="lazy"
          />
        ) : (
          <LoopVideo id={m.id} alt={`${m.name}: ${m.caption}`} />
        )}
      </div>
      <p className="mt-1.5 text-[11px] font-semibold sm:mt-2 sm:text-xs text-mw-text-dark">{m.name}</p>
      <p className="text-[10px] leading-tight text-mw-text-muted sm:text-[11px]">{m.caption}</p>
    </>
  );
  return m.href ? (
    <a href={m.href} className="block transition-opacity hover:opacity-90" aria-label={`${m.name}: ${m.caption}`}>
      {inner}
    </a>
  ) : (
    <div>{inner}</div>
  );
}

export default function Moments() {
  return (
    <section className="px-6 max-w-5xl mx-auto pb-14 md:pb-20">
      <h2 className="mb-5 text-center text-xs font-bold uppercase tracking-widest text-mw-text-muted">
        A few moments
      </h2>
      <div className="mx-auto grid max-w-2xl grid-cols-3 gap-3 sm:gap-4">
        {MOMENTS.map((m) => (
          <Tile key={m.id} m={m} />
        ))}
      </div>
    </section>
  );
}
