import React from "react";

export const SendingDots = () => {
  return (
    <span style={{ paddingTop: "12px" }} className="sending-dots">
      <span className="dot" />
      <span className="dot" />
      <span className="dot" />

      {/* Inline styles injected once */}
      <style>{`
        .sending-dots {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .sending-dots .dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background-color: #4f4eb8; /* Fluent/Teams blue */
          opacity: 0.3;
          animation: bounce 1.2s infinite ease-in-out;
        }
        .sending-dots .dot:nth-child(1) {
          animation-delay: 0s;
        }
        .sending-dots .dot:nth-child(2) {
          animation-delay: 0.2s;
        }
        .sending-dots .dot:nth-child(3) {
          animation-delay: 0.4s;
        }
        @keyframes bounce {
          0%, 80%, 100% {
            transform: scale(0.7);
            opacity: 0.3;
          }
          40% {
            transform: scale(1);
            opacity: 1;
          }
        }
      `}</style>
    </span>
  );
};
