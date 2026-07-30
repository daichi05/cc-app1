import { TimeBlock } from "./types";

/**
 * Default daily life schedule applied to any date the user hasn't
 * customized yet. Deliberately non-overlapping (lunch splits the work
 * block in two) so the timeline never has to deal with concurrent blocks.
 * Ids are fixed strings (not crypto.randomUUID) so this can safely be used
 * as initial render/SSR state without touching the Web Crypto API.
 */
export const DEFAULT_TEMPLATE: TimeBlock[] = [
  { id: "default-wake", title: "起床", start: 360, end: 390, kind: "life" }, // 06:00-06:30
  { id: "default-breakfast", title: "朝食", start: 420, end: 450, kind: "life" }, // 07:00-07:30
  { id: "default-work-am", title: "仕事", start: 540, end: 720, kind: "life" }, // 09:00-12:00
  { id: "default-lunch", title: "昼食", start: 720, end: 780, kind: "life" }, // 12:00-13:00
  { id: "default-work-pm", title: "仕事", start: 780, end: 1080, kind: "life" }, // 13:00-18:00
  { id: "default-dinner", title: "夕食", start: 1140, end: 1200, kind: "life" }, // 19:00-20:00
  { id: "default-shower", title: "シャワー", start: 1320, end: 1350, kind: "life" }, // 22:00-22:30
  { id: "default-sleep", title: "就寝", start: 1410, end: 1440, kind: "life" }, // 23:30-24:00
];

/**
 * Materializes an independently-editable copy of the template for one day.
 * Ids are preserved (not regenerated) so a block tapped in a not-yet-
 * materialized preview keeps the same id once the day is saved.
 */
export function cloneTemplate(template: TimeBlock[]): TimeBlock[] {
  return template.map((block) => ({ ...block })).sort((a, b) => a.start - b.start);
}
