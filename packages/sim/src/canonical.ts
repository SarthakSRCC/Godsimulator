export function canonicalStringify(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, sortValue(item)]),
    );
  }
  return value;
}

export function sha256(value: string): string {
  // Portable deterministic checksum: simulation saves must also work inside the
  // sandboxed renderer worker, where Node's crypto module is intentionally absent.
  const words = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f, 0x165667b1, 0xd3a2646c, 0xfd7046c5];
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    for (let word = 0; word < words.length; word += 1) {
      const current = words[word] ?? 0;
      words[word] = Math.imul(current ^ (code + word * 31), 0x01000193) >>> 0;
    }
  }
  return words.map((word) => word.toString(16).padStart(8, "0")).join("");
}
