// the row of status filter pills that sits beside a TableCard search box (admin tables)
export default function FilterPills({ options, active, onChange }) {
  return (
    <div className="flex bg-gray-100 rounded-lg p-1 gap-1 sm:gap-2 flex-shrink-0">
      {options.map((label) => (
        <button
          key={label}
          type="button"
          onClick={() => onChange(label)}
          className={`px-2.5 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
            active === label ? "bg-white text-gray-900 shadow-sm" : "text-gray-400 hover:text-gray-600 border border-gray-200"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
