import React from "react";
import { initials } from "../format";

const AV_BG = ["#E0E7FF", "#DDF3E9", "#FDE8D4", "#F6E0EF", "#DCEBFA"];
const AV_FG = ["#2B3A8F", "#0B6B50", "#8A4B0B", "#8A1F66", "#1B4F8A"];

function colorIndex(key) {
  let h = 0;
  for (const ch of String(key || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % AV_BG.length;
}

export function Person({ user }) {
  const i = colorIndex(user.userId || user.email);
  return (
    <div className="tb-person">
      <span className="tb-avatar" aria-hidden="true" style={{ background: AV_BG[i], color: AV_FG[i] }}>
        {initials(user.name, user.email)}
      </span>
      <div>
        <div className="tb-n">
          {user.name || "—"}
          {user.isAdmin && <span className="tb-admin">Admin</span>}
        </div>
        <div className="tb-e">{user.email}</div>
      </div>
    </div>
  );
}
