// Minimal Plants vs Zombies clone
// Author: generated example
// Save as script.js and open index.html in a browser.

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const ROWS = 5;
const COLS = 9;
const CELL_W = canvas.width / COLS;
const CELL_H = canvas.height / ROWS;

let gameInterval = null;
let running = false;
let tick = 0;
let sun = 50;
const sunDisplay = document.getElementById('sunCount');
const messageEl = document.getElementById('message');

const START_SPAWN_RATE = 240; // frames per spawn (lower -> more zombies)
let spawnRate = START_SPAWN_RATE;

const grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => null)); // plants

const projectiles = [];
const zombies = [];
const suns = []; // falling sun tokens

let selectedPlantType = 'peashooter';

const PLANTS = {
  peashooter: {
    cost: 50,
    fireRate: 90, // frames
    health: 300,
    sprite: '🌿'
  }
};

const ZOMBIE_TEMPLATE = {
  speed: 0.3, // px per frame
  health: 300
};

// UI handlers
document.querySelectorAll('.plantCard').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.plantCard').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedPlantType = card.dataset.type;
  });
});

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('pauseBtn').addEventListener('click', pauseGame);
document.getElementById('resetBtn').addEventListener('click', resetGame);

canvas.addEventListener('click', (ev) => {
  if (!running) return;
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  // check suns first
  for (let i = suns.length - 1; i >= 0; i--) {
    const s = suns[i];
    if (x >= s.x && x <= s.x + s.size && y >= s.y && y <= s.y + s.size) {
      sun += s.value;
      suns.splice(i, 1);
      updateSun();
      return;
    }
  }
  const col = Math.floor(x / CELL_W);
  const row = Math.floor(y / CELL_H);
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return;
  if (!grid[row][col]) {
    const plantDef = PLANTS[selectedPlantType];
    if (sun >= plantDef.cost) {
      sun -= plantDef.cost;
      updateSun();
      grid[row][col] = {
        type: selectedPlantType,
        health: plantDef.health,
        fireCooldown: 0,
        x: col * CELL_W,
        y: row * CELL_H
      };
    } else {
      flashMessage('Not enough sun!');
    }
  }
});

function updateSun() {
  sunDisplay.textContent = sun;
}

function flashMessage(text, dur = 180) {
  messageEl.textContent = text;
  setTimeout(() => { if (messageEl.textContent === text) messageEl.textContent = '' }, dur * (1000/60));
}

// Game control
function startGame() {
  if (running) return;
  if (!gameInterval) {
    running = true;
    gameInterval = requestAnimationFrame(loop);
  } else {
    running = true;
    gameInterval = requestAnimationFrame(loop);
  }
}

function pauseGame() {
  running = false;
}

function resetGame() {
  running = false;
  cancelAnimationFrame(gameInterval);
  gameInterval = null;
  tick = 0;
  sun = 50;
  updateSun();
  spawnRate = START_SPAWN_RATE;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) grid[r][c] = null;
  projectiles.length = 0;
  zombies.length = 0;
  suns.length = 0;
  messageEl.textContent = '';
  draw();
}

// Game loop
function loop() {
  if (!running) return;
  update();
  draw();
  gameInterval = requestAnimationFrame(loop);
}

function update() {
  tick++;

  // periodic sun spawn (global)
  if (tick % 300 === 0) {
    spawnSunRandom();
  }

  // spawn zombies occasionally
  if (tick % Math.max(60, spawnRate - Math.floor(tick/1200)) === 0) {
    spawnZombie();
  }

  // update plants: firing
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const plant = grid[r][c];
      if (!plant) continue;
      plant.fireCooldown--;
      if (plant.fireCooldown <= 0 && plant.type === 'peashooter') {
        // check if any zombie in row ahead
        const anyAhead = zombies.some(z => Math.floor(z.row) === r && z.x < canvas.width && z.x > plant.x + CELL_W/2);
        if (anyAhead) {
          firePea(plant.x + CELL_W*0.5, plant.y + CELL_H*0.45, r);
          plant.fireCooldown = PLANTS.peashooter.fireRate;
        }
      }
    }
  }

  // update projectiles
  for (let i = projectiles.length-1; i >= 0; i--) {
    const p = projectiles[i];
    p.x += p.speed;
    // check collisions with zombies in same row
    for (let j = 0; j < zombies.length; j++) {
      const z = zombies[j];
      if (Math.floor(z.row) !== p.row) continue;
      if (p.x + p.size > z.x && p.x < z.x + z.width) {
        z.health -= p.damage;
        projectiles.splice(i,1);
        j = zombies.length; // break outer
        break;
      }
    }
    if (i >= projectiles.length) continue;
    if (projectiles[i] && projectiles[i].x > canvas.width) projectiles.splice(i,1);
  }

  // update zombies
  for (let i = zombies.length-1; i >= 0; i--) {
    const z = zombies[i];
    // collision with plant in same cell
    const col = Math.floor(z.x / CELL_W);
    const row = Math.floor(z.row);
    if (col >= 0 && col < COLS && row >= 0 && row < ROWS) {
      const plant = grid[row][col];
      if (plant && z.x < col * CELL_W + CELL_W * 0.9) {
        // attack plant
        z.vx = 0;
        plant.health -= 0.7; // plant damage per frame
        if (plant.health <= 0) grid[row][col] = null;
      } else {
        z.vx = -z.speed;
        z.x += z.vx;
      }
    } else {
      z.x += -z.speed;
    }

    if (z.health <= 0) {
      // spawn small sun sometimes
      if (Math.random() < 0.35) spawnSun(z.x, z.row*CELL_H + CELL_H*0.2, 25);
      zombies.splice(i,1);
    } else if (z.x < 0) {
      // reached the house -> lose
      running = false;
      messageEl.textContent = 'Zombies ate your brains! You lost.';
      return;
    }
  }

  // update suns falling
  for (let i = suns.length-1; i >= 0; i--) {
    const s = suns[i];
    if (s.type === 'falling') {
      s.vy += 0.05;
      s.y += s.vy;
      if (s.y > canvas.height - 40) { s.type = 'ground'; s.vy = 0; s.y = canvas.height - 40; }
    }
  }

  // win condition: wave survived long enough and no zombies left? (simple)
  if (tick > 3600 && zombies.length === 0) {
    running = false;
    messageEl.textContent = 'You survived! You win!';
  }
}

