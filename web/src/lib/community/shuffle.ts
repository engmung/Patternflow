// The wall's random order.
//
// A shuffle here is read in batches: the server renders the first 18 cards and
// the API answers for the rest as you scroll, so every request has to see the
// order the one before it saw. The seed goes in the URL (?sort=random&seed=…),
// which also means a shuffled wall can be linked, reloaded and come back to.
//
// A pattern's place comes from its own id and the seed, and from nothing else.
// One published while you scroll takes a place of its own and moves nobody;
// dealing the list out like cards would have moved them all.

/** How many different orders a press of Random can land on. */
const SEEDS = 1_000_000;

export function newSeed(): number {
  return Math.floor(Math.random() * SEEDS);
}

/** The seed a URL carries, or null when it has none to read. */
export function parseSeed(raw: string | string[] | null | undefined): number | null {
  const text = Array.isArray(raw) ? raw[0] : raw;
  return text && /^\d{1,9}$/.test(text) ? Number(text) : null;
}

// FNV-1a over the id, started from the seed, then murmur3's last mix. Without
// the mix, ids that differ in their last character stay neighbours.
function place(seed: number, id: string): number {
  let hash = seed ^ 0x811c9dc5;
  for (let index = 0; index < id.length; index++) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

export function shuffleIds(ids: string[], seed: number): string[] {
  return ids
    .map((id) => ({ id, at: place(seed, id) }))
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
    .map(({ id }) => id);
}
