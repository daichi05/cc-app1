import { TimeBlock } from "./types";

export function sortBlocks(blocks: TimeBlock[]): TimeBlock[] {
  return [...blocks].sort((a, b) => a.start - b.start);
}

export function overlaps(
  start: number,
  end: number,
  blocks: TimeBlock[],
  excludeId?: string
): boolean {
  return blocks.some(
    (b) => b.id !== excludeId && start < b.end && end > b.start
  );
}

/**
 * Finds a free slot of `duration` minutes as close as possible to
 * `desiredStart`, so a dropped item never overlaps an existing block.
 * Searches outward in both directions in 5-minute steps.
 */
export function findNearestFreeSlot(
  desiredStart: number,
  duration: number,
  blocks: TimeBlock[]
): number | null {
  const maxStart = 1440 - duration;
  if (maxStart < 0) return null;

  const clampedDesired = Math.max(0, Math.min(maxStart, desiredStart));

  if (!overlaps(clampedDesired, clampedDesired + duration, blocks)) {
    return clampedDesired;
  }

  const step = 5;
  for (let offset = step; offset <= 1440; offset += step) {
    const forward = clampedDesired + offset;
    if (forward <= maxStart && !overlaps(forward, forward + duration, blocks)) {
      return forward;
    }
    const backward = clampedDesired - offset;
    if (backward >= 0 && !overlaps(backward, backward + duration, blocks)) {
      return backward;
    }
  }

  return null;
}
