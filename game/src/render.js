// Canvas rendering for Emberwick Lantern: the hedge maze, the lantern light,
// the map that fills in as you walk, and every overlay screen.

export const VIEW = { width: 1280, height: 720 };
export const BOARD = { x: 28, y: 96, width: 896, height: 596 };
export const PANEL = { x: 948, y: 96, width: 304, height: 596 };

const INK = "#f4ead2";
const DIM = "#9fb4ad";
const GOLD = "#ffc94d";
const EMBER = "#ff8a3d";

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function cellSize(game) {
  return Math.min(BOARD.width / game.maze.cols, BOARD.height / game.maze.rows);
}

export function boardOrigin(game) {
  const size = cellSize(game);
  return {
    x: BOARD.x + (BOARD.width - size * game.maze.cols) / 2,
    y: BOARD.y + (BOARD.height - size * game.maze.rows) / 2,
    size,
  };
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function drawBackdrop(ctx, now) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, "#0d1b2e");
  sky.addColorStop(0.55, "#10241f");
  sky.addColorStop(1, "#0a1712");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Fireflies drifting over the orchard, deterministic from the clock.
  for (let i = 0; i < 42; i++) {
    const fx = ((i * 173 + now * 0.012 * (1 + (i % 5))) % VIEW.width);
    const fy = 40 + ((i * 97) % 640) + Math.sin(now / 900 + i) * 8;
    ctx.fillStyle = `rgba(255, 201, 77, ${0.25 + 0.35 * Math.abs(Math.sin(now / 700 + i * 2))})`;
    ctx.beginPath();
    ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(244, 234, 210, 0.9)";
  ctx.beginPath();
  ctx.arc(1218, 44, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0d1b2e";
  ctx.beginPath();
  ctx.arc(1206, 36, 17, 0, Math.PI * 2);
  ctx.fill();
}

function drawHeader(ctx, game) {
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = "700 34px Georgia, 'Times New Roman', serif";
  ctx.fillText("EMBERWICK LANTERN", 28, 48);
  ctx.fillStyle = DIM;
  ctx.font = "15px Georgia, serif";
  ctx.fillText("A maze in the sunken orchard — gather the sun-seeds, mind the mist wraiths, find the gate.", 30, 74);
  const stats = [
    ["LEVEL", `${game.level} / 3`],
    ["TIME", formatTime(game.elapsed)],
    ["STEPS", String(game.steps)],
    ["SCORE", String(game.score)],
  ];
  stats.forEach(([label, value], i) => {
    const x = 760 + i * 126;
    ctx.fillStyle = "rgba(16, 36, 31, 0.85)";
    rounded(ctx, x, 18, 112, 58, 10);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 201, 77, 0.35)";
    ctx.stroke();
    ctx.fillStyle = DIM;
    ctx.font = "700 11px Verdana, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, x + 56, 40);
    ctx.fillStyle = INK;
    ctx.font = "700 24px Georgia, serif";
    ctx.fillText(value, x + 56, 66);
  });
  ctx.textAlign = "left";
}

