import { useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";

// the speciality table has no category column, so the grouping lives here;
// any speciality not listed (e.g. one added later in the DB) lands in "Other"
const GROUPS = [
  { name: "Content type", tags: ["Video", "Photography", "UGC", "Editorial", "Review", "Livestream"] },
  { name: "Lifestyle & wellness", tags: ["Lifestyle", "Beauty", "Fashion", "Fitness", "Health", "Food", "Travel", "Family", "Parenting", "Pets"] },
  { name: "Entertainment & culture", tags: ["Entertainment", "Comedy", "Music", "Gaming", "Art", "Sports"] },
  { name: "Business & knowledge", tags: ["Business", "Finance", "Tech", "Science", "Education", "News", "Politics", "Environment", "Agriculture"] },
];

const TOP_COUNT = 6 // tags shown in the short row before "More"

function Chip({ tag, count, selected, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors ${
        selected
          ? "bg-gray-900 text-white border-gray-900"
          : count
            ? "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
            : "bg-white/60 text-gray-400 border-gray-100 hover:bg-white"
      }`}
    >
      {tag}
      <span className={`min-w-5 px-1.5 py-0.5 rounded-full text-[10px] leading-none ${selected ? "bg-white/20 text-white" : count ? "bg-gray-100 text-gray-600" : "bg-gray-50 text-gray-300"}`}>
        {count}
      </span>
    </button>
  );
}

// tags: every speciality name, already sorted most-used first; counts: { tag: n }; total: count for "All"
export default function SpecialityFilter({ tags, counts, total, active, onChange }) {
  const [open, setOpen] = useState(false);

  // short row: the most-used tags, plus the active one if it isn't among them
  const top = tags.slice(0, TOP_COUNT);
  const row = active !== "All" && !top.includes(active) ? [...top, active] : top;

  const known = new Set(GROUPS.flatMap((g) => g.tags));
  const groups = [
    ...GROUPS.map((g) => ({ ...g, tags: g.tags.filter((t) => tags.includes(t)) })),
    { name: "Other", tags: tags.filter((t) => !known.has(t)) },
  ].filter((g) => g.tags.length);

  const pick = (tag) => {
    onChange(tag);
    setOpen(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-1 -mx-1 px-1">
        <Chip tag="All" count={total} selected={active === "All"} onClick={() => pick("All")} />
        {row.map((tag) => (
          <Chip key={tag} tag={tag} count={counts[tag] ?? 0} selected={active === tag} onClick={() => pick(tag)} />
        ))}
        {tags.length > TOP_COUNT && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border border-dashed border-gray-300 text-gray-600 hover:bg-gray-50"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {open ? "Fewer" : `More (${tags.length - TOP_COUNT})`}
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>

      {open && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 bg-white border border-gray-200 rounded-xl p-5">
          {groups.map((group) => (
            <div key={group.name}>
              <p className="text-xs font-semibold text-gray-500 mb-2">{group.name}</p>
              <div className="flex flex-wrap gap-2">
                {group.tags.map((tag) => (
                  <Chip key={tag} tag={tag} count={counts[tag] ?? 0} selected={active === tag} onClick={() => pick(tag)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
