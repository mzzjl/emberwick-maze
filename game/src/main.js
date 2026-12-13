// Emberwick Lantern: a maze of hedges, sun-seeds and mist wraiths.
// Walk with arrows/WASD or click a path; gather every sun-seed to open the
// gate; a wraith's touch or a thorn patch costs a heart and sends you back
// to the entrance, so a wrong turn is never free. Three hedges, each larger,
// darker and better haunted than the last.

import { DIRS, generateMaze, furnishMaze, openNeighbours, pathBetween } from "./maze.js";
import { drawScene, boardOrigin, VIEW } from "./render.js";
import { LanternAudio } from "./audio.js";

const LEVELS = [
  { cols: 21, rows: 15, wraiths: 2, light: 4, name: "The First Hedge" },
  { cols: 25, rows: 17, wraiths: 3, light: 3, name: "The Drowned Rows" },
  { cols: 29, rows: 19, wraiths: 4, light: 3, name: "The Heart of the Orchard" },
];

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusLine = document.getElementById("status");
const audio = new LanternAudio();
const params = new URLSearchParams(location.search);
const baseSeed = Number(params.get("seed") || 20261213);

const game = {
  screen: "title",
  level: 1,
  maze: null,
  furnish: null,
  player: null,
  wraiths: [],
  explored: new Set(),
  trail: new Set(),
  chalkMarks: new Set(),
  seedsTaken: new Set(),
  seedsHeld: 0,
  hearts: 3,
  flares: 3,
  steps: 0,
  score: 0,
  elapsed: 0,
  lightRadius: 4,
  message: "",
  flareUntil: 0,
  invulnerableUntil: 0,
  walkQueue: [],
  heldKeys: new Set(),
  lastTick: performance.now(),
  wraithClock: 0,
};

function say(text) {
  game.message = text;
  statusLine.textContent = text;
}

function startLevel(level, keepTotals) {
  const config = LEVELS[level - 1];
  game.level = level;
  game.maze = generateMaze(config.cols, config.rows, baseSeed + level * 101);
  game.furnish = furnishMaze(game.maze, baseSeed + level * 101, config.wraiths);
  game.lightRadius = config.light;
  const entrance = game.furnish.entrance;
  game.player = { cell: entrance, drawX: entrance.x, drawY: entrance.y, moving: null };
  game.wraiths = game.furnish.dens.map((cell, i) => ({
    cell, drawX: cell.x, drawY: cell.y, phase: i * 1.7, moving: null, previous: null,
  }));
  game.explored = new Set();
  game.trail = new Set([entrance]);
  game.chalkMarks = new Set();
  game.seedsTaken = new Set();
  game.seedsHeld = 0;
  game.flares = 3;
  game.walkQueue = [];
  game.flareUntil = 0;
  game.invulnerableUntil = 0;
  if (!keepTotals) {
    game.hearts = 3;
    game.steps = 0;
    game.score = 0;
    game.elapsed = 0;
  }
  revealAround(entrance);
  say(`${config.name}. Find ${game.furnish.seeds.length} sun-seeds, then reach the gate.`);
}

function revealAround(cell) {
  const radius = game.flareUntil > performance.now() ? game.lightRadius + 3 : game.lightRadius;
  for (const other of game.maze.cells) {
    if (Math.abs(other.x - cell.x) + Math.abs(other.y - cell.y) <= radius) game.explored.add(other);
  }
}

function beginRun() {
  audio.wake();
  startLevel(1, false);
  game.screen = "playing";
}

function tryStep(dir) {
  const player = game.player;
  if (player.moving || game.screen !== "playing") return false;
  if (player.cell.walls[dir.wall]) {
    audio.bump();
    say("Hedge. Thick, wet, and entirely unmoved by optimism.");
    return false;
  }
  const next = game.maze.at(player.cell.x + dir.dx, player.cell.y + dir.dy);
  if (!next) return false;
  player.moving = { from: player.cell, to: next, started: performance.now(), ms: 130 };
  return true;
}

