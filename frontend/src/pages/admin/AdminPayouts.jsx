import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle, Eye, Lock, LoaderCircle, Percent, RotateCcw } from "lucide-react";
import { toast } from "react-toastify";
import { fetchAdminPayouts } from "../../services/Payments";
import { formatCompactMoney, formatDate, formatMoney } from "../../utilities/escrow";
import { pillClass } from "../../utilities/statusPills";
import { DetailList, StatCards } from "../../components/payments/PaymentsShared";
import Modal from "../../components/ui/Modal";
import TableCard from "../../components/ui/TableCard";
import FilterPills from "../../components/ui/FilterPills";

const FILTERS = { All: null, Payouts: "payout", Refunds: "refund", Fees: "fee", Failed: "failed" };

function StatusBadge({ status }) {
  return <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${pillClass("payment", status)}`}>{status}</span>;
}

export default function AdminPayouts() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  // ?tab=<tab label> picks the tab (overview cards link to Fees / Failed)
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(() => (Object.hasOwn(FILTERS, searchParams.get("tab") ?? "") ? searchParams.get("tab") : "All"));
  const [viewing, setViewing] = useState(null); // payment row shown in the details modal
  const [search, setSearch] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        setData(await fetchAdminPayouts());
      } catch (err) {
        console.error(err);
        toast.error("Could not load payouts.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <LoaderCircle className="animate-spin w-6 h-6 text-sky-500" />
      </div>
    );
  }
  if (!data) return <p className="text-center py-16 text-gray-400 text-sm">Payouts are unavailable right now.</p>;

  const filter = FILTERS[tab];
  const needle = search.trim().toLowerCase();
  const rows = data.payments
    .filter((p) => !filter || (filter === "failed" ? p.status === "failed" : p.kind === filter))
    .filter((p) => !needle || [p.deal_title, p.kind, p.status, p.phone, p.tracking_id, p.intasend_invoice_id, p.failed_reason]
      .some((v) => (v ?? "").toLowerCase().includes(needle)));
  const cards = [
    { label: "Paid to Creators", value: formatCompactMoney(data.summary.paid_out), title: formatMoney(data.summary.paid_out), icon: CheckCircle, color: "green" },
    { label: "Refunded to Brands", value: formatCompactMoney(data.summary.refunded), title: formatMoney(data.summary.refunded), icon: RotateCcw, color: "neutral" },
    { label: "Fees Earned", value: formatCompactMoney(data.summary.fees_earned), title: formatMoney(data.summary.fees_earned), icon: Percent, color: "blue" },
  ];
  const columns = [
    { key: "deal", header: "Deal", render: (p) => <p className="font-bold text-gray-900 max-w-[220px] truncate" title={p.deal_title}>{p.deal_title}</p> },
    { key: "type", header: "Type", render: (p) => <span className="capitalize text-gray-600">{p.kind}</span> },
    { key: "to", header: "To", render: (p) => <span className="font-mono text-xs text-gray-500">{p.phone ?? "—"}</span> },
    { key: "tracking", header: "Tracking", render: (p) => <span className="font-mono text-xs text-gray-400">{p.tracking_id ?? "—"}</span> },
    { key: "date", header: "Date", render: (p) => <span className="text-gray-500">{formatDate(p.created_at)}</span> },
    { key: "amount", header: "Amount", align: "right", render: (p) => <span className="font-extrabold text-gray-900">{formatMoney(p.amount)}</span> },
    { key: "status", header: "Status", align: "right", render: (p) => (
      <div>
        <StatusBadge status={p.status} />
        {p.status === "failed" && p.failed_reason && (
          <p className="text-[11px] text-red-400 mt-1 max-w-[220px] ml-auto truncate" title={p.failed_reason}>{p.failed_reason}</p>
        )}
      </div>
    ) },
    { key: "actions", header: "", align: "right", render: (p) => (
      <button type="button" onClick={() => setViewing(p)}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs transition-all bg-white border border-gray-200 text-gray-700 hover:bg-gray-50">
        <Eye className="w-3.5 h-3.5" /> Details
      </button>
    ) },
  ];

  return (
    <section className="py-12 px-6">
      <div className="max-w-[1200px] mx-auto">
        <p className="text-sm tracking-[0.2em] uppercase text-sky-500 mb-3">Admin</p>
        <h1 className="text-4xl font-extrabold tracking-tight text-gray-900">Payouts</h1>
      </div>

      <StatCards cards={cards} />

      <div className="max-w-[1200px] mx-auto mt-6">
        <TableCard
          columns={columns}
          rows={rows}
          getRowKey={(p) => p.id}
          search={{ value: search, onChange: setSearch, placeholder: "Search deal, phone or tracking ID..." }}
          toolbarExtra={<FilterPills options={Object.keys(FILTERS)} active={tab} onChange={setTab} />}
          resetKey={`${tab}|${needle}`}
          minWidth="min-w-[900px]"
        />
      </div>

      {viewing && (
        <Modal open onClose={() => setViewing(null)} title={viewing.deal_title} subtitle={`${viewing.kind} · ${formatMoney(viewing.amount)}`}>
          <div className="space-y-5">
            <div className="flex items-center gap-2">
              <StatusBadge status={viewing.status} />
            </div>
            {viewing.status === "failed" && viewing.failed_reason && (
              <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3 whitespace-pre-line">{viewing.failed_reason}</p>
            )}
            <DetailList rows={[
              ["Type", viewing.kind],
              ["Amount", formatMoney(viewing.amount)],
              ["To (M-PESA)", viewing.phone],
              ["Tracking ID", viewing.tracking_id],
              ["Invoice ID", viewing.intasend_invoice_id],
              ["Created", formatDate(viewing.created_at)],
              ["Updated", formatDate(viewing.updated_at)],
              ["Deal ID", <span key="id" className="font-mono text-xs">{viewing.deal_id}</span>],
            ]} />
            <div className="flex justify-end">
              <Link to={`/admin/escrows?tab=All&deal=${viewing.deal_id}`}
                className="flex items-center gap-1.5 px-4 py-2.5 bg-gray-900 text-white font-bold text-sm rounded-xl hover:bg-gray-800">
                <Lock className="w-4 h-4" /> View escrow
              </Link>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}

