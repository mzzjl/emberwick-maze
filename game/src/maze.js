// Seeded maze generation, solving and placement for Emberwick Lantern.
// A maze is a grid of cells; each cell knows its four walls. Generation is a
// recursive backtracker driven by a small deterministic RNG, so a seed always
// grows the same orchard and screenshots are reproducible.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export const DIRS = [
  { name: "north", dx: 0, dy: -1, wall: "n", opposite: "s" },
  { name: "east", dx: 1, dy: 0, wall: "e", opposite: "w" },
  { name: "south", dx: 0, dy: 1, wall: "s", opposite: "n" },
  { name: "west", dx: -1, dy: 0, wall: "w", opposite: "e" },
];

export function generateMaze(cols, rows, seed) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);
  const stack = [at(0, 0)];
  stack[0].seen = true;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = DIRS
      .map((dir) => ({ dir, cell: at(current.x + dir.dx, current.y + dir.dy) }))
      .filter((option) => option.cell && !option.cell.seen);
    if (!options.length) {
      stack.pop();
      continue;
    }
    const { dir, cell } = options[Math.floor(rng() * options.length)];
    current.walls[dir.wall] = false;
    cell.walls[dir.opposite] = false;
    cell.seen = true;
    stack.push(cell);
  }
  // Knock a few extra loops into the hedge so a wrong turn is a detour with a
  // price, not always a dead stop: loops give the wraiths somewhere to flank.
  const loops = Math.floor(cols * rows * 0.045);
  for (let i = 0; i < loops; i++) {
    const cell = cells[Math.floor(rng() * cells.length)];
    const dir = DIRS[Math.floor(rng() * DIRS.length)];
    const next = at(cell.x + dir.dx, cell.y + dir.dy);
    if (next) {
      cell.walls[dir.wall] = false;
      next.walls[dir.opposite] = false;
    }
  }
  for (const cell of cells) cell.seen = false;
  return { cols, rows, cells, at };
}

export function openNeighbours(maze, cell) {
  const result = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const next = maze.at(cell.x + dir.dx, cell.y + dir.dy);
    if (next) result.push({ dir, cell: next });
  }
  return result;
}

// Breadth-first distances from a cell, plus the parent map for path drawing.
export function distancesFrom(maze, start) {
  const dist = new Map([[start, 0]]);
  const parent = new Map();
  const queue = [start];
  while (queue.length) {
    const cell = queue.shift();
    for (const { cell: next } of openNeighbours(maze, cell)) {
      if (dist.has(next)) continue;
      dist.set(next, dist.get(cell) + 1);
      parent.set(next, cell);
      queue.push(next);
    }
  }
  return { dist, parent };
}

export function pathBetween(maze, start, goal) {
  const { parent } = distancesFrom(maze, start);
  if (goal !== start && !parent.has(goal)) return [];
  const path = [goal];
  let cell = goal;
  while (cell !== start) {
    cell = parent.get(cell);
    path.push(cell);
  }
  return path.reverse();
}

export function deadEnds(maze) {
  return maze.cells.filter((cell) => openNeighbours(maze, cell).length === 1);
}

// Place the gate at the farthest cell from the entrance, sun-seeds in distant
// dead ends spread apart, thorn patches in other dead ends, and wraith dens
// far from the start. Everything is chosen from real maze distances.
export function furnishMaze(maze, seed, wraithCount) {
  const rng = makeRng(seed * 7919 + 13);
  const entrance = maze.at(0, maze.rows - 1);
  const { dist } = distancesFrom(maze, entrance);
  const byDistance = [...maze.cells].sort((a, b) => dist.get(b) - dist.get(a));
  const gate = byDistance[0];
  const ends = deadEnds(maze)
    .filter((cell) => cell !== entrance && cell !== gate)
    .sort((a, b) => dist.get(b) - dist.get(a));
  const seeds = [];
  for (const cell of ends) {
    if (seeds.length >= 3) break;
    const spread = seeds.every(
      (other) => Math.abs(other.x - cell.x) + Math.abs(other.y - cell.y) >= Math.floor(maze.cols / 3),
    );
    if (spread && dist.get(cell) > maze.cols) seeds.push(cell);
  }
  for (const cell of ends) {
    if (seeds.length >= 3) break;
    if (!seeds.includes(cell)) seeds.push(cell);
  }
  const thorns = ends.filter((cell) => !seeds.includes(cell)).slice(0, 5);
  const dens = [];
  const farCells = byDistance.filter((cell) => dist.get(cell) > maze.cols * 0.8 && cell !== gate);
  while (dens.length < wraithCount && farCells.length) {
    const pick = farCells[Math.floor(rng() * Math.min(farCells.length, 40))];
    if (!dens.includes(pick)) dens.push(pick);
  }
  return { entrance, gate, seeds, thorns, dens, solution: pathBetween(maze, entrance, gate) };
}
