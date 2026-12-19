import { Bell, CheckCircle2, FileText, Handshake, LoaderCircle, MessageSquare, Sparkles, Wallet, XCircle } from "lucide-react";

// icon + colour + where clicking takes you, per notification type (the backend's Notifications.TYPE_CHOICES)
const TYPES = {
  new_message:         { icon: MessageSquare, tone: "bg-blue-50 text-blue-600",       to: (n) => (n.conversation_id ? `/message?c=${n.conversation_id}` : "/message") },
  new_proposal:        { icon: FileText,      tone: "bg-sky-50 text-sky-600",         to: () => "/proposals" },
  proposal_accepted:   { icon: Handshake,     tone: "bg-emerald-50 text-emerald-600", to: () => "/deal" },
  proposal_rejected:   { icon: XCircle,       tone: "bg-gray-100 text-gray-500",      to: () => "/dashboard" },
  deal_started:        { icon: Handshake,     tone: "bg-blue-50 text-blue-600",       to: () => "/deal" },
  deal_completed:      { icon: CheckCircle2,  tone: "bg-emerald-50 text-emerald-600", to: () => "/deal" },
  payment_received:    { icon: Wallet,        tone: "bg-emerald-50 text-emerald-600", to: () => "/payments" },
  new_matched_request: { icon: Sparkles,      tone: "bg-amber-50 text-amber-600",     to: () => "/dashboard" },
  new_offer:           { icon: Bell,          tone: "bg-gray-100 text-gray-500",      to: () => "/offer" },
};

function timeAgo(iso) {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const steps = [[60, "m"], [24, "h"], [7, "d"]];
  let value = seconds / 60;
  for (const [size, unit] of steps) {
    if (value < size) return `${Math.floor(value)}${unit} ago`;
    value /= size;
  }
  return new Date(iso).toLocaleDateString();
}

// items: null while loading. onOpen(note, path) is called when a row is clicked.
export default function NotificationList({ items, onOpen }) {
  if (items === null) {
    return <div className="flex justify-center py-6"><LoaderCircle className="w-5 h-5 animate-spin text-sky-500" /></div>;
  }
  if (items.length === 0) {
    return <p className="text-sm text-gray-400 text-center py-6">You're all caught up.</p>;
  }
  return (
    <ul className="max-h-[60vh] sm:max-h-96 overflow-y-auto -mx-1 divide-y divide-gray-50">
      {items.map((note) => {
        const kind = TYPES[note.type] ?? TYPES.new_offer;
        const Icon = kind.icon;
        return (
          <li key={note.id}>
            <button
              type="button"
              onClick={() => onOpen(note, kind.to(note))}
              className={`w-full text-left flex items-start gap-3 px-2 py-2.5 rounded-lg hover:bg-gray-50 transition-colors ${note.is_read ? "" : "bg-blue-50/40"}`}
            >
              <span className={`mt-0.5 p-1.5 rounded-lg flex-shrink-0 ${kind.tone}`}><Icon className="w-4 h-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className={`text-sm truncate ${note.is_read ? "font-medium text-gray-700" : "font-bold text-gray-900"}`}>{note.title}</span>
                  {!note.is_read && <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" aria-label="unread" />}
                  <span className="ml-auto text-[10px] text-gray-400 whitespace-nowrap">{note.created_at ? timeAgo(note.created_at) : ""}</span>
                </span>
                {note.message && <span className="block text-xs text-gray-500 mt-0.5 line-clamp-2">{note.message}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
