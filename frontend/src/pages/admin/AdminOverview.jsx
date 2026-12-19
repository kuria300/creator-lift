import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ChevronRight, LoaderCircle, Lock, Percent, RotateCcw, Send, ShieldCheck, Wallet } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "../../context/context";
import { fetchAdminDisputes, fetchAdminEscrows, fetchAdminPayouts } from "../../services/Payments";
import { formatCompactMoney, formatDate, formatMoney } from "../../utilities/escrow";
import { DetailList, StatCards, StatusPill } from "../../components/payments/PaymentsShared";
import Modal from "../../components/ui/Modal";
import DisputeDecisionDialog from "../../components/payments/DisputeDecisionDialog";
import AdminChatModal from "../../components/payments/AdminChatModal";

// IntaSend's wallet list shape is not confirmed yet: accept a plain list or { results: [...] }
const walletRows = (wallets) => (Array.isArray(wallets) ? wallets : wallets?.results ?? []);

export default function AdminOverview() {
  const { user } = useAuth();
  const username = user?.username || user?.data?.username; // same lookup the dashboards use
  const [escrows, setEscrows] = useState(null);
  const [payouts, setPayouts] = useState(null);
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewing, setViewing] = useState(null); // dispute shown in the details modal
  const [deciding, setDeciding] = useState(null); // { decision, dispute }
  const [chatId, setChatId] = useState(null); // conversation shown read-only

  const load = useCallback(async () => {
    try {
      const [e, p, d] = await Promise.all([fetchAdminEscrows(), fetchAdminPayouts(), fetchAdminDisputes("open")]);
      setEscrows(e);
      setPayouts(p);
      setDisputes(d.disputes);
    } catch (err) {
      console.error(err);
      toast.error("Could not load the admin overview.");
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
  if (!escrows || !payouts) return <p className="text-center py-16 text-gray-400 text-sm">Admin data is unavailable right now.</p>;

  const t = escrows.totals;
  const cards = [
    { label: "Locked in Escrow", value: formatCompactMoney(t.locked), title: formatMoney(t.locked), icon: Lock, color: "blue", to: "/admin/escrows?tab=Funded",
      hint: `${t.funded_count} funded ${t.funded_count === 1 ? "escrow" : "escrows"}` },
    { label: "Fees Earned", value: formatCompactMoney(t.fees_earned), title: formatMoney(t.fees_earned), icon: Percent, color: "green", to: "/admin/payouts?tab=Fees",
      hint: `Paid out ${formatCompactMoney(payouts.summary.paid_out)}` },
    { label: "Open Disputes", value: t.open_disputes, icon: AlertTriangle, color: t.open_disputes ? "amber" : "neutral", to: "/admin/disputes?tab=Open",
      hint: t.open_disputes ? "Waiting for your decision" : "Nothing to review" },
    { label: "Failed Payouts", value: t.failed_payouts, icon: Wallet, color: t.failed_payouts ? "amber" : "neutral", to: "/admin/payouts?tab=Failed",
      hint: t.failed_payouts ? "Need a retry" : "All payouts went through" },
  ];
  const wallets = walletRows(payouts.wallets);

  return (
    <section className="py-8 px-4 sm:py-12 sm:px-6">
      <div className="max-w-[1200px] mx-auto">
        <p className="text-[11px] sm:text-sm tracking-[0.2em] uppercase text-sky-500 mb-1.5 sm:mb-3">
          {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · Admin
        </p>
        <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-gray-900 break-words">
          Welcome back{username ? `, ${username}` : ""}
        </h1>
        <p className="text-sm font-bold text-gray-700 mt-1">Escrow overview</p>
        <p className="text-sm sm:text-base text-gray-500 mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          <ShieldCheck size={14} className="text-blue-400" /> {t.funded_count} funded of {t.count} escrows ·
          paid out {formatMoney(payouts.summary.paid_out)} · refunded {formatMoney(payouts.summary.refunded)}
        </p>
      </div>

      <StatCards cards={cards} columns={4} />

      <div className="max-w-[1200px] mx-auto grid lg:grid-cols-2 gap-6 mt-10">
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-50 flex items-center justify-between">
            <h3 className="font-extrabold text-gray-900">Open disputes</h3>
            <Link to="/admin/disputes" className="text-xs font-bold text-blue-500 hover:text-blue-700 flex items-center gap-1">
              All disputes <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {disputes.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-gray-400">No open disputes.</p>
          ) : (
            <div className="divide-y divide-gray-50">
              {disputes.slice(0, 5).map((d) => (
                <button key={d.id} type="button" onClick={() => setViewing(d)} className="w-full text-left px-6 py-4 flex items-center gap-4 hover:bg-gray-50/50">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900 truncate">{d.deal_title}</p>
                    <p className="text-xs text-gray-400 truncate">
                      Opened by {d.opened_by_username} ({d.opened_by_role}) · {formatDate(d.created_at)}
                    </p>
                  </div>
                  <p className="text-sm font-extrabold text-gray-900">{formatMoney(d.amount)}</p>
                  <span className="text-xs font-bold text-blue-500 flex items-center gap-1">
                    Review <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-50">
            <h3 className="font-extrabold text-gray-900">IntaSend wallets</h3>
          </div>
          {payouts.wallet_error ? (
            <p className="px-6 py-10 text-center text-sm text-gray-400">{payouts.wallet_error}</p>
          ) : wallets.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-gray-400">No wallets returned.</p>
          ) : (
            <div className="divide-y divide-gray-50">
              {wallets.map((w, i) => (
                <div key={w.wallet_id ?? i} className="px-6 py-4 flex items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900">{w.label || w.wallet_type || "Wallet"}</p>
                    <p className="text-[11px] font-mono text-gray-400">{w.wallet_id}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-extrabold text-gray-900">
                      {w.currency} {Number(w.available_balance ?? w.current_balance ?? 0).toLocaleString()}
                    </p>
                    {w.current_balance != null && w.available_balance != null && (
                      <StatusPill label={`current ${Number(w.current_balance).toLocaleString()}`} color="gray" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {viewing && (
        <Modal open onClose={() => setViewing(null)} title={viewing.deal_title} subtitle={`Brand ${viewing.brand_username} · Creator ${viewing.creator_username}`}>
          <div className="space-y-5">
            <div className="rounded-xl bg-gray-50 border border-gray-100 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                {viewing.opened_by_username} ({viewing.opened_by_role}) says
              </p>
              <p className="text-sm text-gray-700 whitespace-pre-line">{viewing.reason}</p>
            </div>
            <DetailList rows={[
              ["Amount", formatMoney(viewing.amount)],
              ["Opened", formatDate(viewing.created_at)],
              ["Chat", viewing.conversation_id
                ? <button key="chat" type="button" onClick={() => setChatId(viewing.conversation_id)} className="text-xs font-bold text-blue-500 hover:text-blue-700">View chat</button>
                : "No chat between them"],
            ]} />
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/admin/disputes?tab=Open&deal=${viewing.deal_id}`} className="text-xs font-bold text-blue-500 hover:text-blue-700 flex items-center gap-1">
                Open in disputes <ChevronRight className="w-3.5 h-3.5" />
              </Link>
              <Link to={`/admin/escrows?tab=All&deal=${viewing.deal_id}`} className="text-xs font-bold text-blue-500 hover:text-blue-700 flex items-center gap-1">
                View escrow <ChevronRight className="w-3.5 h-3.5" />
              </Link>
              <div className="ml-auto flex gap-2">
                <button onClick={() => { setDeciding({ decision: "refund", dispute: viewing }); setViewing(null); }}
                  className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 text-gray-700 font-bold text-xs rounded-xl hover:bg-gray-50">
                  <RotateCcw className="w-3.5 h-3.5" /> Refund brand
                </button>
                <button onClick={() => { setDeciding({ decision: "release", dispute: viewing }); setViewing(null); }}
                  className="flex items-center gap-1.5 px-3 py-2 bg-green-600 text-white font-bold text-xs rounded-xl hover:bg-green-700">
                  <Send className="w-3.5 h-3.5" /> Pay creator
                </button>
              </div>
            </div>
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
