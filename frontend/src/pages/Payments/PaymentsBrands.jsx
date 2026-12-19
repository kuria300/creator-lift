import { useCallback, useEffect, useState } from "react";
import { CheckCircle, CheckCircle2, Flag, LoaderCircle, Lock, Shield, Smartphone, Wallet } from "lucide-react";
import { toast } from "react-toastify";
import { approveDeal, fetchMyPayments, openDispute } from "../../services/Payments";
import { escrowBadge, formatCompactMoney, formatDate, formatMoney } from "../../utilities/escrow";
import { EscrowStepsBar, StatCards, StatusPill, Tabs, TransactionList } from "../../components/payments/PaymentsShared";
import FundDealModal from "../../components/payments/FundDealModal";
import ConfirmDialog from "../../components/payments/ConfirmDialog";
import TableCard from "../../components/ui/TableCard";

const ROLE = "brand";

const TABS = ["Active Escrow", "Transaction History"];
const CLOSED = ["released", "refunded"];

export default function PaymentsBrands() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(TABS[0]);
  const [escrowSearch, setEscrowSearch] = useState("");
  const [funding, setFunding] = useState(null);      // deal row being funded
  const [confirming, setConfirming] = useState(null); // { kind: 'approve' | 'dispute', deal }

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
  // cancelled deals with no money in them are noise on this page
  const activeDeals = data.deals.filter((d) => !CLOSED.includes(d.escrow_status) && d.deal_status !== "cancelled");

  const stats = [
    { label: "Total Funded", value: formatCompactMoney(data.stats.total_funded), title: formatMoney(data.stats.total_funded), icon: Wallet, color: "neutral" },
    { label: "Held in Escrow", value: formatCompactMoney(data.stats.held), title: formatMoney(data.stats.held), icon: Lock, color: "blue" },
    { label: "Released to Creators", value: formatCompactMoney(data.stats.released), title: formatMoney(data.stats.released), icon: CheckCircle, color: "green" },
  ];

  const handleApprove = async (deal) => {
    await approveDeal(deal.deal_id);
    toast.success("Approved. The creator's payout is on its way.");
    load();
  };

  const handleDispute = async (deal, reason) => {
    await openDispute(deal.deal_id, reason);
    toast.success("Dispute opened. The money stays locked until an admin decides.");
    load();
  };

  return (
    <section className="py-12 px-6">
      <div className="max-w-[1200px] mx-auto">
        <h1 className="text-4xl font-extrabold tracking-tight text-gray-900">Payments</h1>
        <p className="text-gray-500 mt-2 flex items-center gap-2">
          <Shield size={14} className="text-blue-400" /> Escrow-protected · Powered by IntaSend &amp; M-PESA
        </p>
      </div>

      <StatCards cards={stats} />
      <EscrowStepsBar />
      <Tabs tabs={TABS} active={activeTab} onChange={setActiveTab} />

      {activeTab === "Transaction History" ? (
        <TransactionList transactions={data.transactions} role="brand" />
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
          minWidth="min-w-[900px]"
          columns={[
                { key: 'deal', header: 'Deal', render: (deal) => (
                  <div className="min-w-0">
                    <p className="font-bold text-gray-900 max-w-[240px] truncate" title={deal.title}>{deal.title}</p>
                    <p className="text-[10px] sm:text-xs font-bold text-blue-500 uppercase tracking-wider">Creator · {deal.creator_username}</p>
                  </div>
                ) },
                { key: 'status', header: 'Status', render: (deal) => <StatusPill {...escrowBadge(deal, ROLE)} /> },
                { key: 'funded', header: 'Funded', render: (deal) => <span className="text-gray-500">{deal.funded_at ? formatDate(deal.funded_at) : '—'}</span> },
                { key: 'due', header: 'Due', render: (deal) => <span className="text-gray-500">{deal.deadline ? formatDate(deal.deadline) : '—'}</span> },
                { key: 'amount', header: 'Amount', align: 'right', render: (deal) => (
                  <div title={`Deal ${formatMoney(deal.amount)} · fee (${feePct}%) ${formatMoney(deal.fee)} · Creator gets ${formatMoney(deal.creator_amount)}`}>
                    <p className="font-extrabold text-gray-900">{formatMoney(deal.amount)}</p>
                    <p className="text-[10px] sm:text-xs text-gray-400">fee {formatMoney(deal.fee)}</p>
                  </div>
                ) },
                { key: 'payout', header: 'Creator gets', align: 'right', render: (deal) => <span className="font-extrabold text-emerald-600">{formatMoney(deal.creator_amount)}</span> },
                { key: 'actions', header: 'Actions', align: 'right', render: (deal) => {
                  const canFund = !deal.escrow_status || deal.escrow_status === "pending";
                  const canApprove = deal.escrow_status === "funded" && !deal.has_open_dispute;
                  if (!canFund && !canApprove) return <span className="text-gray-300">—</span>;
                  return (
                    <div className="flex justify-end gap-1.5">
                      {canFund && (
                        <button onClick={() => setFunding(deal)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs transition-all bg-gray-900 text-white hover:bg-gray-800">
                          <Smartphone className="w-3.5 h-3.5" /> Fund via M-PESA
                        </button>
                      )}
                      {canApprove && (
                        <>
                          <button onClick={() => setConfirming({ kind: "approve", deal })} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs transition-all bg-green-600 text-white hover:bg-green-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Release
                          </button>
                          <button onClick={() => setConfirming({ kind: "dispute", deal })} title="Report a problem" className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs transition-all bg-white border border-gray-200 text-gray-500 hover:text-red-500 hover:border-red-200">
                            <Flag className="w-3.5 h-3.5" /> Report
                          </button>
                        </>
                      )}
                    </div>
                  );
                } },
          ]}
        />
      )}

      {funding && (
        <FundDealModal deal={funding} defaultPhone={data.mpesa_phone} onClose={() => setFunding(null)} onFunded={load} />
      )}

      {confirming?.kind === "approve" && (
        <ConfirmDialog
          title="Approve and release payment?"
          message={`${confirming.deal.creator_username} will receive ${formatMoney(confirming.deal.creator_amount)} on M-PESA. This cannot be undone.`}
          confirmLabel="Approve & Release"
          tone="green"
          onConfirm={() => handleApprove(confirming.deal)}
          onClose={() => setConfirming(null)}
        />
      )}

      {confirming?.kind === "dispute" && (
        <ConfirmDialog
          title="Report a problem"
          message="Tell us what went wrong. The money stays locked and an admin will review this deal and your chat with the creator."
          confirmLabel="Open dispute"
          tone="red"
          noteMode="required"
          noteMinLength={10}
          onConfirm={(reason) => handleDispute(confirming.deal, reason)}
          onClose={() => setConfirming(null)}
        />
      )}
    </section>
  );
}
