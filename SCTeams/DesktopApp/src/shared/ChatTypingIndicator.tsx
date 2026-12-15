import { BotBubble } from "./chatBubbles";

interface ChatTypingIndicatorProps {
  timestamp?: string | null;
  assistanceTimestamp?: boolean;
}

export function ChatTypingIndicator({
  timestamp,
  assistanceTimestamp = false,
}: ChatTypingIndicatorProps) {
  return (
    <BotBubble timestamp={timestamp} assistanceTimestamp={assistanceTimestamp}>
      <div className="chat-typing-bubble" aria-label="Sending..." role="status">
        <span className="chat-typing-dot" aria-hidden="true" />
        <span className="chat-typing-dot" aria-hidden="true" />
        <span className="chat-typing-dot" aria-hidden="true" />
      </div>
    </BotBubble>
  );
}
