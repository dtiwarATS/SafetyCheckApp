import { useEffect, useState } from "react";

function calculateDaysUntil(expiryDate: string | null): number {
  if (!expiryDate) {
    return 0;
  }

  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) {
    return 0;
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const expiryDay = new Date(
    expiry.getFullYear(),
    expiry.getMonth(),
    expiry.getDate(),
  );

  return Math.round(
    (expiryDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );
}

function msUntilNextMidnight(): number {
  const now = new Date();
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  );
  return nextMidnight.getTime() - now.getTime();
}

export function useDaysUntil(expiryDate: string | null): number {
  const [daysRemaining, setDaysRemaining] = useState(() =>
    calculateDaysUntil(expiryDate),
  );

  useEffect(() => {
    setDaysRemaining(calculateDaysUntil(expiryDate));

    const timeoutId = window.setTimeout(() => {
      setDaysRemaining(calculateDaysUntil(expiryDate));
    }, msUntilNextMidnight());

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [expiryDate]);

  return daysRemaining;
}

export function formatBannerExpiryDate(expiryDate: string | null): string {
  if (!expiryDate) {
    return "";
  }

  const date = new Date(expiryDate);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
