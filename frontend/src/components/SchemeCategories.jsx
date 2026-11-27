
import {
  Tractor,
  HeartPulse,
  House,
  GraduationCap,
  HandHeart,
  BriefcaseBusiness,
  ArrowRight
} from 'lucide-react';

function SchemeCategories() {
  const categories = [
    { name: "Agriculture", telugu: "వ్యవసాయం", icon: Tractor },
    { name: "Healthcare", telugu: "ఆరోగ్యం", icon: HeartPulse },
    { name: "Housing", telugu: "గృహ నిర్మాణం", icon: House },
    { name: "Education", telugu: "విద్య", icon: GraduationCap },
    { name: "Social Welfare", telugu: "సామాజిక సంక్షేమం", icon: HandHeart },
    { name: "Employment", telugu: "ఉపాధి", icon: BriefcaseBusiness }
  ];

  return (
    <section className="mt-8">

      {/* Section Heading */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-xl font-bold text-[#0d1c2e]">
            Explore by Category
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Discover government schemes by service category.
          </p>
        </div>

        <button className="flex items-center gap-2 text-sm font-semibold text-[#00635c]">
          View All Categories
          <ArrowRight size={18} />
        </button>
      </div>

      {/* Category Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">

        {categories.map((category) => (
          <button
            key={category.name}
            type="button"
            className="flex flex-col items-center gap-3 rounded-xl border border-gray-100 bg-white p-5 shadow-sm transition hover:border-[#087e75] hover:shadow-md"
          >
            <div className="rounded-xl bg-[#e0f2ef] p-4 text-[#00635c]">
              <category.icon size={28} />
            </div>

            <h3 className="text-sm font-semibold text-[#0d1c2e]">
              {category.name}
            </h3>

            <p className="text-xs text-gray-500">
              {category.telugu}
            </p>
          </button>
        ))}

      </div>
    </section>
  );
}

export default SchemeCategories;
