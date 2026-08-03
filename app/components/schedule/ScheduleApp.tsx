"use client";

import { useState } from "react";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { DEFAULT_TEMPLATE, cloneTemplate } from "@/lib/schedule/defaultTemplate";
import { overlaps, sortBlocks, findNearestFreeSlot } from "@/lib/schedule/blockUtils";
import { STORAGE_KEYS, DEFAULT_DROPPED_DURATION } from "@/lib/schedule/constants";
import { addDays, addMonths, dateKey } from "@/lib/schedule/dateUtils";
import { syncDayToSheet } from "@/lib/schedule/sheetSync";
import type { DayMap, Goals, ListItem, TimeBlock, ViewMode } from "@/lib/schedule/types";
import Header from "./Header";
import WeekView from "./WeekView";
import DayView from "./DayView";
import MonthView from "./MonthView";
import GoalsModal from "./GoalsModal";
import TemplateEditModal from "./TemplateEditModal";

const DEFAULT_GOALS: Goals = { vision: "", items: [] };

export default function ScheduleApp() {
  const [template, setTemplate] = useLocalStorage<TimeBlock[]>(
    STORAGE_KEYS.template,
    DEFAULT_TEMPLATE
  );
  const [dayMap, setDayMap] = useLocalStorage<DayMap>(STORAGE_KEYS.days, {});
  const [wants, setWants] = useLocalStorage<ListItem[]>(STORAGE_KEYS.wants, []);
  const [todos, setTodos] = useLocalStorage<ListItem[]>(STORAGE_KEYS.todos, []);
  const [goals, setGoals] = useLocalStorage<Goals>(STORAGE_KEYS.goals, DEFAULT_GOALS);

  const [view, setView] = useState<ViewMode>("week");
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [goalsModalOpen, setGoalsModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);

  const getBlocksForDate = (date: Date): TimeBlock[] => {
    const key = dateKey(date);
    return dayMap[key] ?? cloneTemplate(template);
  };

  const handlePrev = () => {
    setSelectedDate((d) => {
      if (view === "week") return addDays(d, -7);
      if (view === "day") return addDays(d, -1);
      return addMonths(d, -1);
    });
  };

  const handleNext = () => {
    setSelectedDate((d) => {
      if (view === "week") return addDays(d, 7);
      if (view === "day") return addDays(d, 1);
      return addMonths(d, 1);
    });
  };

  const handleToday = () => setSelectedDate(new Date());

  const handleSelectDay = (date: Date) => {
    setSelectedDate(date);
    setView("day");
  };

  // --- day block mutations (always act on the given date's blocks) ---

  const addBlock = (
    dateKeyStr: string,
    block: { title: string; start: number; end: number }
  ): boolean => {
    const current = dayMap[dateKeyStr] ?? cloneTemplate(template);
    if (block.end <= block.start) return false;
    if (overlaps(block.start, block.end, current)) return false;
    const updated = sortBlocks([
      ...current,
      { id: crypto.randomUUID(), title: block.title, start: block.start, end: block.end, kind: "custom" },
    ]);
    setDayMap((prev) => ({ ...prev, [dateKeyStr]: updated }));
    syncDayToSheet(dateKeyStr, updated);
    return true;
  };

  const addBlockFromDrop = (
    dateKeyStr: string,
    title: string,
    desiredStart: number
  ) => {
    const current = dayMap[dateKeyStr] ?? cloneTemplate(template);
    const slot = findNearestFreeSlot(desiredStart, DEFAULT_DROPPED_DURATION, current);
    if (slot === null) return;
    const updated = sortBlocks([
      ...current,
      {
        id: crypto.randomUUID(),
        title,
        start: slot,
        end: slot + DEFAULT_DROPPED_DURATION,
        kind: "custom",
      },
    ]);
    setDayMap((prev) => ({ ...prev, [dateKeyStr]: updated }));
    syncDayToSheet(dateKeyStr, updated);
  };

  const updateBlock = (
    dateKeyStr: string,
    blockId: string,
    patch: { title: string; start: number; end: number }
  ): boolean => {
    const current = dayMap[dateKeyStr] ?? cloneTemplate(template);
    if (!current.some((b) => b.id === blockId)) return false;
    if (patch.end <= patch.start) return false;
    if (overlaps(patch.start, patch.end, current, blockId)) return false;
    const updated = sortBlocks(
      current.map((b) => (b.id === blockId ? { ...b, ...patch } : b))
    );
    setDayMap((prev) => ({ ...prev, [dateKeyStr]: updated }));
    syncDayToSheet(dateKeyStr, updated);
    return true;
  };

  const deleteBlock = (dateKeyStr: string, blockId: string) => {
    const current = dayMap[dateKeyStr] ?? cloneTemplate(template);
    const updated = current.filter((b) => b.id !== blockId);
    setDayMap((prev) => ({ ...prev, [dateKeyStr]: updated }));
    syncDayToSheet(dateKeyStr, updated);
  };

  // --- want / todo list mutations ---

  const addWant = (text: string) => {
    if (!text.trim()) return;
    setWants((prev) => [{ id: crypto.randomUUID(), text: text.trim() }, ...prev]);
  };
  const deleteWant = (id: string) => setWants((prev) => prev.filter((w) => w.id !== id));

  const addTodo = (text: string) => {
    if (!text.trim()) return;
    setTodos((prev) => [{ id: crypto.randomUUID(), text: text.trim(), completed: false }, ...prev]);
  };
  const deleteTodo = (id: string) => setTodos((prev) => prev.filter((t) => t.id !== id));
  const toggleTodo = (id: string) =>
    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );

  // --- goals mutations ---

  const setVision = (vision: string) => setGoals((prev) => ({ ...prev, vision }));
  const addGoalItem = (text: string) => {
    if (!text.trim()) return;
    setGoals((prev) => ({
      ...prev,
      items: [{ id: crypto.randomUUID(), text: text.trim(), done: false }, ...prev.items],
    }));
  };
  const toggleGoalItem = (id: string) =>
    setGoals((prev) => ({
      ...prev,
      items: prev.items.map((g) => (g.id === id ? { ...g, done: !g.done } : g)),
    }));
  const deleteGoalItem = (id: string) =>
    setGoals((prev) => ({ ...prev, items: prev.items.filter((g) => g.id !== id) }));

  // --- template mutations ---

  const addTemplateBlock = (block: { title: string; start: number; end: number }): boolean => {
    if (block.end <= block.start) return false;
    if (overlaps(block.start, block.end, template)) return false;
    setTemplate((prev) =>
      sortBlocks([...prev, { id: crypto.randomUUID(), title: block.title, start: block.start, end: block.end, kind: "life" }])
    );
    return true;
  };
  const updateTemplateBlock = (
    id: string,
    patch: { title: string; start: number; end: number }
  ): boolean => {
    if (patch.end <= patch.start) return false;
    if (overlaps(patch.start, patch.end, template, id)) return false;
    setTemplate((prev) => sortBlocks(prev.map((b) => (b.id === id ? { ...b, ...patch } : b))));
    return true;
  };
  const deleteTemplateBlock = (id: string) =>
    setTemplate((prev) => prev.filter((b) => b.id !== id));

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-gradient-to-b from-indigo-50 via-white to-white">
      <Header
        view={view}
        selectedDate={selectedDate}
        onChangeView={setView}
        onPrev={handlePrev}
        onNext={handleNext}
        onToday={handleToday}
        onOpenTemplate={() => setTemplateModalOpen(true)}
      />

      <main className="flex-1 overflow-y-auto px-4 pb-10 pt-3">
        {view === "week" && (
          <WeekView
            selectedDate={selectedDate}
            getBlocksForDate={getBlocksForDate}
            goals={goals}
            onOpenGoals={() => setGoalsModalOpen(true)}
            onSelectDay={handleSelectDay}
          />
        )}
        {view === "day" && (
          <DayView
            date={selectedDate}
            blocks={getBlocksForDate(selectedDate)}
            wants={wants}
            todos={todos}
            onAddWant={addWant}
            onDeleteWant={deleteWant}
            onAddTodo={addTodo}
            onDeleteTodo={deleteTodo}
            onToggleTodo={toggleTodo}
            onAddBlock={(block) => addBlock(dateKey(selectedDate), block)}
            onUpdateBlock={(blockId, patch) => updateBlock(dateKey(selectedDate), blockId, patch)}
            onDeleteBlock={(blockId) => deleteBlock(dateKey(selectedDate), blockId)}
            onDropItemToBlock={(title, desiredStart) =>
              addBlockFromDrop(dateKey(selectedDate), title, desiredStart)
            }
          />
        )}
        {view === "month" && (
          <MonthView
            selectedDate={selectedDate}
            getBlocksForDate={getBlocksForDate}
            onSelectDay={handleSelectDay}
          />
        )}
      </main>

      {goalsModalOpen && (
        <GoalsModal
          goals={goals}
          onClose={() => setGoalsModalOpen(false)}
          onSetVision={setVision}
          onAddItem={addGoalItem}
          onToggleItem={toggleGoalItem}
          onDeleteItem={deleteGoalItem}
        />
      )}

      {templateModalOpen && (
        <TemplateEditModal
          template={template}
          onClose={() => setTemplateModalOpen(false)}
          onAdd={addTemplateBlock}
          onUpdate={updateTemplateBlock}
          onDelete={deleteTemplateBlock}
        />
      )}
    </div>
  );
}