function arrive(cell) {
  const player = game.player;
  player.cell = cell;
  game.steps += 1;
  game.trail.add(cell);
  revealAround(cell);
  audio.step();
  if (game.furnish.seeds.includes(cell) && !game.seedsTaken.has(cell)) {
    game.seedsTaken.add(cell);
    game.seedsHeld += 1;
    game.score += 150;
    audio.seed(game.seedsHeld);
    if (game.seedsHeld >= game.furnish.seeds.length) {
      audio.gateOpen();
      say("The last sun-seed clicks home. Somewhere, the gate swings open — it glows on your map.");
    } else {
      say(`Sun-seed ${game.seedsHeld} of ${game.furnish.seeds.length}. It hums against your ribs like a small sun.`);
    }
  }
  if (game.furnish.thorns.includes(cell)) {
    hurt("Thorn patch! The orchard bites back.");
    return;
  }
  if (cell === game.furnish.gate) {
    if (game.seedsHeld >= game.furnish.seeds.length) {
      clearLevel();
    } else {
      say(`The gate is shut. It wants ${game.furnish.seeds.length - game.seedsHeld} more sun-seed(s) — dead ends hide them.`);
    }
  }
  checkWraithTouch();
}

function hurt(reason) {
  const now = performance.now();
  if (game.invulnerableUntil > now || game.screen !== "playing") return;
  game.hearts -= 1;
  game.score = Math.max(0, game.score - 100);
  game.elapsed += 10;
  audio.hurt();
  if (game.hearts <= 0) {
    game.screen = "gameover";
    audio.gameOver();
    say("The mist takes the lantern. The orchard keeps another keeper.");
    return;
  }
  const entrance = game.furnish.entrance;
  game.player.cell = entrance;
  game.player.drawX = entrance.x;
  game.player.drawY = entrance.y;
  game.player.moving = null;
  game.walkQueue = [];
  game.invulnerableUntil = now + 2000;
  revealAround(entrance);
  say(`${reason} Back at the entrance, one heart poorer, ten seconds older.`);
}

function clearLevel() {
  const timeBonus = Math.max(0, 600 - Math.floor(game.elapsed)) ;
  game.score += 500 + timeBonus + game.hearts * 100;
  audio.levelClear();
  game.screen = game.level >= LEVELS.length ? "won" : "levelclear";
  say(game.screen === "won" ? "Out. Dawn, wet grass, and a lantern still lit." : "Through the gate. The mist applauds, reluctantly.");
}

function checkWraithTouch() {
  if (game.screen !== "playing") return;
  if (game.wraiths.some((wraith) => wraith.cell === game.player.cell)) {
    hurt("A mist wraith brushes past — cold enough to stop a heart.");
  }
}

function moveWraiths(now) {
  if (game.screen !== "playing") return;
  if (now - game.wraithClock < 620) return;
  game.wraithClock = now;
  const flaring = game.flareUntil > now;
  for (const wraith of game.wraiths) {
    const options = openNeighbours(game.maze, wraith.cell);
    if (!options.length) continue;
    const playerCell = game.player.cell;
    const distance = (cell) => Math.abs(cell.x - playerCell.x) + Math.abs(cell.y - playerCell.y);
    let choice;
    if (flaring) {
      choice = options.reduce((best, o) => (distance(o.cell) > distance(best.cell) ? o : best), options[0]);
    } else if (distance(wraith.cell) <= 6 && Math.random() < 0.75) {
      // Hunt: follow the true path through the hedge, not the crow's line.
      const path = pathBetween(game.maze, wraith.cell, playerCell);
      choice = options.find((o) => o.cell === path[1]) || options[0];
    } else {
      const fresh = options.filter((o) => o.cell !== wraith.previous);
      choice = (fresh.length ? fresh : options)[Math.floor(Math.random() * (fresh.length ? fresh.length : options.length))];
    }
    wraith.previous = wraith.cell;
    wraith.moving = { from: wraith.cell, to: choice.cell, started: now, ms: 420 };
    wraith.cell = choice.cell;
  }
  checkWraithTouch();
}

