import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, Eye, PhoneOff, RotateCcw, Send, X } from "lucide-react";
import { toast } from "react-toastify";
import { adminRefund, adminRelease, fetchAdminEscrows } from "../../services/Payments";
import { formatDate, formatMoney } from "../../utilities/escrow";
import { pillClass } from "../../utilities/statusPills";
import { DetailList } from "../../components/payments/PaymentsShared";
import ConfirmDialog from "../../components/payments/ConfirmDialog";
import Modal from "../../components/ui/Modal";
import TableCard from "../../components/ui/TableCard";
import FilterPills from "../../components/ui/FilterPills";

// filter label -> which escrows it keeps ("Disputed" is the open-dispute flag, not an escrow status)
const FILTERS = {
  All: () => true,
  Pending: (e) => e.status === "pending",
  Funded: (e) => e.status === "funded",
  Released: (e) => e.status === "released",
  Refunded: (e) => e.status === "refunded",
  Disputed: (e) => e.has_open_dispute,
};

const actionBtn = "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs transition-all";

export default function AdminEscrows() {
  // ?tab=<filter label> picks the filter, ?deal=<deal id> shows only that deal (links from overview / disputes / payouts)
  const [searchParams, setSearchParams] = useSearchParams();
  const focusDealId = searchParams.get("deal");
  const [tab, setTab] = useState(() => (Object.hasOwn(FILTERS, searchParams.get("tab") ?? "") ? searchParams.get("tab") : "Funded"));
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState(null); // null while the first load runs
  const [loadError, setLoadError] = useState(false);
  const [action, setAction] = useState(null); // { kind: 'release' | 'refund', escrow }
  const [viewing, setViewing] = useState(null); // escrow row shown in the details modal

  // every escrow at once (the endpoint is not paginated), so filters and search run here
  const load = useCallback(() => (
    fetchAdminEscrows()
      .then((data) => { setRows(data.escrows); setLoadError(false); })
      .catch((err) => {
        console.error(err);
        toast.error("Could not load escrows.");
        setLoadError(true);
        setRows((prev) => prev ?? []);
      })
  ), []);

  useEffect(() => { load(); }, [load]);

  const run = async (kind, escrow, note) => {
    if (kind === "release") await adminRelease(escrow.deal_id, note);
    else await adminRefund(escrow.deal_id, note);
    toast.success(kind === "release" ? "Released to the creator." : "Refund sent to the brand.");
    load();
  };

  const clearFocus = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("deal");
    setSearchParams(next, { replace: true });
  };

  const needle = search.trim().toLowerCase();
  const visible = rows === null ? null : rows
    .filter((e) => !focusDealId || e.deal_id === focusDealId)
    .filter(FILTERS[tab])
    .filter((e) => !needle || [e.deal_title, e.brand_username, e.creator_username, e.status, e.deal_id]
      .some((v) => (v ?? "").toLowerCase().includes(needle)));

  const columns = [
    { key: "deal", header: "Deal", render: (e) => (
      <div className="min-w-0">
        <p className="font-bold text-gray-900 max-w-[260px] truncate" title={e.deal_title}>{e.deal_title}</p>
        <p className="text-[10px] sm:text-xs text-gray-400">{e.brand_username} → {e.creator_username}</p>
      </div>
    ) },
    { key: "status", header: "Status", render: (e) => (
      <div className="flex flex-col items-start gap-1">
        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${pillClass("escrow", e.status)}`}>{e.status}</span>
        {e.has_open_dispute && (
          <Link to={`/admin/disputes?tab=Open&deal=${e.deal_id}`} className="flex items-center gap-1 text-[10px] font-bold text-amber-600 uppercase hover:underline">
            <AlertTriangle className="w-3.5 h-3.5" /> Open dispute · view
          </Link>
        )}
        {e.status === "funded" && !e.creator_has_phone && (
          <span className="flex items-center gap-1 text-[10px] font-bold text-red-500 uppercase">
            <PhoneOff className="w-3.5 h-3.5" /> No M-PESA number
          </span>
        )}
      </div>
    ) },
    { key: "funded", header: "Funded", render: (e) => <span className="text-gray-500">{e.funded_at ? formatDate(e.funded_at) : "—"}</span> },
    { key: "closed", header: "Closed", render: (e) => <span className="text-gray-500">{e.closed_at ? formatDate(e.closed_at) : "—"}</span> },
    { key: "amount", header: "Amount", align: "right", render: (e) => (
      <div>
        <p className="font-extrabold text-gray-900">{formatMoney(e.amount)}</p>
        <p className="text-[10px] sm:text-xs text-gray-400">fee {formatMoney(e.fee)} · creator {formatMoney(e.creator_amount)}</p>
      </div>
    ) },
    { key: "actions", header: "Actions", align: "right", render: (e) => (
      <div className="flex justify-end gap-1.5">
        <button onClick={() => setViewing(e)} className={`${actionBtn} bg-white border border-gray-200 text-gray-700 hover:bg-gray-50`}>
          <Eye className="w-3.5 h-3.5" /> Details
        </button>
        {e.status === "funded" && (
          <>
            <button onClick={() => setAction({ kind: "release", escrow: e })} disabled={!e.creator_has_phone}
              title={e.creator_has_phone ? "" : "The creator must add an M-PESA number first"}
              className={`${actionBtn} bg-green-600 text-white hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed`}>
              <Send className="w-3.5 h-3.5" /> Release
            </button>
            <button onClick={() => setAction({ kind: "refund", escrow: e })} className={`${actionBtn} bg-white border border-gray-200 text-gray-700 hover:bg-gray-50`}>
              <RotateCcw className="w-3.5 h-3.5" /> Refund
            </button>
          </>
        )}
      </div>
    ) },
  ];

  return (
    <section className="py-12 px-6">
      <div className="max-w-[1200px] mx-auto">
        <p className="text-sm tracking-[0.2em] uppercase text-sky-500 mb-3">Admin</p>
        <h1 className="text-4xl font-extrabold tracking-tight text-gray-900">Deals &amp; escrows</h1>
        <p className="text-gray-500 mt-2 mb-6">Release pays the creator 92%. Refund sends the full amount back to the brand.</p>

        <TableCard
          columns={columns}
          rows={visible}
          getRowKey={(e) => e.id}
          search={{ value: search, onChange: setSearch, placeholder: "Search deal, brand or creator..." }}
          toolbarExtra={<FilterPills options={Object.keys(FILTERS)} active={tab} onChange={setTab} />}
          toolbarBelow={focusDealId && (
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span>Showing one deal only <span className="font-mono">{focusDealId}</span></span>
              <button type="button" onClick={clearFocus} className="inline-flex items-center gap-1 font-bold text-blue-500 hover:text-blue-700">
                <X className="w-3.5 h-3.5" /> Show all
              </button>
            </div>
          )}
          emptyText={loadError ? "Could not load escrows." : "No escrows here."}
          resetKey={`${tab}|${needle}|${focusDealId ?? ""}`}
          minWidth="min-w-[960px]"
        />
      </div>

      {viewing && (
        <Modal open onClose={() => setViewing(null)} title={viewing.deal_title} subtitle={`${viewing.brand_username} → ${viewing.creator_username}`}>
          <div className="space-y-5">
            <DetailList rows={[
              ["Escrow status", viewing.status],
              ["Deal status", viewing.deal_status],
              ["Amount", formatMoney(viewing.amount)],
              ["Platform fee", formatMoney(viewing.fee)],
              ["Creator gets", formatMoney(viewing.creator_amount)],
              ["Creator M-PESA", viewing.creator_has_phone ? "On file" : "Missing"],
              ["Open dispute", viewing.has_open_dispute ? "Yes" : "No"],
              ["Created", formatDate(viewing.created_at)],
              ["Funded", formatDate(viewing.funded_at)],
              ["Closed", formatDate(viewing.closed_at)],
              ["Deal ID", <span key="id" className="font-mono text-xs">{viewing.deal_id}</span>],
            ]} />
            <div className="flex flex-wrap justify-end gap-2">
              {viewing.has_open_dispute && (
                <Link to={`/admin/disputes?tab=Open&deal=${viewing.deal_id}`}
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-white border border-amber-200 text-amber-600 font-bold text-sm rounded-xl hover:bg-amber-50">
                  <AlertTriangle className="w-4 h-4" /> View dispute
                </Link>
              )}
              {viewing.status === "funded" && (
                <>
                  <button onClick={() => { setAction({ kind: "refund", escrow: viewing }); setViewing(null); }}
                    className="flex items-center gap-1.5 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 font-bold text-sm rounded-xl hover:bg-gray-50">
                    <RotateCcw className="w-4 h-4" /> Refund
                  </button>
                  <button onClick={() => { setAction({ kind: "release", escrow: viewing }); setViewing(null); }} disabled={!viewing.creator_has_phone}
                    title={viewing.creator_has_phone ? "" : "The creator must add an M-PESA number first"}
                    className="flex items-center gap-1.5 px-4 py-2.5 bg-green-600 text-white font-bold text-sm rounded-xl hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed">
                    <Send className="w-4 h-4" /> Release
                  </button>
                </>
              )}
            </div>
          </div>
        </Modal>
      )}

      {action && (
        <ConfirmDialog
          title={action.kind === "release" ? "Release to creator?" : "Refund the brand?"}
          message={action.kind === "release"
            ? `${action.escrow.creator_username} receives ${formatMoney(action.escrow.creator_amount)} on M-PESA and the platform keeps ${formatMoney(action.escrow.fee)}. This cannot be undone.`
            : `${action.escrow.brand_username} gets the full ${formatMoney(action.escrow.amount)} back on M-PESA. This cannot be undone.`}
          confirmLabel={action.kind === "release" ? "Release payment" : "Send refund"}
          tone={action.kind === "release" ? "green" : "red"}
          noteMode={action.escrow.has_open_dispute ? "required" : "optional"}
          onConfirm={(note) => run(action.kind, action.escrow, note)}
          onClose={() => setAction(null)}
        />
      )}
    </section>
  );
}

