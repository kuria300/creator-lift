import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Eye, Lock, MessageCircle, RotateCcw, Send, X } from "lucide-react";
import { toast } from "react-toastify";
import { fetchAdminDisputes } from "../../services/Payments";
import { formatDate, formatMoney } from "../../utilities/escrow";
import { pillClass } from "../../utilities/statusPills";
import { DetailList } from "../../components/payments/PaymentsShared";
import DisputeDecisionDialog from "../../components/payments/DisputeDecisionDialog";
import AdminChatModal from "../../components/payments/AdminChatModal";
import Modal from "../../components/ui/Modal";
import TableCard from "../../components/ui/TableCard";
import FilterPills from "../../components/ui/FilterPills";

// filter label -> dispute status ("" = all)
const FILTERS = { All: "", Open: "open", "Paid creator": "resolved_release", "Refunded brand": "resolved_refund" };
// older links use ?tab=Refunded
const TAB_ALIASES = { Refunded: "Refunded brand" };
const STATUS_LABEL = { open: "Open", resolved_release: "Paid creator", resolved_refund: "Refunded brand" };

const actionBtn = "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs transition-all";
const linkBtn = "inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-blue-500 hover:text-blue-700";

function StatusBadge({ status }) {
  return (
    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${pillClass("dispute", status)}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export default function AdminDisputes() {
  // ?tab=<filter label> picks the filter, ?deal=<deal id> shows only that deal's dispute (links from overview / escrows)
  const [searchParams, setSearchParams] = useSearchParams();
  const focusDealId = searchParams.get("deal");
  const [tab, setTab] = useState(() => {
    const fromUrl = searchParams.get("tab") ?? "";
    const label = TAB_ALIASES[fromUrl] ?? fromUrl;
    return Object.hasOwn(FILTERS, label) ? label : "Open";
  });
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState(null); // null while the first load runs
  const [loadError, setLoadError] = useState(false);
  const [deciding, setDeciding] = useState(null); // { decision, dispute }
  const [chatId, setChatId] = useState(null); // conversation shown read-only
  const [viewing, setViewing] = useState(null); // dispute shown in the details modal

  // every dispute at once (the endpoint is not paginated), so filters and search run here
  const load = useCallback(() => (
    fetchAdminDisputes()
      .then((data) => { setRows(data.disputes); setLoadError(false); })
      .catch((err) => {
        console.error(err);
        toast.error("Could not load disputes.");
        setLoadError(true);
        setRows((prev) => prev ?? []);
      })
  ), []);

  useEffect(() => { load(); }, [load]);

  const clearFocus = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("deal");
    setSearchParams(next, { replace: true });
  };

  const needle = search.trim().toLowerCase();
  const visible = rows === null ? null : rows
    .filter((d) => !focusDealId || d.deal_id === focusDealId)
    .filter((d) => !FILTERS[tab] || d.status === FILTERS[tab])
    .filter((d) => !needle || [d.deal_title, d.brand_username, d.creator_username, d.opened_by_username, d.reason, d.admin_note, d.deal_id]
      .some((v) => (v ?? "").toLowerCase().includes(needle)));

  // closeDetails: when opened from the details modal, close it so the decision dialog sits alone
  const decisionButtons = (d, closeDetails = false) => {
    const decide = (decision) => {
      setDeciding({ decision, dispute: d });
      if (closeDetails) setViewing(null);
    };
    return (
      <>
        <button onClick={() => decide("release")} className={`${actionBtn} bg-green-600 text-white hover:bg-green-700`}>
          <Send className="w-3.5 h-3.5" /> Pay creator
        </button>
        <button onClick={() => decide("refund")} className={`${actionBtn} bg-white border border-gray-200 text-gray-700 hover:bg-gray-50`}>
          <RotateCcw className="w-3.5 h-3.5" /> Refund brand
        </button>
      </>
    );
  };

  const columns = [
    { key: "deal", header: "Deal", render: (d) => (
      <div className="min-w-0">
        <p className="font-bold text-gray-900 max-w-[240px] truncate" title={d.deal_title}>{d.deal_title}</p>
        <p className="text-[10px] sm:text-xs text-gray-400">Brand {d.brand_username} · Creator {d.creator_username}</p>
      </div>
    ) },
    { key: "reason", header: "Reason", render: (d) => (
      <div className="min-w-0">
        <p className="text-[10px] sm:text-xs font-bold text-gray-400">{d.opened_by_username} ({d.opened_by_role})</p>
        <p className="text-gray-700 max-w-[260px] truncate" title={d.reason}>{d.reason}</p>
      </div>
    ) },
    { key: "status", header: "Status", render: (d) => <StatusBadge status={d.status} /> },
    { key: "opened", header: "Opened", render: (d) => <span className="text-gray-500">{formatDate(d.created_at)}</span> },
    { key: "amount", header: "Amount", align: "right", render: (d) => <span className="font-extrabold text-gray-900">{formatMoney(d.amount)}</span> },
    { key: "actions", header: "Actions", align: "right", render: (d) => (
      <div className="flex justify-end items-center gap-3">
        {d.conversation_id ? (
          <button type="button" onClick={() => setChatId(d.conversation_id)} className={linkBtn}>
            <MessageCircle className="w-3.5 h-3.5" /> View chat
          </button>
        ) : (
          <span className="text-[11px] sm:text-xs text-gray-400" title="No chat between them">No chat</span>
        )}
        <Link to={`/admin/escrows?tab=All&deal=${d.deal_id}`} className={linkBtn}>
          <Lock className="w-3.5 h-3.5" /> View escrow
        </Link>
        <button type="button" onClick={() => setViewing(d)} className={`${actionBtn} bg-white border border-gray-200 text-gray-700 hover:bg-gray-50`}>
          <Eye className="w-3.5 h-3.5" /> Details
        </button>
        {d.status === "open" && <div className="flex gap-1.5">{decisionButtons(d)}</div>}
      </div>
    ) },
  ];

  return (
    <section className="py-12 px-6">
      <div className="max-w-[1200px] mx-auto">
        <p className="text-sm tracking-[0.2em] uppercase text-sky-500 mb-3">Admin</p>
        <h1 className="text-4xl font-extrabold tracking-tight text-gray-900">Disputes</h1>
        <p className="text-gray-500 mt-2 mb-6">Read both sides and the chat, then pay the creator or refund the brand. All or nothing.</p>

        <TableCard
          columns={columns}
          rows={visible}
          getRowKey={(d) => d.id}
          search={{ value: search, onChange: setSearch, placeholder: "Search deal, user or reason..." }}
          toolbarExtra={<FilterPills options={Object.keys(FILTERS)} active={tab} onChange={setTab} />}
          toolbarBelow={focusDealId && (
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span>Showing one deal only <span className="font-mono">{focusDealId}</span></span>
              <button type="button" onClick={clearFocus} className="inline-flex items-center gap-1 font-bold text-blue-500 hover:text-blue-700">
                <X className="w-3.5 h-3.5" /> Show all
              </button>
            </div>
          )}
          emptyText={loadError ? "Could not load disputes." : "No disputes here."}
          resetKey={`${tab}|${needle}|${focusDealId ?? ""}`}
          minWidth="min-w-[1080px]"
        />
        <p className="mt-6 text-xs text-gray-400">
          Tip: deals and escrow amounts are on the <Link to="/admin/escrows" className="underline">escrows page</Link>.
        </p>
      </div>

      {viewing && (
        <Modal open onClose={() => setViewing(null)} title={viewing.deal_title} subtitle={`Brand ${viewing.brand_username} · Creator ${viewing.creator_username}`}>
          <div className="space-y-5">
            <DetailList rows={[
              ["Status", <StatusBadge key="status" status={viewing.status} />],
              ["Amount", formatMoney(viewing.amount)],
              ["Opened", formatDate(viewing.created_at)],
              ["Deal ID", <span key="id" className="font-mono text-xs">{viewing.deal_id}</span>],
            ]} />
            <div className="rounded-xl bg-gray-50 border border-gray-100 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                {viewing.opened_by_username} ({viewing.opened_by_role}) says
              </p>
              <p className="text-sm text-gray-700 whitespace-pre-line">{viewing.reason}</p>
            </div>
            {viewing.status !== "open" && viewing.admin_note && (
              <div className="rounded-xl bg-blue-50 border border-blue-100 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-400 mb-1">
                  Decision by {viewing.resolved_by_username} · {formatDate(viewing.resolved_at)}
                </p>
                <p className="text-sm text-blue-800 whitespace-pre-line">{viewing.admin_note}</p>
              </div>
            )}
            {viewing.status === "open" && (
              <div className="flex justify-end gap-2">{decisionButtons(viewing, true)}</div>
            )}
          </div>
        </Modal>
      )}

      <AdminChatModal conversationId={chatId} onClose={() => setChatId(null)} />

      {deciding && (
        <DisputeDecisionDialog
          decision={deciding.decision}
          dispute={deciding.dispute}
          onDone={load}
          onClose={() => setDeciding(null)}
        />
      )}
    </section>
  );
}

