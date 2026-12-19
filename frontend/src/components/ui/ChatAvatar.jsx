import { useState } from "react"

// profile picture of the other person in a chat; falls back to coloured initials
// when they have no picture or the image fails to load
const ChatAvatar = ({ conversation, className = "" }) => {
  const [failedUrl, setFailedUrl] = useState(null)
  const url = conversation.avatarUrl

  if (url && failedUrl !== url) {
    return (
      <img
        src={url}
        alt={conversation.company}
        onError={() => setFailedUrl(url)}
        className={`rounded-full object-cover shrink-0 bg-gray-100 ${className}`}
      />
    )
  }

  return (
    <div className={`rounded-full flex items-center justify-center font-bold shrink-0 ${conversation.avatar} ${className}`}>
      {conversation.initials}
    </div>
  )
}

export default ChatAvatar
