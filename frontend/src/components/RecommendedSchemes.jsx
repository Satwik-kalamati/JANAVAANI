
import {
  Tractor,
  HeartPulse,
  House,
  ArrowRight,
  ChevronRight
} from 'lucide-react';

function RecommendedSchemes() {
  const schemes = [
    {
      name: "PM-KISAN",
      category: "Agriculture",
      description: "Income support for eligible farmer families.",
      icon: Tractor
    },
    {
      name: "Ayushman Bharat",
      category: "Healthcare",
      description: "Healthcare coverage for eligible beneficiaries.",
      icon: HeartPulse
    },
    {
      name: "Pradhan Mantri Awas Yojana",
      category: "Housing",
      description: "Housing assistance for eligible households.",
      icon: House
    }
  ];

  return (
    <section className="mt-8">

      {/* Section Heading */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-xl font-bold text-[#0d1c2e]">
            Recommended Schemes
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Explore selected government schemes.
          </p>
        </div>

        <button
          type="button"
          className="flex items-center gap-2 text-sm font-semibold text-[#00635c]"
        >
          Explore All Schemes
          <ArrowRight size={18} />
        </button>
      </div>

      {/* Scheme Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">

        {schemes.map((scheme) => (
          <article
            key={scheme.name}
            className="flex flex-col rounded-xl border border-gray-100 bg-white p-5 shadow-sm"
          >

            <div className="flex items-center justify-between">
              <div className="rounded-xl bg-[#e0f2ef] p-3 text-[#00635c]">
                <scheme.icon size={26} />
              </div>

              <span className="rounded-full bg-[#eff4ff] px-3 py-1 text-xs text-[#00635c]">
                {scheme.category}
              </span>
            </div>

            <h3 className="mt-4 text-lg font-bold text-[#0d1c2e]">
              {scheme.name}
            </h3>

            <p className="mt-2 mb-5 text-sm text-gray-500">
              {scheme.description}
            </p>

            <button
              type="button"
              className="mt-auto flex w-full items-center justify-between rounded-lg bg-[#eff4ff] px-4 py-3 text-sm font-semibold text-[#00635c] hover:bg-[#dce9ff]"
            >
              View Scheme Details
              <ChevronRight size={18} />
            </button>

          </article>
        ))}

      </div>

      <p className="mt-3 text-xs text-gray-500">
        Sample schemes for demonstration. Eligibility and
        official details are yet to be verified.
      </p>

    </section>
  );
}

export default RecommendedSchemes;
