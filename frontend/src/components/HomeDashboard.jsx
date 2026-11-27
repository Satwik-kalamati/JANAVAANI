
import { Mic } from 'lucide-react';
function HomeDashboard() {
  return (
    <section className="rounded-2xl bg-[#00635c] p-8 text-white">

      {/* Section Heading */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">
          AI Voice Station
        </h2>

        <span className="rounded-full bg-white/15 px-4 py-2 text-sm">
          English • తెలుగు
        </span>
      </div>

      {/* Voice Interaction */}
      <div className="flex flex-col items-center py-8 text-center">

        <button
          type="button"
          aria-label="Start voice assistance"
          className="flex h-24 w-24 items-center justify-center rounded-full bg-white text-4xl shadow-lg transition hover:scale-105"
        >
          <Mic size={44} color="#00635c" strokeWidth={2} />
        </button>

        <h3 className="mt-5 text-2xl font-bold">
          Tap & Speak
        </h3>

        <p className="mt-2 text-lg">
          మాట్లాడి తెలుసుకోండి
        </p>

        <p className="mt-4 text-sm text-white/80">
          Speak naturally in your preferred language
          to discover government schemes.
        </p>

      </div>

      {/* Suggested Queries */}
      <p className="mb-3 text-sm text-white/80">
        Click to try queries:
      </p>

      <div className="flex flex-wrap gap-3">
        {[
          "Kisan Samman Nidhi",
          "Ayushman Card",
          "PM Awas Subsidy"
        ].map((query) => (
          <button
            key={query}
            type="button"
            className="rounded-full bg-white/15 px-4 py-2 text-sm hover:bg-white/25"
          >
            {query}
          </button>
        ))}
      </div>

    </section>
  );
}

export default HomeDashboard;
