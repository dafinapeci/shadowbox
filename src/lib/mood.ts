// Daily wellbeing check-in. Private: stored encrypted, never put in reports or sent anywhere.
export interface MoodEntry {
  date: string; // YYYY-MM-DD, local
  mood: 1 | 2 | 3 | 4 | 5;
  note?: string;
}

export function localDay(d = new Date()): string {
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 10);
}

export function upsertMood(list: MoodEntry[], entry: MoodEntry): MoodEntry[] {
  return [...list.filter((m) => m.date !== entry.date), entry].sort((a, b) => a.date.localeCompare(b.date)).slice(-365);
}

/** Three or more of the last five check-ins were "bad" or "awful". */
export function needsSupport(list: MoodEntry[]): boolean {
  return list.slice(-5).filter((m) => m.mood <= 2).length >= 3;
}

/** The last `days` days, oldest first, with the mood or null for days without a check-in. */
export function lastDays(list: MoodEntry[], days: number, today = new Date()): Array<{ date: string; mood: number | null }> {
  const byDate = new Map(list.map((m) => [m.date, m.mood]));
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (days - 1 - i));
    const date = localDay(d);
    return { date, mood: byDate.get(date) ?? null };
  });
}
