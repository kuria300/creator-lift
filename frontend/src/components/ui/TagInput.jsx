import { useState } from "react";
import { X } from "lucide-react";

// type a tag and press Enter or comma to add it; Backspace on an empty input removes the last one
// duplicates are ignored regardless of case (the backend treats "UGC" and "ugc" as one tag)
export default function TagInput({ value, onChange, max = 5, placeholder = "Add a tag and press Enter" }) {
  const [draft, setDraft] = useState("");

  const addTag = () => {
    const tag = draft.trim().replace(/,$/, "").trim();
    setDraft("");
    if (!tag || value.length >= max) return;
    if (value.some((t) => t.toLowerCase() === tag.toLowerCase())) return;
    onChange([...value, tag.slice(0, 30)]);
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag();
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 focus-within:border-blue-300 focus-within:ring-2 focus-within:ring-blue-50">
      {value.map((tag) => (
        <span key={tag} className="flex items-center gap-1 px-2 py-0.5 bg-white text-gray-600 text-xs font-bold rounded-md border border-gray-200">
          {tag}
          <button type="button" aria-label={`Remove ${tag}`} onClick={() => onChange(value.filter((t) => t !== tag))} className="text-gray-400 hover:text-gray-700">
            <X className="w-3 h-3" />
          </button>
        </span>
      ))}
      {value.length < max && (
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={addTag}
          placeholder={value.length ? "" : placeholder}
          className="flex-1 min-w-[120px] bg-transparent text-sm outline-none py-1"
        />
      )}
    </div>
  );
}
