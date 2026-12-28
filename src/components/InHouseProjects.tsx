// Quiet portfolio entries for tools the studio built for its own use. Not
// product announcements: no links, buttons, hover states or calls to action.
// To add another, append an entry to IN_HOUSE below (logo is optional).

type InHouseProject = {
  key: string;
  name: string;
  logo?: { src: string; width: number; height: number };
  description: string;
  note: string;
};

const IN_HOUSE: InHouseProject[] = [
  {
    key: "splitflap",
    name: "SplitFlap",
    logo: { src: "/logos/splitflap-logo.svg", width: 396, height: 74 },
    description:
      "A personal utility for a connected split-flap display. Compose messages, display quotations, create colorful patterns, turn photos into mosaics and send messages using Siri.",
    note: "Built for our own use at Minor Works.",
  },
];

export default function InHouseProjects() {
  return (
    <section
      aria-labelledby="in-house-heading"
      className="px-6 max-w-5xl mx-auto pb-14 md:pb-20"
    >
      <div className="relative mb-8 mt-2">
        <hr className="border-t border-mw-border" />
        <h2
          id="in-house-heading"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-mw-background px-4 text-xs font-bold uppercase tracking-widest text-mw-text-muted"
        >
          In-house projects
        </h2>
      </div>

      <div className="flex flex-col gap-5">
        {IN_HOUSE.map(({ key, name, logo, description, note }) => (
          <div
            key={key}
            className="flex flex-col overflow-hidden rounded-mw border border-mw-border bg-white shadow-mw sm:flex-row sm:items-stretch"
          >
            <div className="flex items-center justify-center bg-[#F6F3EC] px-6 py-6 sm:w-1/3 sm:shrink-0 sm:px-5">
              {logo ? (
                // Plain <img>: next/image blocks SVG by default and this one
                // is already vector.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logo.src}
                  alt={name}
                  width={logo.width}
                  height={logo.height}
                  className="h-auto w-full max-w-[300px]"
                />
              ) : (
                <span className="text-lg font-extrabold tracking-tight text-mw-text-dark">
                  {name}
                </span>
              )}
            </div>
            <div className="flex flex-1 flex-col justify-center gap-1.5 p-5 text-center sm:px-6 sm:text-left">
              <h3 className="text-sm font-bold text-mw-text-dark">{name}</h3>
              <p className="text-[13px] leading-relaxed text-mw-text-muted">
                {description}
              </p>
              <p className="text-xs text-mw-text-light">{note}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