function drawFloorAndWalls(ctx, game, origin, now) {
  const { maze } = game;
  const size = origin.size;
  for (const cell of maze.cells) {
    const x = origin.x + cell.x * size;
    const y = origin.y + cell.y * size;
    const explored = game.explored.has(cell);
    const near = Math.abs(cell.x - game.player.cell.x) + Math.abs(cell.y - game.player.cell.y) <= game.lightRadius;
    if (explored) {
      const warm = (cell.x + cell.y) % 2 === 0;
      ctx.fillStyle = near ? (warm ? "#e6cf9a" : "#dec48c") : (warm ? "#b7a678" : "#ab9a6d");
    } else {
      ctx.fillStyle = (cell.x + cell.y) % 2 === 0 ? "#182635" : "#15222f";
    }
    ctx.fillRect(x, y, size, size);
    if (explored && (cell.x * 7 + cell.y * 13) % 9 === 0) {
      ctx.fillStyle = "rgba(90, 120, 70, 0.5)";
      ctx.beginPath();
      ctx.arc(x + size * 0.3, y + size * 0.7, size * 0.09, 0, Math.PI * 2);
      ctx.arc(x + size * 0.68, y + size * 0.32, size * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Chalk trail: where the lantern keeper has already walked.
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  for (const cell of game.trail) {
    ctx.beginPath();
    ctx.arc(origin.x + (cell.x + 0.5) * size, origin.y + (cell.y + 0.5) * size, Math.max(2, size * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const mark of game.chalkMarks) {
    const x = origin.x + (mark.x + 0.5) * size;
    const y = origin.y + (mark.y + 0.5) * size;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.18, y - size * 0.18);
    ctx.lineTo(x + size * 0.18, y + size * 0.18);
    ctx.moveTo(x + size * 0.18, y - size * 0.18);
    ctx.lineTo(x - size * 0.18, y + size * 0.18);
    ctx.stroke();
  }
  // Hedge walls: a dark trunk line with a lighter leafy crest.
  ctx.lineCap = "round";
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass === 0 ? "#123c2e" : "#2e7d5b";
    ctx.lineWidth = pass === 0 ? Math.max(5, size * 0.2) : Math.max(2.5, size * 0.1);
    ctx.beginPath();
    for (const cell of maze.cells) {
      const x = origin.x + cell.x * size;
      const y = origin.y + cell.y * size;
      if (cell.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + size, y); }
      if (cell.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + size); }
      if (cell.y === maze.rows - 1 && cell.walls.s) { ctx.moveTo(x, y + size); ctx.lineTo(x + size, y + size); }
      if (cell.x === maze.cols - 1 && cell.walls.e) { ctx.moveTo(x + size, y); ctx.lineTo(x + size, y + size); }
    }
    ctx.stroke();
  }
  void now;
}

function drawGateAndSeeds(ctx, game, origin, now) {
  const size = origin.size;
  const gate = game.furnish.gate;
  const gx = origin.x + (gate.x + 0.5) * size;
  const gy = origin.y + (gate.y + 0.5) * size;
  const open = game.seedsHeld >= game.furnish.seeds.length;
  const pulse = 1 + Math.sin(now / 260) * 0.08;
  const glow = ctx.createRadialGradient(gx, gy, 2, gx, gy, size * 1.5 * pulse);
  glow.addColorStop(0, open ? "rgba(255, 201, 77, 0.75)" : "rgba(150, 160, 190, 0.4)");
  glow.addColorStop(1, "rgba(255, 201, 77, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(gx - size * 1.6, gy - size * 1.6, size * 3.2, size * 3.2);
  ctx.fillStyle = open ? GOLD : "#8b96ad";
  rounded(ctx, gx - size * 0.3, gy - size * 0.38, size * 0.6, size * 0.76, size * 0.28);
  ctx.fill();
  ctx.fillStyle = open ? "#fff3cf" : "#c7cede";
  rounded(ctx, gx - size * 0.19, gy - size * 0.27, size * 0.38, size * 0.58, size * 0.18);
  ctx.fill();
  ctx.fillStyle = "#5a4320";
  ctx.font = `700 ${Math.max(11, size * 0.34)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.fillText(open ? "EXIT" : "🔒", gx, gy + size * 0.12);
  ctx.fillStyle = INK;
  ctx.font = "700 12px Verdana, sans-serif";
  const labelY = gate.y === 0 ? gy + size * 0.72 : gy - size * 0.55;
  ctx.fillText(open ? "THE GATE IS OPEN" : "GATE — NEEDS SUN-SEEDS", Math.max(gx, origin.x + 92), labelY);

  for (const seedCell of game.furnish.seeds) {
    if (game.seedsTaken.has(seedCell)) continue;
    const x = origin.x + (seedCell.x + 0.5) * size;
    const y = origin.y + (seedCell.y + 0.5) * size + Math.sin(now / 300 + seedCell.x) * 2;
    const halo = ctx.createRadialGradient(x, y, 1, x, y, size * 0.55);
    halo.addColorStop(0, "rgba(255, 170, 60, 0.85)");
    halo.addColorStop(1, "rgba(255, 170, 60, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(x - size * 0.6, y - size * 0.6, size * 1.2, size * 1.2);
    ctx.fillStyle = EMBER;
    ctx.beginPath();
    ctx.ellipse(x, y, size * 0.16, size * 0.23, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#7a4a12";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#ffe9b0";
    ctx.beginPath();
    ctx.ellipse(x - size * 0.05, y - size * 0.07, size * 0.06, size * 0.1, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const thorn of game.furnish.thorns) {
    if (!game.explored.has(thorn)) continue;
    const x = origin.x + (thorn.x + 0.5) * size;
    const y = origin.y + (thorn.y + 0.5) * size;
    ctx.strokeStyle = "#5d2d43";
    ctx.lineWidth = 2.4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * size * 0.18 - size * 0.12, y + size * 0.24);
      ctx.quadraticCurveTo(x + i * size * 0.18, y - size * 0.3, x + i * size * 0.18 + size * 0.14, y + size * 0.24);
      ctx.stroke();
    }
  }
}

function drawWraith(ctx, x, y, size, now, phase) {
  const bob = Math.sin(now / 240 + phase) * size * 0.06;
  ctx.fillStyle = "rgba(70, 50, 120, 0.35)";
  ctx.beginPath();
  ctx.arc(x, y + bob, size * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4b367c";
  ctx.beginPath();
  ctx.arc(x, y - size * 0.08 + bob, size * 0.3, Math.PI, 0);
  for (let i = 0; i < 4; i++) {
    const wx = x + size * 0.3 - (i + 0.5) * size * 0.15;
    ctx.quadraticCurveTo(wx + size * 0.07, y + size * 0.34 + bob, wx, y + size * 0.2 + bob);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#cfd8ff";
  ctx.beginPath();
  ctx.arc(x - size * 0.11, y - size * 0.1 + bob, size * 0.055, 0, Math.PI * 2);
  ctx.arc(x + size * 0.11, y - size * 0.1 + bob, size * 0.055, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, game, origin, now) {
  const size = origin.size;
  const p = game.player;
  const x = origin.x + (p.drawX + 0.5) * size;
  const y = origin.y + (p.drawY + 0.5) * size;
  const flicker = 1 + Math.sin(now / 90) * 0.05 + Math.sin(now / 37) * 0.03;
  const light = ctx.createRadialGradient(x, y, size * 0.2, x, y, size * (game.lightRadius + 0.6) * flicker);
  light.addColorStop(0, "rgba(255, 190, 90, 0.34)");
  light.addColorStop(0.6, "rgba(255, 160, 70, 0.13)");
  light.addColorStop(1, "rgba(255, 160, 70, 0)");
  ctx.fillStyle = light;
  ctx.fillRect(x - size * 6, y - size * 6, size * 12, size * 12);
  if (game.flareUntil > now) {
    ctx.strokeStyle = "rgba(255, 220, 140, 0.8)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, size * (2 + (game.flareUntil - now) / 900), 0, Math.PI * 2);
    ctx.stroke();
  }
  const blink = game.invulnerableUntil > now && Math.floor(now / 120) % 2 === 0;
  ctx.globalAlpha = blink ? 0.35 : 1;
  // Cloak
  ctx.fillStyle = "#b33a3a";
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.42);
  ctx.quadraticCurveTo(x + size * 0.34, y - size * 0.1, x + size * 0.3, y + size * 0.38);
  ctx.quadraticCurveTo(x, y + size * 0.26, x - size * 0.3, y + size * 0.38);
  ctx.quadraticCurveTo(x - size * 0.34, y - size * 0.1, x, y - size * 0.42);
  ctx.fill();
  // Hood and face
  ctx.fillStyle = "#8c2b2b";
  ctx.beginPath();
  ctx.arc(x, y - size * 0.22, size * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2c894";
  ctx.beginPath();
  ctx.arc(x, y - size * 0.19, size * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#33241a";
  ctx.beginPath();
  ctx.arc(x - size * 0.05, y - size * 0.2, size * 0.022, 0, Math.PI * 2);
  ctx.arc(x + size * 0.05, y - size * 0.2, size * 0.022, 0, Math.PI * 2);
  ctx.fill();
  // Lantern in hand
  const lx = x + size * 0.34;
  const ly = y + size * 0.08 + Math.sin(now / 200) * 1.5;
  ctx.strokeStyle = "#6b4a1f";
  ctx.lineWidth = 2;
  ctx.strokeRect(lx - size * 0.11, ly - size * 0.14, size * 0.22, size * 0.28);
  ctx.fillStyle = GOLD;
  ctx.fillRect(lx - size * 0.08, ly - size * 0.1, size * 0.16, size * 0.2);
  ctx.globalAlpha = 1;
}

function drawMinimap(ctx, game) {
  const x = PANEL.x + 18;
  const y = PANEL.y + 52;
  const w = PANEL.width - 36;
  const h = 196;
  ctx.fillStyle = "#0a141f";
  rounded(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 201, 77, 0.4)";
  ctx.stroke();
  const cw = w / game.maze.cols;
  const ch = h / game.maze.rows;
  for (const cell of game.maze.cells) {
    if (!game.explored.has(cell)) continue;
    ctx.fillStyle = "#d9c48f";
    ctx.fillRect(x + cell.x * cw + 0.5, y + cell.y * ch + 0.5, cw - 1, ch - 1);
  }
  ctx.strokeStyle = "#2e7d5b";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const cell of game.maze.cells) {
    if (!game.explored.has(cell)) continue;
    const cx = x + cell.x * cw;
    const cy = y + cell.y * ch;
    if (cell.walls.n) { ctx.moveTo(cx, cy); ctx.lineTo(cx + cw, cy); }
    if (cell.walls.w) { ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + ch); }
    if (cell.walls.s) { ctx.moveTo(cx, cy + ch); ctx.lineTo(cx + cw, cy + ch); }
    if (cell.walls.e) { ctx.moveTo(cx + cw, cy); ctx.lineTo(cx + cw, cy + ch); }
  }
  ctx.stroke();
  for (const seedCell of game.furnish.seeds) {
    if (game.seedsTaken.has(seedCell) || !game.explored.has(seedCell)) continue;
    ctx.fillStyle = EMBER;
    ctx.beginPath();
    ctx.arc(x + (seedCell.x + 0.5) * cw, y + (seedCell.y + 0.5) * ch, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const gate = game.furnish.gate;
  ctx.fillStyle = GOLD;
  ctx.fillRect(x + gate.x * cw + 1, y + gate.y * ch + 1, cw - 2, ch - 2);
  ctx.fillStyle = "#b33a3a";
  ctx.beginPath();
  ctx.arc(x + (game.player.cell.x + 0.5) * cw, y + (game.player.cell.y + 0.5) * ch, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawPanel(ctx, game, now) {
  ctx.fillStyle = "rgba(13, 27, 34, 0.92)";
  rounded(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 201, 77, 0.35)";
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.font = "700 15px Verdana, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("ORCHARD MAP", PANEL.x + 18, PANEL.y + 32);
  ctx.fillStyle = DIM;
  ctx.font = "12px Verdana, sans-serif";
  ctx.fillText("fills in as you walk", PANEL.x + 150, PANEL.y + 32);
  drawMinimap(ctx, game);
  const exploredPct = Math.round((game.explored.size / game.maze.cells.length) * 100);
  let y = PANEL.y + 282;
  ctx.fillStyle = INK;
  ctx.font = "700 15px Verdana, sans-serif";
  ctx.fillText(`Explored  ${exploredPct}%`, PANEL.x + 18, y);
  ctx.fillStyle = "#22384a";
  rounded(ctx, PANEL.x + 18, y + 10, PANEL.width - 36, 12, 6);
  ctx.fill();
  ctx.fillStyle = "#2e7d5b";
  if (exploredPct > 0) {
    rounded(ctx, PANEL.x + 18, y + 10, (PANEL.width - 36) * exploredPct / 100, 12, 6);
    ctx.fill();
  }
  y += 56;
  ctx.font = "700 15px Verdana, sans-serif";
  ctx.fillStyle = INK;
  ctx.fillText("Sun-seeds", PANEL.x + 18, y);
  for (let i = 0; i < game.furnish.seeds.length; i++) {
    const sx = PANEL.x + 140 + i * 34;
    ctx.fillStyle = i < game.seedsHeld ? EMBER : "#33424f";
    ctx.beginPath();
    ctx.ellipse(sx, y - 6, 9, 13, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.fillText(game.seedsHeld >= game.furnish.seeds.length ? "gate open!" : `${game.seedsHeld} of ${game.furnish.seeds.length}`, PANEL.x + 248, y);
  y += 38;
  ctx.fillStyle = INK;
  ctx.fillText("Hearts", PANEL.x + 18, y);
  ctx.font = "20px Verdana, sans-serif";
  ctx.fillText("❤️".repeat(Math.max(0, game.hearts)) + "🖤".repeat(Math.max(0, 3 - game.hearts)), PANEL.x + 140, y);
  y += 38;
  ctx.font = "700 15px Verdana, sans-serif";
  ctx.fillStyle = INK;
  ctx.fillText("Lantern flares", PANEL.x + 18, y);
  ctx.fillStyle = GOLD;
  ctx.fillText("✦ ".repeat(game.flares) || "none left", PANEL.x + 180, y);
  y += 30;
  ctx.fillStyle = "rgba(255, 201, 77, 0.12)";
  rounded(ctx, PANEL.x + 18, y, PANEL.width - 36, 54, 10);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = "italic 14px Georgia, serif";
  wrapText(ctx, game.message, PANEL.x + 30, y + 22, PANEL.width - 60, 18);
  y += 82;
  ctx.fillStyle = DIM;
  ctx.font = "13px Verdana, sans-serif";
  const controls = [
    "Arrows / WASD — walk",
    "Click a path — walk there",
    "Space — lantern flare (scares wraiths)",
    "C — chalk mark    P — pause",
    "R — restart level    M — mute",
  ];
  for (const line of controls) {
    ctx.fillText(line, PANEL.x + 18, y);
    y += 21;
  }
  void now;
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let cursorY = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) ctx.fillText(line, x, cursorY);
}

function drawOverlay(ctx, game) {
  if (game.screen === "playing") return;
  ctx.fillStyle = "rgba(6, 14, 20, 0.62)";
  ctx.fillRect(BOARD.x, BOARD.y, BOARD.width, BOARD.height);
  const cx = BOARD.x + BOARD.width / 2;
  ctx.textAlign = "center";
  if (game.screen === "title") {
    ctx.fillStyle = GOLD;
    ctx.font = "700 58px Georgia, serif";
    ctx.fillText("EMBERWICK", cx, 250);
    ctx.fillText("LANTERN", cx, 316);
    ctx.fillStyle = INK;
    ctx.font = "italic 20px Georgia, serif";
    ctx.fillText("Three hedges of the sunken orchard. Three sun-seeds in each.", cx, 362);
    ctx.fillText("Light the gate, outwit the mist wraiths, and walk out before your hearts gutter.", cx, 392);
    ctx.fillStyle = "rgba(255, 201, 77, 0.16)";
    rounded(ctx, cx - 210, 428, 420, 64, 14);
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = "700 24px Verdana, sans-serif";
    ctx.fillText("Press ENTER or click to begin", cx, 468);
    ctx.fillStyle = DIM;
    ctx.font = "15px Verdana, sans-serif";
    ctx.fillText("Arrows / WASD or click a path · Space flares the lantern · C chalks a mark", cx, 532);
  } else if (game.screen === "levelclear" || game.screen === "won") {
    ctx.fillStyle = GOLD;
    ctx.font = "700 52px Georgia, serif";
    ctx.fillText(game.screen === "won" ? "YOU WALKED OUT OF THE ORCHARD" : `HEDGE ${game.level} CLEARED`, cx, 280);
    ctx.fillStyle = INK;
    ctx.font = "22px Georgia, serif";
    ctx.fillText(`Time ${formatTime(game.elapsed)}   ·   Steps ${game.steps}   ·   Score ${game.score}`, cx, 336);
    ctx.fillText(game.screen === "won"
      ? "The gate closes on the mist behind you. The orchard keeps its seeds — you keep the dawn."
      : "The next hedge is larger, darker, and better haunted.", cx, 378);
    ctx.font = "700 22px Verdana, sans-serif";
    ctx.fillText(game.screen === "won" ? "Press ENTER to play again" : "Press ENTER for the next hedge", cx, 448);
  } else if (game.screen === "gameover") {
    ctx.fillStyle = "#e88";
    ctx.font = "700 54px Georgia, serif";
    ctx.fillText("THE LANTERN GUTTERS OUT", cx, 290);
    ctx.fillStyle = INK;
    ctx.font = "22px Georgia, serif";
    ctx.fillText(`Hedge ${game.level} · Time ${formatTime(game.elapsed)} · Steps ${game.steps} · Score ${game.score}`, cx, 346);
    ctx.font = "700 22px Verdana, sans-serif";
    ctx.fillText("Press ENTER to light it again", cx, 430);
  } else if (game.screen === "paused") {
    ctx.fillStyle = INK;
    ctx.font = "700 48px Georgia, serif";
    ctx.fillText("PAUSED", cx, 380);
    ctx.font = "18px Verdana, sans-serif";
    ctx.fillText("Press P to keep walking", cx, 424);
  }
  ctx.textAlign = "left";
}

export function drawScene(ctx, game, now) {
  drawBackdrop(ctx, now);
  drawHeader(ctx, game);
  const origin = boardOrigin(game);
  ctx.fillStyle = "rgba(10, 20, 28, 0.9)";
  rounded(ctx, BOARD.x - 6, BOARD.y - 6, BOARD.width + 12, BOARD.height + 12, 16);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 201, 77, 0.3)";
  ctx.stroke();
  ctx.save();
  rounded(ctx, BOARD.x, BOARD.y, BOARD.width, BOARD.height, 12);
  ctx.clip();
  drawFloorAndWalls(ctx, game, origin, now);
  drawGateAndSeeds(ctx, game, origin, now);
  for (const wraith of game.wraiths) {
    drawWraith(
      ctx,
      origin.x + (wraith.drawX + 0.5) * origin.size,
      origin.y + (wraith.drawY + 0.5) * origin.size,
      origin.size,
      now,
      wraith.phase,
    );
  }
  drawPlayer(ctx, game, origin, now);
  ctx.restore();
  drawPanel(ctx, game, now);
  drawOverlay(ctx, game);
}
