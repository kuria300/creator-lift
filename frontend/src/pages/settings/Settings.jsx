import { useState } from "react";
import { useAuth } from "../../context/context";
import { User, Bell, CreditCard, Shield, Link2, Camera} from "lucide-react";
import Security from "../../components/ui/Security";
import Profile from "../../components/ui/Profile";
import Payments from "../../components/ui/Payments";
import Integrations from "../../components/ui/Integrations";

const menuItems = [
  { name: "Profile", icon: User },
  { name: "Notifications", icon: Bell },
  { name: "Security", icon: Shield },
  { name: "Integrations", icon: Link2 },
];


const Settings = () => {
  const { isOpen } = useAuth();
 const [active, setActive] = useState('Profile')


  return (
    <>
        <div className="min-h-screen bg-gray-100/50 -mt-4"> {/* layout pads 80px under a 64px navbar; pull the white header up to meet it */}
           
            <div className="bg-white border-y border-gray-200 px-6 py-8"> {/* top border = the line under the navbar */}
              <div className="max-w-5xl mx-auto text-start">
                <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">
                  Settings
                </h1>
                <p className="text-gray-500 mt-2">
                  Manage your account, notifications, and preferences.
                </p>
              </div>
            </div>

              <div className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10 md:flex-row">
              {/* Sidebar */}
              <aside className="w-full md:w-60 shrink-0">
                <ul className="space-y-3">
                  {menuItems.map(({ name, icon: Icon }) => (
                    <li key={name}>
                      <button
                       onClick={()=> setActive(name)}
                        className={`flex w-full items-center gap-3 rounded-xl px-4 py-2 text-sm font-medium transition-all ${
                          name === active
                            ? "bg-blue-100/90 text-blue-600 shadow-sm'"
                            : "text-gray-500 hover:bg-blue-100/30 hover:text-gray-900"
                        }`}
                      >
                        <Icon size={18} />
                        {name}
                      </button>
                    </li>
                  ))}
                </ul>
              </aside>


               {active === "Profile" && (
                <Profile />
               )}

                {active === 'Security' && (
                   <Security />
                )}

                {active === 'Notifications' && (
                  <Payments />
                )}

                {active === 'Integrations' &&(
                  <Integrations />
                )}

                

              </div>
          </div>

    </>
  );
};

export default Settings;