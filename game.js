// Pulso: shooter arcade de vista cenital. JavaScript puro con Canvas 2D, sin dependencias.
(() => {
  'use strict';

  // ---------- Configuración ----------
  const CFG = {
    player: { r: 12, speed: 260, lives: 3, invuln: 1.5, fireRate: 0.11 },
    dash: { cooldown: 3, duration: 0.18, speed: 950 },
    bullet: { speed: 680, r: 3, life: 1.1 },
    heartChance: 0.03,
    maxLives: 5,
  };

  const ENEMY_TYPES = {
    chaser: { r: 12, speed: 85, speedPerWave: 6, hp: 1, color: '#ff4d6d', score: 10 },
    runner: { r: 8, speed: 165, speedPerWave: 7, hp: 1, color: '#ffd166', score: 15 },
    tank:   { r: 22, speed: 50, speedPerWave: 3, hp: 6, color: '#b388ff', score: 40 },
  };

  // ---------- DOM ----------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const ui = {
    score: $('score'), wave: $('wave'), lives: $('lives'),
    dashFill: $('dash-fill'), dashBtn: $('dash-btn'),
    overlay: $('overlay'), pause: $('pause'), gameover: $('gameover'),
    finalScore: $('final-score'), finalBest: $('final-best'), bestLine: $('best-line'),
  };

  let W = 0, H = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- Récord ----------
  const BEST_KEY = 'pulso_best';
  function loadBest() {
    try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem(BEST_KEY, String(v)); } catch { /* sin almacenamiento */ }
  }
  let best = loadBest();
  if (best > 0) ui.bestLine.textContent = `Récord: ${best}`;

  // ---------- Entrada ----------
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false };
  const touch = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
  let isTouch = false;

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'Space') { e.preventDefault(); tryDash(); }
    if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
    if (e.code === 'Enter' && state !== 'playing' && state !== 'paused') startGame();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; if (state === 'playing') togglePause(); });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') {
      setTouchMode();
      if (!touch.active) {
        touch.active = true; touch.id = e.pointerId;
        touch.ox = e.clientX; touch.oy = e.clientY; touch.dx = 0; touch.dy = 0;
      }
    } else {
      mouse.down = true;
      mouse.x = e.clientX; mouse.y = e.clientY;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') {
      if (touch.active && e.pointerId === touch.id) {
        touch.dx = e.clientX - touch.ox; touch.dy = e.clientY - touch.oy;
      }
    } else {
      mouse.x = e.clientX; mouse.y = e.clientY;
    }
  });
  const endPointer = (e) => {
    if (e.pointerType === 'touch') {
      if (e.pointerId === touch.id) { touch.active = false; touch.id = null; }
    } else {
      mouse.down = false;
    }
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  ui.dashBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); tryDash(); });
  window.addEventListener('touchstart', setTouchMode, { once: true, passive: true });

  function setTouchMode() {
    if (isTouch) return;
    isTouch = true;
    document.body.classList.add('touch');
  }

  $('start-btn').addEventListener('click', startGame);
  $('restart-btn').addEventListener('click', startGame);
  $('resume-btn').addEventListener('click', togglePause);

  // ---------- Estado del juego ----------
  let state = 'menu'; // menu | playing | paused | over
  let player, bullets, enemies, particles, pickups, floaters;
  let score, wave, toSpawn, spawnTimer, waveBanner, shake, time;

  function startGame() {
    player = {
      x: W / 2, y: H / 2, r: CFG.player.r,
      lives: CFG.player.lives, invuln: 0, fireCd: 0,
      dashCd: 0, dashT: 0, dashDx: 0, dashDy: 0, aim: 0,
    };
    bullets = []; enemies = []; particles = []; pickups = []; floaters = [];
    score = 0; wave = 0; shake = 0; time = 0;
    nextWave();
    state = 'playing';
    ui.overlay.classList.add('hidden');
    ui.gameover.classList.add('hidden');
    ui.pause.classList.add('hidden');
    updateHud();
  }

  function togglePause() {
    if (state === 'playing') { state = 'paused'; ui.pause.classList.remove('hidden'); }
    else if (state === 'paused') { state = 'playing'; ui.pause.classList.add('hidden'); }
  }

  function gameOver() {
    state = 'over';
    if (score > best) { best = score; saveBest(best); ui.finalBest.textContent = '¡Nuevo récord!'; }
    else ui.finalBest.textContent = `Récord: ${best}`;
    ui.finalScore.textContent = score;
    ui.bestLine.textContent = `Récord: ${best}`;
    ui.gameover.classList.remove('hidden');
  }

  function nextWave() {
    wave++;
    toSpawn = 6 + wave * 3;
    spawnTimer = 1.2;
    waveBanner = 2;
    ui.wave.textContent = wave;
  }

  // ---------- Generación de enemigos ----------
  function pickType() {
    const roll = Math.random();
    if (wave >= 3 && roll < Math.min(0.08 + wave * 0.01, 0.2)) return 'tank';
    if (wave >= 2 && roll < 0.45) return 'runner';
    return 'chaser';
  }

  function spawnEnemy(type, x, y) {
    const t = ENEMY_TYPES[type];
    if (x === undefined) {
      // Aparece justo afuera de un borde al azar
      const m = 30, side = Math.floor(Math.random() * 4);
      if (side === 0) { x = Math.random() * W; y = -m; }
      else if (side === 1) { x = W + m; y = Math.random() * H; }
      else if (side === 2) { x = Math.random() * W; y = H + m; }
      else { x = -m; y = Math.random() * H; }
    }
    enemies.push({
      type, x, y, r: t.r, hp: t.hp, maxHp: t.hp, color: t.color,
      speed: t.speed + t.speedPerWave * (wave - 1) * (0.85 + Math.random() * 0.3),
      hit: 0, wob: Math.random() * Math.PI * 2,
    });
  }

  // ---------- Acciones ----------
  function tryDash() {
    if (state !== 'playing' || player.dashCd > 0) return;
    let dx = 0, dy = 0;
    const mv = moveInput();
    if (mv.x || mv.y) { dx = mv.x; dy = mv.y; }
    else { dx = Math.cos(player.aim); dy = Math.sin(player.aim); }
    const len = Math.hypot(dx, dy) || 1;
    player.dashDx = dx / len; player.dashDy = dy / len;
    player.dashT = CFG.dash.duration;
    player.dashCd = CFG.dash.cooldown;
    burst(player.x, player.y, '#4ff0d2', 14, 220);
  }

  function moveInput() {
    let x = 0, y = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (touch.active) {
      const len = Math.hypot(touch.dx, touch.dy);
      if (len > 8) {
        const k = Math.min(len, 60) / 60;
        x = (touch.dx / len) * k; y = (touch.dy / len) * k;
        return { x, y };
      }
    }
    const len = Math.hypot(x, y);
    return len ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  function nearestEnemy() {
    let bestE = null, bestD = Infinity;
    for (const e of enemies) {
      const d = (e.x - player.x) ** 2 + (e.y - player.y) ** 2;
      if (d < bestD) { bestD = d; bestE = e; }
    }
    return bestE;
  }

  function shoot() {
    const a = player.aim + (Math.random() - 0.5) * 0.06;
    bullets.push({
      x: player.x + Math.cos(a) * 16, y: player.y + Math.sin(a) * 16,
      vx: Math.cos(a) * CFG.bullet.speed, vy: Math.sin(a) * CFG.bullet.speed,
      life: CFG.bullet.life,
    });
  }

  function killEnemy(e, i) {
    enemies.splice(i, 1);
    const t = ENEMY_TYPES[e.type];
    const pts = t.score * (player.dashT > 0 ? 2 : 1);
    score += pts;
    floaters.push({ x: e.x, y: e.y, text: '+' + pts, life: 0.8 });
    burst(e.x, e.y, e.color, e.type === 'tank' ? 30 : 14, e.type === 'tank' ? 260 : 180);
    shake = Math.max(shake, e.type === 'tank' ? 8 : 3);
    if (e.type === 'tank') {
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        spawnEnemy('runner', e.x + Math.cos(a) * 14, e.y + Math.sin(a) * 14);
      }
    }
    if (player.lives < CFG.maxLives && Math.random() < CFG.heartChance) {
      pickups.push({ x: e.x, y: e.y, life: 8 });
    }
    updateHud();
  }

  function hurtPlayer() {
    player.lives--;
    player.invuln = CFG.player.invuln;
    shake = 14;
    burst(player.x, player.y, '#ffffff', 24, 260);
    updateHud();
    if (player.lives <= 0) gameOver();
  }

  // ---------- Partículas ----------
  function burst(x, y, color, n, spd) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = spd * (0.3 + Math.random() * 0.7);
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.4, max: 0.8, color });
    }
  }

  // ---------- Actualización ----------
  function update(dt) {
    time += dt;
    if (waveBanner > 0) waveBanner -= dt;

    // Jugador
    const p = player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.fireCd = Math.max(0, p.fireCd - dt);

    if (p.dashT > 0) {
      p.dashT -= dt;
      p.x += p.dashDx * CFG.dash.speed * dt;
      p.y += p.dashDy * CFG.dash.speed * dt;
      if (Math.random() < 0.8) particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.25, max: 0.25, color: '#4ff0d2' });
    } else {
      const mv = moveInput();
      p.x += mv.x * CFG.player.speed * dt;
      p.y += mv.y * CFG.player.speed * dt;
    }
    p.x = Math.max(p.r, Math.min(W - p.r, p.x));
    p.y = Math.max(p.r, Math.min(H - p.r, p.y));

    // Apuntar y disparar
    let firing = false;
    if (isTouch) {
      const t = nearestEnemy();
      if (t) { p.aim = Math.atan2(t.y - p.y, t.x - p.x); firing = true; }
    } else {
      p.aim = Math.atan2(mouse.y - p.y, mouse.x - p.x);
      firing = mouse.down;
    }
    if (firing && p.fireCd <= 0) { shoot(); p.fireCd = CFG.player.fireRate; }

    // Generación de la oleada
    if (toSpawn > 0) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnEnemy(pickType());
        toSpawn--;
        spawnTimer = Math.max(0.18, 0.9 - wave * 0.05) * (0.6 + Math.random() * 0.8);
      }
    } else if (enemies.length === 0) {
      nextWave();
    }

    // Balas
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > W + 20 || b.y < -20 || b.y > H + 20) bullets.splice(i, 1);
    }

    // Enemigos
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.hit = Math.max(0, e.hit - dt);
      e.wob += dt * 4;
      const dx = p.x - e.x, dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const side = e.type === 'runner' ? Math.sin(e.wob) * 0.5 : 0; // los rápidos zigzaguean
      e.x += ((dx / d) - (dy / d) * side) * e.speed * dt;
      e.y += ((dy / d) + (dx / d) * side) * e.speed * dt;

      // Separación suave entre enemigos
      for (let j = i - 1; j >= 0; j--) {
        const o = enemies[j];
        const sx = e.x - o.x, sy = e.y - o.y;
        const sd = Math.hypot(sx, sy), min = e.r + o.r;
        if (sd > 0 && sd < min) {
          const push = (min - sd) / 2;
          e.x += (sx / sd) * push; e.y += (sy / sd) * push;
          o.x -= (sx / sd) * push; o.y -= (sy / sd) * push;
        }
      }

      // Impactos de bala
      let dead = false;
      for (let k = bullets.length - 1; k >= 0; k--) {
        const b = bullets[k];
        if ((b.x - e.x) ** 2 + (b.y - e.y) ** 2 < (e.r + CFG.bullet.r) ** 2) {
          bullets.splice(k, 1);
          e.hp--; e.hit = 0.08;
          if (e.hp <= 0) { killEnemy(e, i); dead = true; break; }
          burst(b.x, b.y, e.color, 3, 100);
        }
      }
      if (dead) continue;

      // Choque con el jugador
      if (d < e.r + p.r) {
        if (p.dashT > 0) killEnemy(e, i);
        else if (p.invuln <= 0) {
          enemies.splice(i, 1);
          burst(e.x, e.y, e.color, 12, 160);
          hurtPlayer();
          if (state !== 'playing') return;
        }
      }
    }

    // Corazones
    for (let i = pickups.length - 1; i >= 0; i--) {
      const h = pickups[i];
      h.life -= dt;
      if (h.life <= 0) { pickups.splice(i, 1); continue; }
      if ((h.x - p.x) ** 2 + (h.y - p.y) ** 2 < (p.r + 12) ** 2) {
        pickups.splice(i, 1);
        if (p.lives < CFG.maxLives) p.lives++;
        floaters.push({ x: h.x, y: h.y, text: '+1 vida', life: 1 });
        updateHud();
      }
    }

    // Partículas y textos flotantes
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.vx *= 0.92; q.vy *= 0.92;
      q.life -= dt;
      if (q.life <= 0) particles.splice(i, 1);
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.y -= 40 * dt; f.life -= dt;
      if (f.life <= 0) floaters.splice(i, 1);
    }

    shake = Math.max(0, shake - dt * 40);
    updateDashMeter();
  }

  // ---------- HUD ----------
  function updateHud() {
    ui.score.textContent = score;
    ui.lives.textContent = '♥'.repeat(Math.max(0, player.lives));
  }
  function updateDashMeter() {
    const pct = 1 - player.dashCd / CFG.dash.cooldown;
    ui.dashFill.style.width = (pct * 100).toFixed(1) + '%';
    ui.dashFill.classList.toggle('ready', player.dashCd <= 0);
  }

  // ---------- Dibujo ----------
  function drawGrid() {
    ctx.strokeStyle = 'rgba(79, 240, 210, 0.05)';
    ctx.lineWidth = 1;
    const s = 48;
    ctx.beginPath();
    for (let x = 0; x < W; x += s) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (let y = 0; y < H; y += s) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();
  }

  function glowCircle(x, y, r, color, blur) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function draw() {
    ctx.fillStyle = '#07070f';
    ctx.fillRect(0, 0, W, H);
    if (!player) { drawGrid(); return; }

    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawGrid();

    // Corazones
    for (const h of pickups) {
      if (h.life < 2 && Math.floor(h.life * 8) % 2 === 0) continue; // parpadea antes de desaparecer
      const pulse = 1 + Math.sin(time * 6) * 0.12;
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.scale(pulse, pulse);
      ctx.shadowColor = '#ff6fa8'; ctx.shadowBlur = 16;
      ctx.fillStyle = '#ff6fa8';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('♥', 0, 1);
      ctx.restore();
    }

    // Partículas
    for (const q of particles) {
      ctx.globalAlpha = Math.max(0, q.life / q.max);
      ctx.fillStyle = q.color;
      ctx.fillRect(q.x - 2, q.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // Balas
    ctx.fillStyle = '#fff36b';
    ctx.shadowColor = '#fff36b'; ctx.shadowBlur = 10;
    for (const b of bullets) {
      ctx.beginPath(); ctx.arc(b.x, b.y, CFG.bullet.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowBlur = 0;

    // Enemigos
    for (const e of enemies) {
      const color = e.hit > 0 ? '#ffffff' : e.color;
      if (e.type === 'tank') {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(time * 0.8);
        ctx.shadowColor = color; ctx.shadowBlur = 18;
        ctx.strokeStyle = color; ctx.lineWidth = 3;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * e.r, Math.sin(a) * e.r);
        }
        ctx.closePath(); ctx.stroke();
        ctx.fillStyle = color;
        const inner = (e.hp / e.maxHp) * e.r * 0.6;
        ctx.beginPath(); ctx.arc(0, 0, inner, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.shadowBlur = 0;
      } else if (e.type === 'runner') {
        const a = Math.atan2(player.y - e.y, player.x - e.x);
        ctx.save();
        ctx.translate(e.x, e.y); ctx.rotate(a);
        ctx.shadowColor = color; ctx.shadowBlur = 14;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(e.r + 4, 0); ctx.lineTo(-e.r, e.r); ctx.lineTo(-e.r * 0.4, 0); ctx.lineTo(-e.r, -e.r);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.shadowBlur = 0;
      } else {
        const r = e.r + Math.sin(e.wob) * 1.5;
        glowCircle(e.x, e.y, r, color, 16);
        ctx.fillStyle = '#07070f';
        ctx.beginPath(); ctx.arc(e.x, e.y, r * 0.45, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Jugador
    const p = player;
    const blink = p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0;
    if (!blink) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.aim);
      ctx.shadowColor = '#4ff0d2'; ctx.shadowBlur = p.dashT > 0 ? 34 : 20;
      ctx.fillStyle = p.dashT > 0 ? '#ffffff' : '#4ff0d2';
      ctx.beginPath();
      ctx.moveTo(p.r + 6, 0);
      ctx.lineTo(-p.r, p.r);
      ctx.lineTo(-p.r * 0.5, 0);
      ctx.lineTo(-p.r, -p.r);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.shadowBlur = 0;
    }

    // Textos flotantes
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of floaters) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 2));
      ctx.fillStyle = '#ffffff';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Joystick táctil
    if (touch.active && state === 'playing') {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(touch.ox, touch.oy, 60, 0, Math.PI * 2); ctx.stroke();
      const len = Math.hypot(touch.dx, touch.dy), k = len > 60 ? 60 / len : 1;
      ctx.fillStyle = 'rgba(79,240,210,0.4)';
      ctx.beginPath(); ctx.arc(touch.ox + touch.dx * k, touch.oy + touch.dy * k, 22, 0, Math.PI * 2); ctx.fill();
    }

    // Aviso de oleada
    if (waveBanner > 0 && state === 'playing') {
      ctx.globalAlpha = Math.min(1, waveBanner);
      ctx.fillStyle = '#4ff0d2';
      ctx.font = 'bold 44px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`OLEADA ${wave}`, W / 2, H * 0.3);
      ctx.globalAlpha = 1;
      ctx.textBaseline = 'alphabetic';
    }
  }

  // ---------- Bucle principal ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state === 'playing') update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
