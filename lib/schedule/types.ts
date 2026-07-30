export type TimeBlock = {
  id: string;
  title: string;
  /** minutes since 00:00, 0-1439 */
  start: number;
  /** minutes since 00:00, 1-1440, always > start */
  end: number;
  kind: "life" | "custom";
};

export type ListItem = {
  id: string;
  text: string;
  completed?: boolean;
};

export type GoalItem = {
  id: string;
  text: string;
  done: boolean;
};

export type Goals = {
  vision: string;
  items: GoalItem[];
};

/** dateKey (YYYY-MM-DD) -> that day's blocks, once the day has been customized */
export type DayMap = Record<string, TimeBlock[]>;

export type ViewMode = "week" | "day" | "month";
