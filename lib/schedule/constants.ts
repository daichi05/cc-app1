export const HOUR_HEIGHT = 56; // px per hour in the day timeline
export const PX_PER_MIN = HOUR_HEIGHT / 60;
export const DEFAULT_DROPPED_DURATION = 30; // minutes

export const STORAGE_KEYS = {
  template: "schedule-app:template",
  days: "schedule-app:days",
  wants: "schedule-app:wants",
  todos: "schedule-app:todos",
  goals: "schedule-app:goals",
} as const;