function useFlare() {
  const now = performance.now();
  if (game.screen !== "playing" || game.flares <= 0) {
    if (game.flares <= 0) say("No flares left. The dark keeps its secrets now.");
    return;
  }
  game.flares -= 1;
  game.flareUntil = now + 4000;
  game.score += 10;
  revealAround(game.player.cell);
  audio.flare();
  say("Lantern flare! The hedge flinches back and the wraiths scatter.");
}

function update(now) {
  const dt = Math.min(0.1, (now - game.lastTick) / 1000);
  game.lastTick = now;
  if (game.screen === "playing") {
    game.elapsed += dt;
    if (!game.player.moving) {
      const dir = DIRS.find((d) => game.heldKeys.has(d.name));
      if (dir) tryStep(dir);
      else if (game.walkQueue.length) {
        const nextCell = game.walkQueue.shift();
        const stepDir = DIRS.find(
          (d) => game.player.cell.x + d.dx === nextCell.x && game.player.cell.y + d.dy === nextCell.y,
        );
        if (!stepDir || !tryStep(stepDir)) game.walkQueue = [];
      }
    }
    moveWraiths(now);
  }
  for (const actor of [game.player, ...game.wraiths]) {
    if (!actor || !actor.moving) continue;
    const t = Math.min(1, (now - actor.moving.started) / actor.moving.ms);
    const ease = t * t * (3 - 2 * t);
    actor.drawX = actor.moving.from.x + (actor.moving.to.x - actor.moving.from.x) * ease;
    actor.drawY = actor.moving.from.y + (actor.moving.to.y - actor.moving.from.y) * ease;
    if (t >= 1) {
      const arrived = actor.moving.to;
      actor.moving = null;
      actor.drawX = arrived.x;
      actor.drawY = arrived.y;
      if (actor === game.player) arrive(arrived);
    }
  }
  drawScene(ctx, game, now);
  requestAnimationFrame(update);
}

const KEY_DIRS = {
  ArrowUp: "north", KeyW: "north",
  ArrowRight: "east", KeyD: "east",
  ArrowDown: "south", KeyS: "south",
  ArrowLeft: "west", KeyA: "west",
};

window.addEventListener("keydown", (event) => {
  audio.wake();
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    game.heldKeys.add(KEY_DIRS[event.code]);
    game.walkQueue = [];
    const dir = DIRS.find((d) => d.name === KEY_DIRS[event.code]);
    if (game.screen === "playing") tryStep(dir);
  } else if (event.code === "Enter") {
    if (game.screen === "title" || game.screen === "won" || game.screen === "gameover") beginRun();
    else if (game.screen === "levelclear") {
      startLevel(game.level + 1, true);
      game.screen = "playing";
    }
  } else if (event.code === "Space") {
    event.preventDefault();
    useFlare();
  } else if (event.code === "KeyC" && game.screen === "playing") {
    const cell = game.player.cell;
    if (game.chalkMarks.has(cell)) game.chalkMarks.delete(cell);
    else game.chalkMarks.add(cell);
    audio.chalk();
    say("Chalk mark left. Future you sends thanks.");
  } else if (event.code === "KeyP") {
    if (game.screen === "playing") game.screen = "paused";
    else if (game.screen === "paused") game.screen = "playing";
  } else if (event.code === "KeyR" && game.screen === "playing") {
    const level = game.level;
    startLevel(level, true);
    game.hearts = Math.max(1, game.hearts);
    say("Back to the entrance of this hedge. The seeds have hidden again.");
  } else if (event.code === "KeyM") {
    audio.muted = !audio.muted;
    say(audio.muted ? "Muted. The orchard holds its breath." : "Sound on.");
  }
});

