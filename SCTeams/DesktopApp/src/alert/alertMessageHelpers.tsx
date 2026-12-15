import type { MouseEvent, ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { DesktopResponseCreator } from "../registration/incidentResponseApi";

export function stripLegacyPlaceholders(text: string, incTitle: string): string {
  return text
    .replace(/<at>(.*?)<\/at>/gi, "$1")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\{IncidentTitle\}/g, incTitle || "")
    .replace(/<IncidentCreator>/gi, "")
    .replace(/<IncidentTitle>/gi, incTitle || "")
    .trim();
}

function teamsChatUrl(creator: DesktopResponseCreator): string | null {
  const usersParam = creator.email?.trim() || creator.id?.trim();
  if (!usersParam) {
    return null;
  }
  return `https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(usersParam)}`;
}

async function openTeamsChat(url: string): Promise<void> {
  try {
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export function CreatorNameLink({ creator }: { creator: DesktopResponseCreator }) {
  const url = teamsChatUrl(creator);

  if (!url) {
    return <strong>{creator.name}</strong>;
  }

  function handleClick(event: MouseEvent<HTMLAnchorElement>): void {
    event.preventDefault();
    void openTeamsChat(url!);
  }

  return (
    <strong>
      <a
        className="alert-creator-link"
        href={url}
        onClick={handleClick}
        rel="noreferrer"
      >
        {creator.name}
      </a>
    </strong>
  );
}

export function renderMessageWithCreator(
  message: string,
  creator: DesktopResponseCreator | null,
): ReactNode {
  const name = creator?.name?.trim();
  if (!name) {
    return message;
  }

  const index = message.indexOf(name);
  if (index < 0) {
    return message;
  }

  const before = message.slice(0, index);
  const after = message.slice(index + name.length);

  return (
    <>
      {before}
      <CreatorNameLink creator={creator!} />
      {after}
    </>
  );
}

export function renderInitialMessageBody(
  messageBody: string,
  creator: DesktopResponseCreator | null,
  incTitle: string,
): ReactNode {
  const title = incTitle?.trim();
  if (!title || !messageBody.includes(title)) {
    return renderMessageWithCreator(messageBody, creator);
  }

  const parts = messageBody.split(title);
  return (
    <>
      {parts.map((part, index) => (
        <span key={`${index}-${part.slice(0, 12)}`}>
          {renderMessageWithCreator(part, creator)}
          {index < parts.length - 1 ? <strong>{title}</strong> : null}
        </span>
      ))}
    </>
  );
}

export function createMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
