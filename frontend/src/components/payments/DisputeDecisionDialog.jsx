import { toast } from "react-toastify";
import ConfirmDialog from "./ConfirmDialog";
import { resolveDispute } from "../../services/Payments";
import { formatMoney } from "../../utilities/escrow";

// admin confirm step for "pay creator" / "refund brand" on a dispute; used by the overview and the disputes page
export default function DisputeDecisionDialog({ decision, dispute, onDone, onClose }) {
  const decide = async (note) => {
    await resolveDispute(dispute.id, decision, note);
    toast.success(decision === "release" ? "Creator paid. Dispute closed." : "Brand refunded. Dispute closed.");
    onDone?.();
  };

  return (
    <ConfirmDialog
      title={decision === "release" ? "Pay the creator?" : "Refund the brand?"}
      message={decision === "release"
        ? `${dispute.creator_username} gets paid (92%) and the dispute closes. This cannot be undone.`
        : `${dispute.brand_username} gets the full ${formatMoney(dispute.amount)} back and the dispute closes. This cannot be undone.`}
      confirmLabel={decision === "release" ? "Pay creator" : "Refund brand"}
      tone={decision === "release" ? "green" : "red"}
      noteMode="required"
      onConfirm={decide}
      onClose={onClose}
    />
  );
}