window.addEventListener("keyup", (event) => {
  if (KEY_DIRS[event.code]) game.heldKeys.delete(KEY_DIRS[event.code]);
});

canvas.addEventListener("pointerdown", (event) => {
  audio.wake();
  if (game.screen === "title" || game.screen === "won" || game.screen === "gameover") {
    beginRun();
    return;
  }
  if (game.screen === "levelclear") {
    startLevel(game.level + 1, true);
    game.screen = "playing";
    return;
  }
  if (game.screen !== "playing") return;
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (VIEW.width / rect.width);
  const py = (event.clientY - rect.top) * (VIEW.height / rect.height);
  const origin = boardOrigin(game);
  const cell = game.maze.at(
    Math.floor((px - origin.x) / origin.size),
    Math.floor((py - origin.y) / origin.size),
  );
  if (!cell || cell === game.player.cell) return;
  const path = pathBetween(game.maze, game.player.cell, cell);
  if (path.length > 1) {
    game.walkQueue = path.slice(1);
    say("You set off along the path you picked. Any arrow key takes back control.");
  }
});

// Screenshot staging: ?shot=start|play|deep|win walks the real solution path
// part-way so the map, trail, seeds and wraiths show as they do mid-run.
function stageShot(kind) {
  if (kind === "start") {
    startLevel(1, false);
    game.screen = "title";
    walkSolution(0.35);
    return;
  }
  if (kind === "play") {
    startLevel(1, false);
    game.screen = "playing";
    walkSolution(0.55);
    game.elapsed = 96;
    game.score = 320;
    return;
  }
  if (kind === "deep") {
    startLevel(2, false);
    game.screen = "playing";
    game.hearts = 2;
    walkSolution(0.7);
    game.elapsed = 214;
    game.score = 1180;
    game.flares = 2;
    return;
  }
  if (kind === "win") {
    startLevel(3, false);
    walkSolution(1);
    game.elapsed = 487;
    game.score = 2940;
    game.screen = "won";
  }
}

function walkSolution(fraction) {
  const solution = game.furnish.solution;
  const stop = Math.max(1, Math.floor(solution.length * fraction));
  for (let i = 1; i < stop; i++) {
    const cell = solution[i];
    game.trail.add(cell);
    game.steps += 1;
    revealAt(cell);
    if (game.furnish.seeds.includes(cell) && !game.seedsTaken.has(cell)) {
      game.seedsTaken.add(cell);
      game.seedsHeld += 1;
    }
  }
  // Also collect the nearest seed off the path, as a real keeper would detour.
  const nearest = game.furnish.seeds.find((cell) => !game.seedsTaken.has(cell));
  if (nearest && fraction > 0.4) {
    const detour = pathBetween(game.maze, solution[stop - 1], nearest);
    for (const cell of detour) {
      game.trail.add(cell);
      revealAt(cell);
    }
    game.seedsTaken.add(nearest);
    game.seedsHeld += 1;
    game.steps += detour.length;
    placePlayer(nearest);
  } else {
    placePlayer(solution[stop - 1]);
  }
  // Bring one wraith into view near the player for the shot.
  if (game.wraiths.length) {
    const near = solution[Math.min(solution.length - 1, stop + 4)];
    game.wraiths[0].cell = near;
    game.wraiths[0].drawX = near.x;
    game.wraiths[0].drawY = near.y;
  }
  revealAround(game.player.cell);
}

function revealAt(cell) {
  for (const other of game.maze.cells) {
    if (Math.abs(other.x - cell.x) + Math.abs(other.y - cell.y) <= game.lightRadius) game.explored.add(other);
  }
}

function placePlayer(cell) {
  game.player.cell = cell;
  game.player.drawX = cell.x;
  game.player.drawY = cell.y;
}

const shot = params.get("shot");
if (shot) stageShot(shot);
else startLevel(1, false);
requestAnimationFrame(update);
