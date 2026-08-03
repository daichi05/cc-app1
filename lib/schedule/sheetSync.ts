import { minutesToTimeLabel } from "./dateUtils";
import type { TimeBlock } from "./types";

/**
 * Best-effort backup write to Google Sheets. A day's blocks are always sent
 * as a full snapshot (not an append-only log) since editing a day replaces
 * its whole block list — the Apps Script side upserts by date rather than
 * accumulating a row per edit.
 */
export function syncDayToSheet(dateKeyStr: string, blocks: TimeBlock[]) {
  fetch("/api/sheet-sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      app: "schedule",
      date: dateKeyStr,
      blocks: blocks.map((b) => ({
        title: b.title,
        start: minutesToTimeLabel(b.start),
        end: minutesToTimeLabel(b.end),
        kind: b.kind,
      })),
    }),
  }).catch((err) => {
    console.error("schedule: sheet sync failed", err);
  });
}
