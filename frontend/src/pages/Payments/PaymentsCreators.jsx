import { useCallback, useEffect, useState } from "react";
import { CircleAlert, Clock, Flag, LoaderCircle, Lock, Pencil, Shield, Smartphone, TrendingUp } from "lucide-react";
import { toast } from "react-toastify";
import { fetchMyPayments, openDispute } from "../../services/Payments";
import { handleSaveProfile } from "../../services/CreatorDashboard";
import { escrowBadge, formatCompactMoney, formatDate, formatMoney } from "../../utilities/escrow";
import { EscrowStepsBar, StatCards, StatusPill, Tabs, TransactionList } from "../../components/payments/PaymentsShared";
import ConfirmDialog from "../../components/payments/ConfirmDialog";
import TableCard from "../../components/ui/TableCard";

const ROLE = "creator";

const TABS = ["Active Escrow", "Transaction History"];
const CLOSED = ["released", "refunded"];
const PHONE_RE = /^(?:\+?254|0)?[17][0-9]{8}$/; // same rule as backend normalize_phone

// 254712345678 -> 0712 345 678
const prettyPhone = (p) => (p ? `0${p.slice(3, 6)} ${p.slice(6, 9)} ${p.slice(9)}` : "");

function PayoutNumberCard({ phone, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    const cleaned = value.replace(/[\s-]/g, "");
    if (!PHONE_RE.test(cleaned)) {
      setError("Enter a valid Safaricom number, e.g. 0712345678");
      return;
    }
    setSaving(true);
    try {
      await handleSaveProfile({ mpesa_phone: cleaned });
      toast.success("Payout number saved.");
      setEditing(false);
      onSaved();
    } catch (err) {
      setError(err.message || "Could not save the number.");
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <form onSubmit={save} noValidate className="flex flex-col gap-1">
        <div className="flex gap-2">
          <input autoFocus inputMode="tel" placeholder="0712345678" value={value} onChange={(e) => setValue(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white py-2.5 px-3 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50 w-40" />
          <button type="submit" disabled={saving} className="px-4 py-2.5 bg-gray-900 text-white font-bold text-sm rounded-xl hover:bg-gray-800 disabled:opacity-40">
            {saving ? <LoaderCircle className="w-4 h-4 animate-spin" /> : "Save"}
          </button>
          <button type="button" onClick={() => setEditing(false)} className="px-3 text-sm font-bold text-gray-400 hover:text-gray-700">Cancel</button>
        </div>
        {error && <p className="text-xs text-red-500">{error}</p>}
      </form>
    );
  }

  return (
    <button onClick={() => { setValue(phone ? `0${phone.slice(3)}` : ""); setError(""); setEditing(true); }}
      className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border text-sm font-bold transition-all ${
        phone ? "bg-white border-gray-200 text-gray-900 hover:bg-gray-50" : "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100"
      }`}>
      <Smartphone className="w-4 h-4" />
      {phone ? <>Payouts to {prettyPhone(phone)}</> : "Add your M-PESA number to get paid"}
      <Pencil className="w-3.5 h-3.5 opacity-60" />
    </button>
  );
}

export default function PaymentsCreators() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(TABS[0]);
  const [escrowSearch, setEscrowSearch] = useState("");
  const [disputing, setDisputing] = useState(null);

  const load = useCallback(async () => {
    try {
      setData(await fetchMyPayments());
    } catch (err) {
      console.error(err);
      toast.error("Could not load payments. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <LoaderCircle className="animate-spin w-6 h-6 text-sky-500" />
      </div>
    );
  }
  if (!data) return <p className="text-center py-16 text-gray-400 text-sm">Payments are unavailable right now.</p>;

  const feePct = Math.round(Number(data.fee_rate) * 100);
  const activeDeals = data.deals.filter((d) => !CLOSED.includes(d.escrow_status) && d.deal_status !== "cancelled");

  const stats = [
    { label: "Held in Escrow for You", value: formatCompactMoney(data.stats.in_escrow), title: formatMoney(data.stats.in_escrow), icon: Lock, color: "blue" },
    { label: "Payout on the Way", value: formatCompactMoney(data.stats.pending_payout), title: formatMoney(data.stats.pending_payout), icon: Clock, color: "neutral" },
    { label: "Total Paid Out", value: formatCompactMoney(data.stats.paid_out), title: formatMoney(data.stats.paid_out), icon: TrendingUp, color: "green" },
  ];

  const handleDispute = async (deal, reason) => {
    await openDispute(deal.deal_id, reason);
    toast.success("Dispute opened. An admin will review this deal.");
    load();
  };

  return (
    <section className="py-12 px-6">
      <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight text-gray-900">Payments</h1>
          <p className="text-gray-500 mt-2 flex items-center gap-2">
            <Shield size={14} className="text-blue-400" /> Escrow-protected · Powered by IntaSend &amp; M-PESA
          </p>
        </div>
        <PayoutNumberCard phone={data.mpesa_phone} onSaved={load} />
      </div>

      <StatCards cards={stats} />
      <EscrowStepsBar />

      {!data.mpesa_phone && activeDeals.some((d) => d.escrow_status === "funded") && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          <CircleAlert className="w-4 h-4 flex-shrink-0" />
          A brand has funded your deal. Add your M-PESA number so you can be paid when they approve.
        </div>
      )}

      <Tabs tabs={TABS} active={activeTab} onChange={setActiveTab} />

      {activeTab === "Transaction History" ? (
        <TransactionList transactions={data.transactions} role="creator" />
      ) : (
        <TableCard
          search={{ value: escrowSearch, onChange: setEscrowSearch, placeholder: 'Search deals...' }}
          resetKey={escrowSearch}
          rows={activeDeals.filter((d) => {
            const q = escrowSearch.trim().toLowerCase()
            return !q || [d.title, d.brand_username, d.creator_username].some((v) => (v ?? '').toLowerCase().includes(q))
          })}
          getRowKey={(deal) => deal.deal_id}
          emptyText={escrowSearch.trim() ? `No escrow deals match "${escrowSearch.trim()}".` : 'You have no active escrow deals.'}
          minWidth="min-w-[860px]"
          columns={[
                { key: 'deal', header: 'Deal', render: (deal) => (
                  <div className="min-w-0">
                    <p className="font-bold text-gray-900 max-w-[240px] truncate" title={deal.title}>{deal.title}</p>
                    <p className="text-[10px] sm:text-xs font-bold text-blue-500 uppercase tracking-wider">Brand · {deal.brand_username}</p>
                  </div>
                ) },
                { key: 'status', header: 'Status', render: (deal) => <StatusPill {...escrowBadge(deal, ROLE)} /> },
                { key: 'funded', header: 'Funded', render: (deal) => <span className="text-gray-500">{deal.funded_at ? formatDate(deal.funded_at) : '—'}</span> },
                { key: 'due', header: 'Due', render: (deal) => <span className="text-gray-500">{deal.deadline ? formatDate(deal.deadline) : '—'}</span> },
                { key: 'amount', header: 'Amount', align: 'right', render: (deal) => (
                  <div title={`Deal ${formatMoney(deal.amount)} · fee (${feePct}%) ${formatMoney(deal.fee)} · You receive ${formatMoney(deal.creator_amount)}`}>
                    <p className="font-extrabold text-gray-900">{formatMoney(deal.amount)}</p>
                    <p className="text-[10px] sm:text-xs text-gray-400">fee {formatMoney(deal.fee)}</p>
                  </div>
                ) },
                { key: 'payout', header: 'You receive', align: 'right', render: (deal) => <span className="font-extrabold text-emerald-600">{formatMoney(deal.creator_amount)}</span> },
                { key: 'actions', header: 'Actions', align: 'right', render: (deal) => (
                  deal.escrow_status === "funded" && !deal.has_open_dispute ? (
                    <button onClick={() => setDisputing(deal)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs transition-all bg-white border border-gray-200 text-gray-500 hover:text-red-500 hover:border-red-200">
                      <Flag className="w-3.5 h-3.5" /> Report a problem
                    </button>
                  ) : <span className="text-gray-300">—</span>
                ) },
          ]}
        />
      )}

      {disputing && (
        <ConfirmDialog
          title="Report a problem"
          message="Tell us what went wrong. The money stays locked and an admin will review this deal and your chat with the brand."
          confirmLabel="Open dispute"
          tone="red"
          noteMode="required"
          noteMinLength={10}
          onConfirm={(reason) => handleDispute(disputing, reason)}
          onClose={() => setDisputing(null)}
        />
      )}
    </section>
  );
}
