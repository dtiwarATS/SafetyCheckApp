import type { ReactNode } from "react";
import { BotBubble } from "../shared/chatBubbles";

interface ResponseOption {
  id: number;
  option: string;
  color?: string;
}

interface SafetyCheckInitialCardProps {
  helloText: string;
  messageBody: ReactNode;
  responseOptions: ResponseOption[];
  timestamp: string;
  isSubmitting: boolean;
  onResponse: (optionId: number, optionLabel: string) => void;
  /** critical = Safety Alert emphasis */
  level?: string;
  /** toast = card only (no avatar / Safety Check meta). */
  variant?: "chat" | "toast";
}

export function SafetyCheckInitialCard({
  helloText,
  messageBody,
  responseOptions,
  timestamp,
  isSubmitting,
  onResponse,
  level,
  variant = "chat",
}: SafetyCheckInitialCardProps) {
  const hasActions = responseOptions.length > 0;
  const isCritical = level === "critical";

  const card = (
    <div
      className={
        isCritical
          ? "alert-adaptive-card alert-adaptive-card-critical"
          : "alert-adaptive-card"
      }
    >
      {helloText ? (
        <h2 className="alert-card-hello">{helloText}</h2>
      ) : null}
      <p className="alert-card-body">{messageBody}</p>
      {hasActions ? (
        <div className="alert-card-actions">
          {responseOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              className="alert-response-button"
              style={{ backgroundColor: option.color || "#2563eb" }}
              disabled={isSubmitting}
              onClick={() => onResponse(option.id, option.option)}
            >
              {option.option}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );

  if (variant === "toast") {
    return <div className="alert-toast-card-wrap">{card}</div>;
  }

  return <BotBubble timestamp={timestamp}>{card}</BotBubble>;
}
