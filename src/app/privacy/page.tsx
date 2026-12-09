import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy | Minor Works",
  description:
    "What the Minor Works sites collect and what we do with it. Short and plain.",
  alternates: { canonical: "https://minorworks.co/privacy" },
};

export default function PrivacyPage() {
  return (
    <main className="px-6 max-w-2xl mx-auto py-16 md:py-24 text-mw-text-muted leading-relaxed">
      <p className="text-sm mb-6">
        <a href="/" className="underline underline-offset-4">
          Minor Works
        </a>
      </p>
      <h1 className="text-3xl md:text-4xl font-semibold text-mw-text-dark mb-2">
        Privacy
      </h1>
      <p className="text-sm mb-10">Last updated December 9, 2026</p>

      <div className="space-y-8 text-base">
        <p>
          Minor Works is a small studio in Boston. It makes games and tools
          that live on minorworks.co and on sites of their own. This page
          covers all of them. We collect as little as we can and we do not
          show ads or sell what we collect.
        </p>

        <section>
          <h2 className="text-xl font-semibold text-mw-text-dark mb-2">
            Visits and analytics
          </h2>
          <p>
            We use Google Analytics and PostHog (hosted in the United
            States) to count visits and game plays such as a puzzle started
            or finished. They record the page or screen you viewed, how
            long you stay active on it, how far you scroll, links you
            follow to leave our sites, your device and browser type, how you arrived
            and a rough location such as country or city. A visit ID kept
            only for that browser tab ties one visit together. The location is worked out from your IP
            address and we then discard the IP address, so we do not store
            it. We use all of this to see what people enjoy so we can make
            more of it. We do not use it for advertising and we do not sell
            it. We keep analytics data for up to one year.
          </p>
          <p className="mt-3">
            To recognize a returning visitor we store a random ID in your
            browser&apos;s local storage. It holds no name or email. When
            you follow a link from one Minor Works site to another the link
            carries that ID and a short tag that says which site sent you.
            That lets us see which cross links get used and count one
            visitor once across our sites.
          </p>
          <p className="mt-3">
            If you are in the EU or the UK we ask first, and we count your
            visit only if you accept. Everywhere else we count visits unless
            you opt out. Our shared footer also skips analytics when your
            browser sends Do Not Track or Global Privacy Control.
          </p>
          <p className="mt-3">
            You can change your mind at any time with the Privacy choices
            link in the footer. Choosing No thanks deletes the random ID
            from your browser. Some sites also keep simple counts of their
            own such as page views and game plays. Those use a random number
            that disappears when you close the tab and do not use cookies.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-mw-text-dark mb-2">
            When you give us something
          </h2>
          <p>
            <strong className="text-mw-text-dark">Ex Libris Omnium.</strong>{" "}
            If you reserve a pack or follow a book we keep your email
            address to send what you asked for and we do not share it. If
            you add a stop to a book&apos;s journey we keep what you enter
            such as your initials and town with a rating and a few words.
            Those stops are public on the book&apos;s journey page and on
            the Books on the Move page. Please do not enter anything you
            would not want shared.
          </p>
          <p className="mt-3">
            <strong className="text-mw-text-dark">Small Canon.</strong> We
            keep anonymous usage counts so we can see how the site is used.
            Book covers and details come from Open Library so your browser
            may contact it while you search.
          </p>
          <p className="mt-3">
            <strong className="text-mw-text-dark">HereThen: JP.</strong>{" "}
            The map shows historical photos from public archives. Your
            browser loads the map tiles from CARTO (built on OpenStreetMap
            data) and loads each photo straight from the archive that holds
            it. Those services can see your IP address and the page you are
            on as with any web request. If you type an address into search
            it goes to OpenStreetMap&apos;s Nominatim service to find the
            spot. The Near me button asks your browser for your location
            only when you press it and uses it on your device to center the
            map. It is not sent to us. If you send a suggested location from the map we keep the record number of the photo, the spot you chose and any note or name you add. The name and note are optional so please do not enter anything private. We use them to correct the map and we do not share them. Write to hello@minorworks.co and we will delete one. Takedown and correction emails open your own email app and nothing is sent until you send it. If you add a shop memory or suggest a location on the map we keep what you enter. Only the shop name and years are shown publicly, and only after we review them. Your name, note and email are optional and stay private. We use an email address once, to say thank you. Please do not enter anything private. Write to hello@minorworks.co and we will remove it.
          </p>
          <p className="mt-3">
            <strong className="text-mw-text-dark">Record Room.</strong>{" "}
            The collections, wantlists, notes and shelf photos you add live
            in your own browser on your device. The private scanning pilot
            is different. Photos you upload to it are stored for a short
            time on our host (Netlify) and sent to OpenAI so it can read the
            album covers. We ask OpenAI not to keep them but we cannot
            promise how long a provider holds anything. The scanner tries to
            delete a photo when it finishes. An interrupted scan can leave
            one behind. Saved scan results have no expiry yet and there is
            no way to delete them yourself yet. Write to hello@minorworks.co
            and we will delete them. Album details come from MusicBrainz.
            Artwork comes from the Cover Art Archive or Wikimedia Commons.
            Fonts come from Google Fonts. Your browser may contact all of
            them. Collection files you download do not include our
            analytics.
          </p>
          <p className="mt-3">
            <strong className="text-mw-text-dark">Email to us.</strong> If
            you write to hello@minorworks.co we read it and reply. Mail is
            passed along by a forwarding service on its way to us.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-mw-text-dark mb-2">
            Who helps us run this
          </h2>
          <p>
            The sites are hosted on Netlify. Some use Supabase to store data
            and Resend to send email. They handle data only to do that job
            for us.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-mw-text-dark mb-2">
            Your choices
          </h2>
          <p>
            You can ask us to delete what we hold about you or to stop
            emailing you at any time. Write to{" "}
            <a
              href="mailto:hello@minorworks.co"
              className="underline underline-offset-4"
            >
              hello@minorworks.co
            </a>{" "}
            and we will do it. You can also block analytics in your browser
            and the sites will still work.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-mw-text-dark mb-2">
            Children
          </h2>
          <p>
            The sites are not aimed at children under 13 and we do not
            knowingly collect their information.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-mw-text-dark mb-2">
            Changes
          </h2>
          <p>
            If this changes we will update the date above. Questions? Write
            to hello@minorworks.co.
          </p>
        </section>

        <p className="text-sm">Minor Works Studio · Boston</p>
      </div>
    </main>
  );
}
