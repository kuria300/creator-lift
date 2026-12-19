import { Bell,MessageCircle, Handshake,CreditCard,CalendarDays, Sparkles,} from "lucide-react";
import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "react-toastify";
import { fetchNotificationPreferences, saveNotificationPreferences } from "../../services/NotificationPreferences";
import { getAuthErrorMessage } from "../../utilities/authError";

const notificationSettings = [
  {
    id:"new_matched_request", // field name in api/notifications/preferences/
    title: "New Matched Request",
    description: "When a brand that shares your specialities posts a request",
    icon: Bell,
  },
  {
    id:"new_message", // field name in api/notifications/preferences/
    title: "New Message",
    description: "When someone sends you a chat message",
    icon: MessageCircle,
  },
  {
    id:"deal_status_update", // field name in api/notifications/preferences/
    title: "Deal Status Update",
    description: "New proposals, accepted or declined proposals, funded and completed deals",
    icon: Handshake,
  },
  {
    id:"payment_received", // field name in api/notifications/preferences/
    title: "Payment Received",
    description: "When a payout or refund reaches your M-Pesa",
    icon: CreditCard,
  },
  {
    id:"weekly_digest", // field name in api/notifications/preferences/
    title: "Weekly Digest",
    description: "A weekly summary of your activity",
    icon: CalendarDays,
    comingSoon: true, // saved, but there is no email sender yet
  },
  {
    id:"product_updates", // field name in api/notifications/preferences/
    title: "Product Updates",
    description: "News and updates from Creator-Lift",
    icon: Sparkles,
    comingSoon: true, // saved, but there is no email sender yet
  },
];
export default function Payments (){

// null until the saved toggles load (the server answers with defaults when nothing was saved yet)
const [notify, setNotify]=useState(null)
const [saving, setSaving]=useState(false)
const [loadError, setLoadError]=useState("")

useEffect(()=>{
  let cancelled = false
  fetchNotificationPreferences()
    .then((prefs)=> !cancelled && setNotify(prefs))
    .catch((err)=> !cancelled && setLoadError(getAuthErrorMessage(err, "Could not load your notification settings.")))
  return ()=>{ cancelled = true }
}, [])

const save = async ()=>{
  if (!notify || saving) return
  setSaving(true)
  try{
    setNotify(await saveNotificationPreferences(notify))
    toast.success("Notification settings saved.")
  }catch(err){
    toast.error(getAuthErrorMessage(err, "Could not save your notification settings."))
  }finally{
    setSaving(false)
  }
}

const toggleNotification =(id)=>{
  setNotify((prev)=>({
    ...prev,
    [id]: !prev[id]
}))

}

 
    return(
        <>
          <section className="flex-1 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                <div className="space-y-10 p-8">

                  <div>
                    <h2 className="text-2xl font-bold text-gray-900">
                    Notification Preferences
                    </h2>
                    <p className="mt-2 text-sm text-gray-500">
                      Choose how and when you'd like to be notified
                    </p>
                 </div>
                 {loadError && <p className="text-sm text-red-500">{loadError}</p>}
                 {!notify && !loadError && (
                   <div className="flex justify-center py-8"><LoaderCircle className="w-5 h-5 animate-spin text-sky-500" /></div>
                 )}
                 {notify && (
                 <div className="space-y-4">
                  {notificationSettings.map((setting)=>{
                    const { id, title, description, comingSoon } = setting
                    const Icon = setting.icon
                    return (
                    <div key={id} className="flex items-center justify-between py-3 border-b border-gray-50">
                      <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-gray-50">
                          <Icon className="w-4 h-4 text-gray-500" />
                        </div>

                        <div>
                          <p className="text-sm font-bold text-gray-700 flex items-center gap-2">
                            {title}
                            {comingSoon && <span className="px-1.5 py-0.5 rounded-md bg-gray-100 text-[10px] font-bold uppercase tracking-wide text-gray-400">Coming soon</span>}
                          </p>
                          <p className="text-xs text-gray-400 mt-0.5">
                            {description}
                          </p>
                        </div>
                        </div>

                        <button 
                        type="button"
                        onClick={()=>toggleNotification(id)}
                        className={`relative w-11 h-6 rounded-full transition-colors duration-200 ${
                        notify[id] ? "bg-blue-500" : "bg-gray-200"
                         }`}>
                            <span
                              className={`absolute top-1 left-0 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${
                                notify[id] ? "translate-x-6" : "translate-x-1"
                              }`}
                            />
                        </button>

                    </div>
                  )})}

                 </div>
                 )}
                  <div className="flex justify-end">
                    <button onClick={save} disabled={!notify || saving} className="rounded-xl bg-black px-6 py-3 text-sm font-semibold text-white transition hover:bg-gray-800 disabled:opacity-50">
                        {saving ? "Saving..." : "Save Changes"}
                    </button>
                    </div>
                </div>
          </section>
        </>
    )
}