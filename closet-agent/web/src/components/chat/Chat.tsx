"use client";

// The chat page's layout: messages, the status line, and the input bar.
// What each action does lives in useChatActions; saved history in useChatHistory.
import ChatInput from "@/components/chat/ChatInput";
import ChatMessageView from "@/components/chat/message/ChatMessageView";
import { useChatActions } from "@/components/chat/useChatActions";
import Welcome from "@/components/chat/Welcome";

// Ref callback for the marker after the last message: it's re-created (new key) whenever a message or the
// status line is added, so the newest content scrolls into view. Braces matter: a ref callback may only return a cleanup.
const scrollIntoView = (el: HTMLDivElement | null) => {
  el?.scrollIntoView({ behavior: "smooth" });
};

export default function Chat() {
  const chat = useChatActions();

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 space-y-3 px-3 py-4">
        {chat.messages.length === 0 && <Welcome />}
        {chat.messages.map((m, i) => (
          <ChatMessageView
            key={i}
            message={m}
            updateReview={(r) => chat.updateReview(i, r)}
            makeCollage={(r) => chat.makeCollage(i, r)}
            isBusy={chat.isBusy}
            updateChoice={(c) => chat.updateChoice(i, c)}
            makeOutfit={(c) => chat.makeOutfit(i, c)}
          />
        ))}
        {chat.status && <div className="px-1 text-sm text-neutral-500">{chat.status}</div>}
        <div key={`${chat.messages.length}-${chat.status}`} ref={scrollIntoView} />
      </div>
      <ChatInput
        isBusy={chat.isBusy}
        hasMessages={chat.messages.length > 0}
        sendText={chat.sendText}
        sendOutfitPhoto={chat.sendOutfitPhoto}
        handleStartNewChat={chat.startNewChat}
      />
    </div>
  );
}
