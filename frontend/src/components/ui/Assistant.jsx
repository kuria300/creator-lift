import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useAuth } from "../../context/context";
import Chatbot from "./Chatbot";


// guest: public homepage mode (see Chatbot). greet: a short hello pops up beside the button after load, then leaves
export default function Assistant({ guest = false, greet = false }){

    const { openAi, toggleAiState }= useAuth()
    const [showGreeting, setShowGreeting] = useState(false)

    useEffect(() => {
        // once per browser session, so moving between pages doesn't repeat it
        if (!greet || sessionStorage.getItem("assistant_greeted")) return
        // marked when it actually shows, so a cancelled run (StrictMode, quick navigation) doesn't use it up
        const show = setTimeout(() => {
            sessionStorage.setItem("assistant_greeted", "1")
            setShowGreeting(true)
        }, 1500)
        const hide = setTimeout(() => setShowGreeting(false), 7000)
        return () => { clearTimeout(show); clearTimeout(hide) }
    }, [greet])

    const toggle = () => { setShowGreeting(false); toggleAiState() }

    return(
        <>
         <div className="fixed z-50 bottom-4 right-4 sm:bottom-6 sm:right-6">
          <AnimatePresence>
            {showGreeting && !openAi && (
              <motion.button
                type="button"
                onClick={toggle}
                initial={{ opacity: 0, x: 12, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 12, scale: 0.95 }}
                transition={{ type: "spring", stiffness: 300, damping: 24 }}
                className="absolute bottom-1 right-full mr-3 w-56 max-w-[calc(100vw-6rem)] rounded-2xl rounded-br-sm border border-gray-200 bg-white px-4 py-3 text-left text-sm text-gray-700 shadow-lg sm:bottom-1.5"
              >
                <span className="font-semibold text-gray-900">Hey, I’m your AI assistant.</span>
              </motion.button>
            )}
          </AnimatePresence>
          {/* phones: round icon-only button; sm and up: pill with the label */}
          <button 
            onClick={toggle}
            aria-label={openAi ? "Close AI assistant" : "Open AI assistant"}
            className="flex items-center justify-center gap-2 w-12 h-12 sm:w-auto sm:h-auto sm:px-4 sm:py-3 rounded-full sm:rounded-2xl bg-gray-900 text-sm shadow-lg transition-all duration-200 text-white hover:translate-y-1 hover:bg-gray-800">
            {openAi ? (
                <div className="flex flex-row gap-2 items-center">
                  <X className="w-5 h-5 lg:w-6 lg:h-6" />
                  <p className="hidden sm:block">Close</p>
                </div>
            ) : (
            <div className="flex flex-row gap-2 items-center">
                <Sparkles className="w-5 h-5 lg:w-6 lg:h-6 text-sky-500" />
                <p className="hidden sm:block">AI assistant</p>
            </div>
            )}
                
          </button>
         </div>

           {openAi && (
            <div className="fixed inset-x-3 bottom-20 z-50 animate-slide-up sm:inset-x-auto sm:bottom-24 sm:right-6">
             <Chatbot guest={guest} />
            </div>
      )}
        </>
    )
}