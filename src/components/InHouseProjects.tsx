import type { ReactNode } from "react";

// Quiet portfolio entries for tools the studio builds for its own use. Not
// product announcements: no links, buttons, hover states or calls to action,
// and no private URLs or infrastructure details.
//
// To add another, append an entry to IN_HOUSE below. `identity` is whatever
// sits in the left third (an <img> logo or a typographic mark); `bg` is that
// area's own background colour.

type InHouseProject = {
  key: string;
  name: string;
  bg: string;
  identity: ReactNode;
  description: string;
  note?: string;
};

// Plain <img>: next/image blocks SVG by default and these are already vector.
function Logo({
  src,
  alt,
  width,
  height,
  className,
}: {
  src: string;
  alt: string;
  width: number;
  height: number;
  className: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={width} height={height} className={className} />
  );
}

const IN_HOUSE: InHouseProject[] = [
  {
    key: "backoffice",
    name: "MW BackOffice",
    bg: "#25435a",
    identity: (
      <div className="text-center text-white" aria-hidden="true">
        <div className="text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#e6c9b4]">
          Minor Works · Operations
        </div>
        <div className="mt-1 font-serif text-[28px] font-semibold leading-tight">
          Backoffice
        </div>
      </div>
    ),
    description:
      "Our internal studio management platform, bringing together development, deployments, audience analytics, operational intelligence and shared knowledge across the Minor Works portfolio.",
  },
  {
    key: "drop",
    name: "Minor Works Drop",
    bg: "#1e293b",
    identity: (
      <Logo
        src="/logos/minor-works-drop-wordmark.svg"
        alt="Minor Works Drop"
        width={379}
        height={164}
        className="h-auto w-full max-w-[200px]"
      />
    ),
    description:
      "A desktop utility that streamlines working with development partners. Receive new software builds, automatically launch local previews, manage versions and switch between projects without the usual file-handling and setup.",
  },
  {
    key: "splitflap",
    name: "SplitFlap",
    bg: "#F6F3EC",
    identity: (
      <Logo
        src="/logos/splitflap-logo.svg"
        alt="SplitFlap"
        width={396}
        height={74}
        className="h-auto w-full max-w-[300px]"
      />
    ),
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
      <div className="relative mb-4 mt-2">
        <hr className="border-t border-mw-border" />
        <h2
          id="in-house-heading"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap bg-mw-background px-4 text-xs font-bold uppercase tracking-widest text-mw-text-muted"
        >
          In-house projects
        </h2>
      </div>
      <p className="mb-8 text-center text-[13px] text-mw-text-muted">
        Tools we build for ourselves.
      </p>

      <div className="flex flex-col gap-5">
        {IN_HOUSE.map(({ key, name, bg, identity, description, note }) => (
          <div
            key={key}
            className="flex flex-col overflow-hidden rounded-mw border border-mw-border bg-white shadow-mw sm:min-h-[132px] sm:flex-row sm:items-stretch"
          >
            <div
              className="flex min-h-[110px] items-center justify-center px-6 py-6 sm:w-1/3 sm:shrink-0 sm:px-5"
              style={{ backgroundColor: bg }}
            >
              {identity}
            </div>
            <div className="flex flex-1 flex-col justify-center gap-1.5 p-5 text-center sm:px-6 sm:text-left">
              <h3 className="text-sm font-bold text-mw-text-dark">{name}</h3>
              <p className="text-[13px] leading-relaxed text-mw-text-muted">
                {description}
              </p>
              {note && <p className="text-xs text-mw-text-light">{note}</p>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
