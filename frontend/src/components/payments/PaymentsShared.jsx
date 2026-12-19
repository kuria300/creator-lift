import { Fragment } from "react";
import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, RotateCcw } from "lucide-react";
import { ESCROW_STEPS, badgeStyles, formatDate, formatMoney, paymentStatusColor } from "../../utilities/escrow";

// same card look as the brand dashboard: white card, coloured icon square, label, big value, optional hint line
const statColors = {
  neutral: { chip: "bg-gray-100 text-gray-600", value: "text-gray-900", accent: "border-gray-100" },
  blue: { chip: "bg-blue-50 text-blue-600", value: "text-gray-900", accent: "border-gray-100" },
  green: { chip: "bg-emerald-50 text-emerald-600", value: "text-gray-900", accent: "border-gray-100" },
  amber: { chip: "bg-amber-50 text-amber-600", value: "text-amber-600", accent: "border-amber-200" }, // needs attention
};

// cards: [{ label, value, icon, color, title?, to?, hint? }]
// title = full amount shown on hover when value is compacted; to = card links to that page; hint = small line under the value
export function StatCards({ cards, columns = 3 }) {
  return (
    <div className={`max-w-[1200px] mx-auto grid grid-cols-2 gap-3 sm:gap-4 mt-8 sm:mt-12 ${columns === 4 ? "lg:grid-cols-4" : "md:grid-cols-3"}`}>
      {cards.map((card) => {
        const { label, value, color, title, to, hint } = card;
        const Icon = card.icon;
        const styles = statColors[color] ?? statColors.neutral;
        const body = (
          <div className="flex items-start gap-2 sm:gap-4 min-w-0">
            <div className={`p-2 sm:p-2.5 rounded-xl flex-shrink-0 ${styles.chip}`}>
              <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <p className="text-[9px] sm:text-[10px] font-bold text-gray-400 uppercase tracking-wide sm:tracking-wider leading-tight">{label}</p>
                {to && <ChevronRight className="w-3.5 h-3.5 ml-auto flex-shrink-0 text-gray-300 group-hover:text-gray-500 transition-colors" />}
              </div>
              <p className={`text-lg sm:text-2xl font-extrabold mt-1 whitespace-nowrap ${styles.value}`} title={title}>{value}</p>
              {hint && <p className="text-[10px] sm:text-xs text-gray-400 mt-0.5 truncate" title={hint}>{hint}</p>}
            </div>
          </div>
        );
        const cardClass = `group bg-white rounded-2xl p-3 sm:p-5 border ${styles.accent} shadow-sm`;
        return to ? (
          <Link key={label} to={to} className={`${cardClass} block hover:shadow-md transition-shadow`}>{body}</Link>
        ) : (
          <div key={label} className={cardClass}>{body}</div>
        );
      })}
    </div>
  );
}

// label/value rows for the read-only "details" modals. rows: [[label, value], ...]; empty values are skipped
export function DetailList({ rows }) {
  return (
    <dl className="divide-y divide-gray-50 rounded-xl border border-gray-100">
      {rows.filter(([, value]) => value !== null && value !== undefined && value !== "").map(([label, value]) => (
        <div key={label} className="flex items-start justify-between gap-4 px-4 py-2.5">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-gray-400">{label}</dt>
          <dd className="text-sm text-gray-900 text-right break-all">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function EscrowStepsBar() {
  return (
    <div className="bg-blue-50 border-b border-blue-100 py-3 mt-10 -mx-6 mb-8 px-6">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-6 text-xs text-blue-700 font-medium">
        {ESCROW_STEPS.map(({ id, text }, index) => (
          <Fragment key={id}>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-blue-200 text-blue-700 font-extrabold flex items-center justify-center text-[10px]">{id}</span>
              {text}
            </div>
            {index < ESCROW_STEPS.length - 1 && <ChevronRight className="w-3.5 h-3.5 text-blue-300 hidden sm:block" />}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="flex gap-1 rounded-xl p-1 w-fit bg-gray-200 my-6 max-w-full overflow-x-auto">
      {tabs.map((tab) => (
        <button key={tab} onClick={() => onChange(tab)}
          className={`py-3 px-6 min-w-40 rounded-lg text-sm font-bold transition-all ${
            active === tab ? "bg-gray-900 text-white" : "bg-transparent text-gray-900 hover:bg-gray-100"
          }`}>
          {tab}
        </button>
      ))}
    </div>
  );
}

export function StatusPill({ label, color }) {
  return (
    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border uppercase tracking-wide ${badgeStyles[color] ?? badgeStyles.gray}`}>
      {label}
    </span>
  );
}

const KIND_LABEL = { collection: "Deal funded", payout: "Payout to M-PESA", refund: "Refund to M-PESA", fee: "Platform fee" };
// money coming in to the viewer shows green with a "+"
const INFLOW = { brand: ["refund"], creator: ["payout"] };

export function TransactionList({ transactions, role }) {
  if (transactions.length === 0) {
    return <p className="text-center py-16 text-gray-400 text-sm">No transactions yet.</p>;
  }
  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-50 flex items-center justify-between">
        <h3 className="font-extrabold text-gray-900">Transaction History</h3>
        <span className="text-xs text-gray-400">{transactions.length} transactions</span>
      </div>
      <div className="divide-y divide-gray-50">
        {transactions.map((t) => {
          const inflow = INFLOW[role]?.includes(t.kind);
          const Icon = t.kind === "refund" ? RotateCcw : inflow ? ArrowDownLeft : ArrowUpRight;
          return (
            <div key={t.id} className="px-6 py-4 flex items-center gap-4 hover:bg-gray-50/50 transition-colors">
              <div className="w-9 h-9 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center flex-shrink-0">
                <Icon className={`w-4 h-4 ${inflow ? "text-green-500" : "text-blue-500"}`} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-gray-900 truncate">{KIND_LABEL[t.kind]}: {t.deal_title}</p>
                <div className="flex items-center gap-3 mt-0.5">
                  <span className="text-xs text-gray-400">{formatDate(t.created_at)}</span>
                  {t.status === "failed" && t.failed_reason && (
                    <span className="text-[11px] text-red-400 truncate">{t.failed_reason}</span>
                  )}
                </div>
              </div>
              <div className="text-right flex-shrink-0">
                <p className={`font-extrabold text-sm ${inflow ? "text-emerald-600" : "text-gray-900"}`}>
                  {inflow ? "+" : ""}{formatMoney(t.amount)}
                </p>
                <StatusPill label={t.status} color={paymentStatusColor[t.status]} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
