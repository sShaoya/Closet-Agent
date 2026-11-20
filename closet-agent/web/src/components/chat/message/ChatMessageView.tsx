"use client";

// How one ChatMessage looks on screen. A message is from you (UserMessage) or from Claude (AssistantMessage);
// each has text and at most one attachment (an image, or a review card).
import AssistantMessage from "@/components/chat/message/AssistantMessage";
import UserMessage from "@/components/chat/message/UserMessage";
import type { ChatMessage, Review } from "@/lib/types";

export default function ChatMessageView({
  message,
  updateReview,
  makeCollage,
}: {
  message: ChatMessage;
  updateReview: (r: Review) => void;
  makeCollage: (r: Review) => void;
}) {
  if (message.role === "user") return <UserMessage message={message} />;
  return <AssistantMessage message={message} updateReview={updateReview} makeCollage={makeCollage} />;
}
