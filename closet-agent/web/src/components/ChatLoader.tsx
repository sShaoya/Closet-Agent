"use client";

// The chat lives in the browser (its history is in localStorage), so render it only on the client.
import dynamic from "next/dynamic";

const Chat = dynamic(() => import("@/components/chat/Chat"), {
  ssr: false,
  loading: () => <div className="flex-1" />,
});

export default function ChatLoader() {
  return <Chat />;
}
