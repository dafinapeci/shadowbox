// Accounts she has marked as the same person ("alex.r_92" and "alex.r_92_backup" are both Alex).
export type Aliases = Record<string, string>; // account (normalised) -> person's label

export const accountKey = (sender: string) => sender.trim().toLowerCase();

export function personOf(sender: string | undefined, aliases: Aliases): string | undefined {
  if (!sender?.trim()) return undefined;
  return aliases[accountKey(sender)] ?? sender.trim();
}

/** People and the accounts each one uses, most active first. */
export function people(senders: Array<string | undefined>, aliases: Aliases): Array<{ person: string; accounts: string[]; count: number }> {
  const map = new Map<string, { accounts: Set<string>; count: number }>();
  for (const s of senders) {
    const p = personOf(s, aliases);
    if (!p) continue;
    const e = map.get(p) ?? { accounts: new Set<string>(), count: 0 };
    e.accounts.add(s!.trim());
    e.count++;
    map.set(p, e);
  }
  return [...map.entries()].map(([person, e]) => ({ person, accounts: [...e.accounts], count: e.count })).sort((a, b) => b.count - a.count);
}

export function link(aliases: Aliases, accounts: string[], label: string): Aliases {
  const next = { ...aliases };
  for (const a of accounts) next[accountKey(a)] = label.trim();
  return next;
}

export function unlink(aliases: Aliases, label: string): Aliases {
  return Object.fromEntries(Object.entries(aliases).filter(([, p]) => p !== label));
}
