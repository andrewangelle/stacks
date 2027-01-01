type Identified = { id: string };

/** Insert at a clamped index, or at the end. Does nothing if the id is already there. */
export function insertOnce<Item extends Identified>(
  items: Item[],
  item: Item,
  index = items.length,
) {
  if (items.some((existing) => existing.id === item.id)) {
    return items;
  }

  return items.toSpliced(Math.max(index, 0), 0, item);
}

/** Sort by position in `orderedIds`, leaving any other items at the end. */
export function orderByIds<Item extends Identified>(
  items: Item[],
  orderedIds: string[],
) {
  const ranks = new Map(orderedIds.map((id, index) => [id, index]));
  const rankOf = (item: Item) => ranks.get(item.id) ?? orderedIds.length;

  return items.toSorted((a, b) => rankOf(a) - rankOf(b));
}

/** The ids of `items` once the one at `fromIndex` has moved to `toIndex`. */
export function idsAfterMove(
  items: Identified[],
  fromIndex: number,
  toIndex: number,
) {
  const ids = items.map((item) => item.id);
  ids.splice(toIndex, 0, ...ids.splice(fromIndex, 1));
  return ids;
}
