import type { UsagePeriod } from "@/lib/usage-trace";

export interface DoneBotSpendQuery {
  days: number;
  start: string;
  end: string;
  cutoffDays?: number;
}

const DAY_MS = 24 * 60 * 60_000;

export function doneBotSpendWindow(period: UsagePeriod, now = new Date()): DoneBotSpendQuery {
  const year = now.getFullYear();
  const month = now.getMonth();
  const dayOfMonth = now.getDate();
  const endOfToday = new Date(year, month, dayOfMonth, 23, 59, 59, 999);

  switch (period) {
    case "today": {
      const start = new Date(year, month, dayOfMonth, 0, 0, 0, 0);
      return { days: 1, start: start.toISOString(), end: endOfToday.toISOString() };
    }
    case "week": {
      const start = new Date(year, month, dayOfMonth - 6, 0, 0, 0, 0);
      return { days: 7, start: start.toISOString(), end: endOfToday.toISOString() };
    }
    case "month": {
      const start = new Date(year, month, 1, 0, 0, 0, 0);
      return { days: Math.max(1, dayOfMonth), start: start.toISOString(), end: endOfToday.toISOString() };
    }
    case "lastMonth": {
      const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
      const end = new Date(year, month, 0, 23, 59, 59, 999);
      const days = Math.min(365, Math.max(1, Math.ceil((now.getTime() - start.getTime()) / DAY_MS)));
      return {
        days,
        start: start.toISOString(),
        end: end.toISOString(),
        cutoffDays: Math.max(1, dayOfMonth),
      };
    }
    case "days30": {
      const start = new Date(year, month, dayOfMonth - 29, 0, 0, 0, 0);
      return { days: 30, start: start.toISOString(), end: endOfToday.toISOString() };
    }
  }
}
