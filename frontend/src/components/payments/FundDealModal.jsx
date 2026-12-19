import { useEffect, useRef, useState } from "react";
import { CheckCircle2, LoaderCircle, Smartphone, XCircle } from "lucide-react";
import { toast } from "react-toastify";
import Modal from "../ui/Modal";
import { fetchPaymentStatus, fundDeal } from "../../services/Payments";
import { getAuthErrorMessage } from "../../utilities/authError";
import { formatMoney } from "../../utilities/escrow";

const POLL_MS = 4000;
const GIVE_UP_MS = 3 * 60 * 1000; // M-Pesa prompts expire long before this

// Kenyan Safaricom number, same rule as the backend's normalize_phone (0712..., 712..., +254712..., 254712...)
const PHONE_RE = /^(?:\+?254|0)?[17][0-9]{8}$/;

// `details` holds the per-field reason ({ phone: "..." } or ["..."]) without the "Phone: " prefix
// that the top-level `error` adds, so prefer it here
const firstText = (value) => {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return firstText(value[0]);
  if (value && typeof value === "object") return firstText(Object.values(value)[0]);
  return null;
};
const fundErrorMessage = (err) =>
  firstText(err?.response?.data?.details) ||
  getAuthErrorMessage(err, "Could not send the M-Pesa prompt. Please try again.");

/*
  step "form"    -> brand enters the M-Pesa number
  step "waiting" -> STK prompt sent; poll payment-status until the SERVER says funded or failed
  step "done" / "failed"
*/
export default function FundDealModal({ deal, defaultPhone, onClose, onFunded }) {
  const [phone, setPhone] = useState(defaultPhone ? `0${defaultPhone.slice(3)}` : "");
  const [step, setStep] = useState("form");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const pollRef = useRef(null);
  const startedRef = useRef(0);

  const stopPolling = () => clearInterval(pollRef.current);
  useEffect(() => stopPolling, []);

  const poll = async () => {
    try {
      const data = await fetchPaymentStatus(deal.deal_id);
      const status = data.escrow?.status;
      if (status === "funded") {
        stopPolling();
        setStep("done");
        toast.success("Payment received. Funds are now held in escrow.");
        onFunded?.();
        return;
      }
      const attempts = (data.escrow?.payments ?? []).filter((p) => p.kind === "collection");
      const latest = attempts[0]; // newest first
      if (latest?.status === "failed") {
        stopPolling();
        setError(latest.failed_reason || "The payment was not completed.");
        setStep("failed");
        return;
      }
      if (Date.now() - startedRef.current > GIVE_UP_MS) {
        stopPolling();
        setError("We haven't heard back from M-Pesa yet. If you paid, it will show here once confirmed.");
        setStep("failed");
      }
    } catch (err) {
      // a single failed poll is not fatal, keep trying until GIVE_UP_MS
      console.error(err);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const cleaned = phone.replace(/[\s-]/g, "");
    if (!PHONE_RE.test(cleaned)) {
      setError("Enter a valid Safaricom number, e.g. 0712345678");
      return;
    }
    setSubmitting(true);
    try {
      await fundDeal(deal.deal_id, cleaned);
      setStep("waiting");
      startedRef.current = Date.now();
      pollRef.current = setInterval(poll, POLL_MS);
    } catch (err) {
      setError(fundErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={submitting}
      title="Fund deal via M-PESA"
      subtitle={`${deal.title} · ${formatMoney(deal.amount)}`}
    >
      {step === "form" && (
        <form onSubmit={submit} noValidate className="space-y-5">
          <div className="rounded-xl bg-blue-50 border border-blue-100 p-4 text-xs text-blue-700 leading-relaxed">
            Your payment is locked in escrow. The creator only gets paid ({formatMoney(deal.creator_amount)}) after you approve
            their work. The platform fee is {formatMoney(deal.fee)}.
          </div>
          <div>
            <label htmlFor="fund-phone" className="mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-500">
              M-PESA number
            </label>
            <input
              id="fund-phone"
              inputMode="tel"
              placeholder="0712345678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 px-4 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50"
            />
            {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={submitting}
              className="px-4 py-2.5 bg-white border border-gray-200 text-gray-700 font-bold text-sm rounded-xl hover:bg-gray-50 disabled:opacity-40">
              Cancel
            </button>
            <button type="submit" disabled={submitting}
              className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white text-sm font-semibold rounded-xl hover:bg-gray-800 disabled:opacity-40">
              {submitting ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Smartphone className="w-4 h-4" />}
              Send M-PESA prompt
            </button>
          </div>
        </form>
      )}

      {step === "waiting" && (
        <div className="flex flex-col items-center text-center gap-3 py-6">
          <LoaderCircle className="w-10 h-10 text-blue-500 animate-spin" />
          <p className="font-bold text-gray-900">Check your phone</p>
          <p className="text-sm text-gray-500 max-w-xs">
            Enter your M-PESA PIN to pay {formatMoney(deal.amount)}. This screen updates by itself once M-PESA confirms.
          </p>
        </div>
      )}

      {step === "done" && (
        <div className="flex flex-col items-center text-center gap-3 py-6">
          <CheckCircle2 className="w-10 h-10 text-green-500" />
          <p className="font-bold text-gray-900">Funds secured in escrow</p>
          <button onClick={onClose} className="mt-2 px-5 py-2.5 bg-gray-900 text-white text-sm font-semibold rounded-xl hover:bg-gray-800">
            Done
          </button>
        </div>
      )}

      {step === "failed" && (
        <div className="flex flex-col items-center text-center gap-3 py-6">
          <XCircle className="w-10 h-10 text-red-400" />
          <p className="font-bold text-gray-900">Payment not confirmed</p>
          <p className="text-sm text-gray-500 max-w-xs">{error}</p>
          <button onClick={() => { setError(""); setStep("form"); }}
            className="mt-2 px-5 py-2.5 bg-gray-900 text-white text-sm font-semibold rounded-xl hover:bg-gray-800">
            Try again
          </button>
        </div>
      )}
    </Modal>
  );
}
