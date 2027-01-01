"use client";

// How one ChatMessage looks on screen. A message is from you (UserMessage) or from Claude (AssistantMessage);
// each has text and at most one attachment (an image, or a review card, or clothes to choose from).
import AssistantMessage, { type CardActions } from "@/components/chat/message/AssistantMessage";
import UserMessage from "@/components/chat/message/UserMessage";
import type { ChatMessage } from "@/lib/types";

export default function ChatMessageView({ message, ...actions }: { message: ChatMessage } & CardActions) {
  if (message.role === "user") return <UserMessage message={message} />;
  return <AssistantMessage message={message} {...actions} />;
}
