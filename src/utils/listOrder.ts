export function applyManualListOrder<T>(
  items: T[],
  savedOrder: string[] | undefined,
  getKey: (item: T) => string
): T[] {
  if (!Array.isArray(savedOrder) || savedOrder.length === 0 || items.length <= 1) {
    return items;
  }

  const orderIndex = new Map<string, number>();
  savedOrder.forEach((key) => {
    if (key && !orderIndex.has(key)) {
      orderIndex.set(key, orderIndex.size);
    }
  });

  if (orderIndex.size === 0) return items;

  const prioritized: Array<{ item: T; pos: number }> = [];
  const rest: T[] = [];

  for (const item of items) {
    const key = getKey(item);
    const pos = orderIndex.get(key);
    if (pos !== undefined) {
      prioritized.push({ item, pos });
    } else {
      rest.push(item);
    }
  }

  if (prioritized.length === 0) return items;

  prioritized.sort((a, b) => a.pos - b.pos);
  return [...prioritized.map((entry) => entry.item), ...rest];
}

export function moveKeyInList(
  keys: string[],
  fromKey: string,
  toKey: string
): string[] {
  if (!fromKey || !toKey || fromKey === toKey) return keys;
  const fromIdx = keys.indexOf(fromKey);
  const toIdx = keys.indexOf(toKey);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return keys;

  const next = [...keys];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function stepKeyInList(
  keys: string[],
  key: string,
  direction: 'up' | 'down'
): string[] {
  const idx = keys.indexOf(key);
  if (idx === -1) return keys;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= keys.length) return keys;

  const next = [...keys];
  const temp = next[idx];
  next[idx] = next[targetIdx];
  next[targetIdx] = temp;
  return next;
}