// Entities
function firePea(x, y, row) {
  projectiles.push({
    x, y,
    row,
    speed: 3.2,
    size: 8,
    damage: 80
  });
}

function spawnZombie() {
  const row = Math.floor(Math.random() * ROWS);
  const z = {
    x: canvas.width - CELL_W * 0.1,
    row,
    width: CELL_W * 0.9,
    height: CELL_H * 0.9,
    health: ZOMBIE_TEMPLATE.health + Math.floor(tick/1200)*40,
    speed: ZOMBIE_TEMPLATE.speed + Math.min(0.25, Math.floor(tick/1800) * 0.02),
    vx: 0
  };
  zombies.push(z);
}

function spawnSunRandom() {
  // spawn at top dropping
  spawnSun(Math.random() * (canvas.width - 40), -10, 25, true);
}

function spawnSun(x, y, value = 25, falling = false) {
  suns.push({
    x,
    y,
    size: 30,
    value,
    type: falling ? 'falling' : 'ground',
    vy: falling ? 0.6 : 0
  });
}

// Drawing
function drawGrid() {
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  for (let r = 0; r <= ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * CELL_H);
    ctx.lineTo(canvas.width, r * CELL_H);
    ctx.stroke();
  }
  for (let c = 0; c <= COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * CELL_W, 0);
    ctx.lineTo(c * CELL_W, canvas.height);
    ctx.stroke();
  }
}

function drawPlants() {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = grid[r][c];
      if (!p) continue;
      const px = c * CELL_W + CELL_W*0.08;
      const py = r * CELL_H + CELL_H*0.08;
      // plant background
      ctx.fillStyle = '#7fc97f';
      ctx.fillRect(px, py, CELL_W*0.84, CELL_H*0.84);
      // sprite (emoji)
      ctx.font = `${Math.floor(CELL_H*0.45)}px serif`;
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#004d00';
      ctx.fillText('🌱', px + CELL_W*0.12, py + CELL_H*0.06);
      // health bar
      ctx.fillStyle = '#d9534f';
      const hpWidth = (CELL_W*0.84) * Math.max(0, p.health) / PLANTS[p.type].health;
      ctx.fillRect(px, py + CELL_H*0.84 - 8, hpWidth, 6);
      ctx.strokeStyle = '#00000033';
      ctx.strokeRect(px, py + CELL_H*0.84 - 8, CELL_W*0.84, 6);
    }
  }
}

function drawProjectiles() {
  ctx.fillStyle = '#2b8fed';
  for (const p of projectiles) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI*2);
    ctx.fill();
  }
}

function drawZombies() {
  for (const z of zombies) {
    const x = z.x;
    const y = z.row * CELL_H + CELL_H * 0.05;
    // body
    ctx.fillStyle = '#8b6f6f';
    ctx.fillRect(x, y, z.width, z.height);
    // face
    ctx.font = `${Math.floor(CELL_H*0.5)}px serif`;
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('🧟', x + z.width*0.1, y + z.height*0.05);
    // health bar
    ctx.fillStyle = '#d9534f';
    const hpWidth = (z.width) * Math.max(0, z.health) / (ZOMBIE_TEMPLATE.health + Math.floor(tick/1200)*40);
    ctx.fillRect(x, y - 8, hpWidth, 6);
    ctx.strokeStyle = '#00000033';
    ctx.strokeRect(x, y - 8, z.width, 6);
  }
}

function drawSuns() {
  for (const s of suns) {
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath();
    ctx.ellipse(s.x + s.size/2, s.y + s.size/2, s.size/2, s.size/3, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.font = '14px serif';
    ctx.fillStyle = '#6b3a00';
    ctx.fillText('☀️', s.x + 6, s.y + 4);
    ctx.fillText(String(s.value), s.x + 20, s.y + 4);
  }
}

function drawBackground() {
  // simple lawn stripes
  for (let r = 0; r < ROWS; r++) {
    ctx.fillStyle = r % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)';
    ctx.fillRect(0, r*CELL_H, canvas.width, CELL_H);
  }
}

function draw() {
  ctx.clearRect(0,0,canvas.width, canvas.height);
  drawBackground();
  drawGrid();
  drawPlants();
  drawProjectiles();
  drawZombies();
  drawSuns();
}

// init
updateSun();
draw();
