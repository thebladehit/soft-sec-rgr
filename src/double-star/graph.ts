export const BASE_LISTEN_PORT = 47000;
export const MAX_PAYLOAD_BYTES = 1024;
export const NODE_COUNT = 8;

export const ADJACENCY: ReadonlyArray<readonly number[]> = [
  [1, 2, 3, 4],
  [0, 5, 6, 7],
  [0],
  [0],
  [0],
  [1],
  [1],
  [1],
];

export const assertValidNodeId = (id: number): void => {
  if (!Number.isInteger(id) || id < 0 || id >= NODE_COUNT) {
    throw new Error(`Невірний id ноди: ${id} (0..${NODE_COUNT - 1})`);
  }
};

export const shouldInitiateConnection = (fromId: number, neighborId: number): boolean =>
  fromId > neighborId;

export type RouteFn = (from: number, to: number) => number | null;

export const nextHop: RouteFn = (from, to) => {
  if (from === to) return null;
  const visited = new Set<number>([from]);
  const queue: number[][] = [];
  for (const n of ADJACENCY[from] ?? []) {
    if (!visited.has(n)) {
      visited.add(n);
      queue.push([n]);
    }
  }
  while (queue.length) {
    const path = queue.shift()!;
    const last = path[path.length - 1]!;
    if (last === to) return path[0]!;
    for (const n of ADJACENCY[last] ?? []) {
      if (!visited.has(n)) {
        visited.add(n);
        queue.push([...path, n]);
      }
    }
  }
  throw new Error(`Немає шляху ${from} → ${to}`);
};

export const neighborsOf = (nodeId: number): readonly number[] => ADJACENCY[nodeId] ?? [];
