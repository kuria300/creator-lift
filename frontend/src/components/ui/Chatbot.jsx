import { Sparkles, ChevronDown, Send, Loader2, RotateCcw } from "lucide-react"
import { useAuth } from "../../context/context"
import { useEffect, useState, useRef } from "react"
import { AI, fetchHistory, guestAI } from "../../services/AI";
import { Link } from "react-router-dom";
import { Turnstile } from "@marsidev/react-turnstile";
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { getErrorMessage } from "../../utilities/getError";



const MessageBubble = ({ text, sender, isError= false }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  
  const MAX_LENGTH = 100; 
  
  const needsTruncation = text?.length > MAX_LENGTH;
  const displayText = needsTruncation && !isExpanded 
    ? text.slice(0, MAX_LENGTH) + "..." 
    : text;

  return (
    <div
      className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm
      ${
        isError
          ? "bg-red-50 border border-red-200 text-red-700 rounded-tl-sm"
          : sender === "user"
            ? "bg-gray-900 text-white rounded-tr-sm"
            : "bg-white border border-gray-100 text-gray-700 rounded-tl-sm"
      }`}
    >
       {sender === "user" ? (
        <span className="whitespace-pre-wrap">{displayText}</span>
      ) : (
        <div className="prose prose-sm max-w-none
          prose-p:my-1.5 prose-headings:my-2 prose-headings:font-semibold
          prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5
          prose-strong:text-inherit prose-a:text-blue-600
          prose-code:before:content-none prose-code:after:content-none
          prose-code:bg-gray-100 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-xs
          prose-pre:bg-gray-900 prose-pre:text-gray-100 prose-pre:text-xs prose-pre:rounded-lg"
        >
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {displayText}
          </ReactMarkdown>
        </div>
      )}
      
      {/* Show toggle button if the message is long enough */}
      {needsTruncation && (
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className={`block mt-1 text-xs font-semibold opacity-80 hover:opacity-100 transition-opacity
            ${sender === 'user' ? 'text-blue-300' : 'text-blue-600'}`}
        >
          {isExpanded ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
};

const GUEST_LIMIT = 2
const GUEST_WINDOW_MS = 24 * 60 * 60 * 1000  // same 24h window the server counts over

// what's left from this browser's last guest chat, forgotten once the server's window has passed
const readGuestLeft = () => {
  try {
    const saved = JSON.parse(localStorage.getItem("guest_chat_left"))
    if (saved && Date.now() - saved.at < GUEST_WINDOW_MS) return saved.left
  } catch { /* old or unreadable value: start fresh */ }
  return GUEST_LIMIT
}
const saveGuestLeft = (left) => localStorage.setItem("guest_chat_left", JSON.stringify({ left, at: Date.now() }))

// what the chat opens with for each kind of visitor; the server adds the same role context to the AI prompt
const CHAT_COPY = {
  guest: {
    greeting: "Hi! I'm UNO, the Creator Lift assistant. Ask me how it works for creators or brands.",
    suggestions: ["What is Creator Lift?", "How does escrow work?", "How much does it cost?"],
    placeholder: "Ask about Creator Lift...",
  },
  creator: {
    greeting: "Hi! I'm UNO. I can help you find brands, set up offers, deliver work and get paid.",
    suggestions: ["Show open requests I can apply to", "How much money is held for me?", "What are my active deals?"],
    placeholder: "Ask about deals, offers or payouts...",
  },
  brand: {
    greeting: "Hi! I'm UNO. I can help you find creators, fund deals and approve their work.",
    suggestions: ["Show me creators I can work with", "What are my active deals?", "How much do I have in escrow?"],
    placeholder: "Ask about creators, deals or payments...",
  },
  admin: {
    greeting: "Hi! I'm UNO. I can walk you through escrows, disputes and payouts.",
    suggestions: ["Are there any open disputes?", "How much in fees have we earned?", "List brands on the platform"],
    placeholder: "Ask about escrows, disputes or payouts...",
  },
}
const copyFor = (guest, role) => (guest ? CHAT_COPY.guest : CHAT_COPY[role] ?? CHAT_COPY.creator)
const greetingFor = (guest, role) => ({ sender: "model", text: copyFor(guest, role).greeting })

// guest: the public homepage version. Talks to /api/chat/guest, keeps nothing in localStorage except how many
// free messages are left (the server enforces the real limit), and swaps the input for a sign-up prompt at 0
export default function Chatbot({ guest = false }){

 const { openAi,toggleAiState, role }= useAuth()
 const [guestLeft, setGuestLeft] = useState(() => (guest ? readGuestLeft() : GUEST_LIMIT))
 const guestDone = guest && guestLeft <= 0
 // guests prove they're human before each message; tokens are single-use so it resets after every send
 const [humanToken, setHumanToken] = useState("")
 const turnstileRef = useRef(null)
 const [input, setInput] = useState("")
  const [conversationId, setConversationId] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
   const [historyLoaded, setHistoryLoaded]   = useState(false)

   const [messages, setMessages] = useState(() => [greetingFor(guest, role)])
   const copy = copyFor(guest, role)

  // role can arrive after mount (login, /api/me); swap the greeting while it's still the only message
  useEffect(() => {
    setMessages((prev) => (prev.length === 1 && prev[0].sender === "model" ? [greetingFor(guest, role)] : prev))
  }, [guest, role])

  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)


  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

 

  useEffect(() => {
    if (guest) { setHistoryLoaded(true); return }
    const savedId = localStorage.getItem("chat_id")
    if (savedId) {
        setConversationId(savedId)
        loadHistory(savedId)    // calls GET /api/chat/history/?conversation_id=uuid
    }else{
        setHistoryLoaded(true)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- loadHistory is recreated each render; run once per mode
  }, [guest])

//   focus on input once history is loaded
useEffect(() => {
    if (historyLoaded) inputRef.current?.focus()
  }, [historyLoaded])


const loadHistory = async (id) => {
    try {
      const history = await fetchHistory(id)
      if (history && history.length > 0) {
        setMessages(history) 
      }
    } catch (err) {
      console.error("Failed to load chat history:", err);

      setMessages((prev) => [
        ...prev,
        {
          sender: "model",
          text: `Could not load your previous conversation. ${getErrorMessage(err)}`,
          isError: true,
        },
      ]);

      localStorage.removeItem("chat_id");
      setConversationId(null);
    } finally {
      setHistoryLoaded(true);
    }
  }


  const handleReset = () => {
    localStorage.removeItem("chat_id")
    setConversationId(null)
    setMessages([greetingFor(guest, role)])
    setInput("")
    inputRef.current?.focus()
  }


  const handleSend =async(e, suggestionText)=>{
    e?.preventDefault()

    const textToSend = suggestionText || input
    if(!textToSend.trim() || isLoading || guestDone || (guest && !humanToken)) return;
    
    setInput('')
    setMessages((prev) => [...prev, { sender: "user", text: textToSend }])
    setIsLoading(true)

    if (guest) {
      try {
        const { reply, remaining } = await guestAI(textToSend, humanToken)
        setMessages((prev) => [...prev, { sender: "model", text: reply }])
        setGuestLeft(remaining)
        saveGuestLeft(remaining)
      } catch (err) {
        if (err.response?.data?.limit_reached) {
          setGuestLeft(0)
          saveGuestLeft(0)
        } else {
          setMessages((prev) => [...prev, { sender: "model", text: getErrorMessage(err), isError: true }])
        }
      } finally {
        setIsLoading(false)
        setHumanToken("")
        turnstileRef.current?.reset()
      }
      return
    }

    try{
    
     const data= await AI(textToSend, conversationId)
     
     const { reply, conversation_id}= data.result

    if(conversation_id){
        setConversationId(conversation_id)
        localStorage.setItem("chat_id", conversation_id)
    }


     setMessages((prev) => [...prev, { sender: "model", text: reply }])

    }catch(err){
     
      const errMsg= getErrorMessage(err)

     setMessages((prev) => [
        ...prev,
         {
          sender: "model",
          text: `${errMsg}`,
          isError: true,
        },
      ])
    }finally{
        setIsLoading(false)
    }

  }

  const suggestions = copy.suggestions
 const showSuggestions = historyLoaded && messages.length === 1 && !guestDone
    return (
        <>
       <div className="w-full sm:w-[360px] h-[min(70vh,calc(100dvh-7rem))] max-h-[520px] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl flex flex-col">

      <div className="flex items-center justify-between bg-gray-900 px-4 py-3.5 text-white shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Creator-Lift AI</h3>
            <p className="text-[11px] text-gray-400">{guest ? "Ask about Creator Lift" : "Creator Assistant"}</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {!guest && <button
            onClick={handleReset}
            title="Start new conversation"
            className="rounded-lg p-1.5 transition hover:bg-white/10 text-gray-400 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>}

          {/* close */}
          <button
            onClick={toggleAiState}
            className="rounded-lg p-1.5 transition hover:bg-white/10"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto bg-gray-50/50 px-4 py-4">

        {/* history loading state */}
        {!historyLoaded && (
          <div className="flex items-center justify-center gap-2 py-6 text-gray-400 text-xs">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading conversation...
          </div>
        )}

        {/* message bubbles */}
        {historyLoaded && messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
          >
            {/* model avatar dot */}
            {msg.sender === "model" && (
              <div className="mr-2 mt-1 h-5 w-5 shrink-0 rounded-full bg-blue-500 flex items-center justify-center">
                <Sparkles className="h-2.5 w-2.5 text-white" />
              </div>
            )}

            {/* <div
              className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm
                ${msg.sender === "user"
                  ? "bg-gray-900 text-white rounded-tr-sm"
                  : "bg-white border border-gray-100 text-gray-700 rounded-tl-sm"
                }`}
            >
              {msg.text}
            </div> */}
            <MessageBubble text={msg.text} sender={msg.sender} isError={msg.isError} />
          </div>
        ))}

        {/* thinking indicator */}
        {isLoading && (
          <div className="flex justify-start">
            <div className="mr-2 mt-1 h-5 w-5 shrink-0 rounded-full bg-blue-500 flex items-center justify-center">
              <Sparkles className="h-2.5 w-2.5 text-white" />
            </div>
            <div className="rounded-2xl rounded-tl-sm border border-gray-100 bg-white px-3.5 py-3 shadow-sm">
              <div className="flex gap-1 items-center">
                <span className="h-1.5 w-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:0ms]" />
                <span className="h-1.5 w-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>
      {showSuggestions && (
        <div className="flex flex-wrap gap-2 border-t border-gray-100 px-4 py-3 shrink-0">
          {suggestions.map((s, i) => (
            <button
              key={i}
              onClick={() => handleSend(undefined, s)}
              disabled={isLoading || (guest && !humanToken)}
              className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {guestDone ? (
        <div className="border-t border-gray-100 px-4 py-4 shrink-0">
          <p className="text-sm text-gray-700">You’ve used your {GUEST_LIMIT} free messages. Create a free account to keep chatting.</p>
          <div className="mt-3 flex gap-2">
            <Link to="/choose-role" className="flex-1 rounded-xl bg-gray-900 px-3 py-2 text-center text-sm font-semibold text-white transition hover:bg-sky-500">Create account</Link>
            <Link to="/login" className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-center text-sm font-medium transition hover:border-gray-900">Log in</Link>
          </div>
        </div>
      ) : (
      <form
        onSubmit={handleSend}
        className="flex items-center gap-2 border-t border-gray-100 px-3 py-3 shrink-0"
      >
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isLoading || !historyLoaded}
          placeholder={copy.placeholder}
          className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-50 disabled:bg-gray-100 disabled:cursor-not-allowed"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading || !historyLoaded || (guest && !humanToken)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-900 text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-30"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
      )}
      {guest && !guestDone && (
        <div className="px-4 pb-2.5 -mt-1 shrink-0">
          {/* interaction-only: invisible unless Cloudflare needs the visitor to click */}
          <Turnstile
            ref={turnstileRef}
            siteKey={import.meta.env.VITE_SITE_KEY}
            options={{ appearance: "interaction-only", size: "flexible" }}
            onSuccess={setHumanToken}
            onExpire={() => setHumanToken("")}
            onError={() => setHumanToken("")}
          />
          <p className="text-[11px] text-gray-400">{guestLeft} of {GUEST_LIMIT} free messages left</p>
        </div>
      )}

    </div>
        </>
    )
}