/* Smart Bird — classic slingshot physics, fresh visual style */
(() => {
  const { Engine, Render, Runner, Bodies, Body, Composite, Events, Query, Vector } =
    Matter;

  const canvas = document.getElementById("game");
  const overlay = document.getElementById("overlay");
  const panelEyebrow = document.getElementById("panelEyebrow");
  const panelTitle = document.getElementById("panelTitle");
  const panelCopy = document.getElementById("panelCopy");
  const btnPrimary = document.getElementById("btnPrimary");
  const btnSecondary = document.getElementById("btnSecondary");
  const levelLabel = document.getElementById("levelLabel");
  const scoreLabel = document.getElementById("scoreLabel");
  const starsLabel = document.getElementById("starsLabel");
  const birdQueueEl = document.getElementById("birdQueue");

  const W = 1280;
  const H = 720;
  const GROUND_Y = 640;
  const SLING = { x: 220, y: 480 };
  const MAX_PULL = 120;
  const LAUNCH_MULT = 0.28;

  const state = {
    levelIndex: 0,
    score: 0,
    birdsLeft: [],
    currentBird: null,
    dragging: false,
    launched: false,
    settledTimer: 0,
    waitSettle: false,
    gamePhase: "intro", // intro | playing | won | lost
    particles: [],
    shake: 0,
    trajectory: [],
    bestStars: {},
  };

  const birdTypes = {
    spark: { label: "Spark", radius: 22, density: 0.0022, restitution: 0.45, color: ["#ff8a5c", "#ff4d2e"] },
    heavy: { label: "Heavy", radius: 26, density: 0.0045, restitution: 0.2, color: ["#7a88ff", "#3a48d4"] },
    dash: { label: "Dash", radius: 18, density: 0.0016, restitution: 0.55, color: ["#35d0a8", "#1f9b8a"] },
  };

  const material = {
    wood: { density: 0.0014, friction: 0.55, restitution: 0.15, hp: 55, color: "#c9853a", edge: "#8f5a22" },
    glass: { density: 0.0009, friction: 0.2, restitution: 0.05, hp: 22, color: "rgba(127,212,232,0.72)", edge: "#4aa8c0" },
    stone: { density: 0.0032, friction: 0.7, restitution: 0.05, hp: 110, color: "#7a8699", edge: "#4e5868" },
  };

  const levels = [
    {
      name: "Khởi động",
      birds: ["spark", "spark", "dash"],
      targets: [{ x: 980, y: 580, r: 24 }],
      blocks: [
        { m: "wood", x: 980, y: 610, w: 120, h: 24 },
        { m: "wood", x: 930, y: 550, w: 24, h: 100 },
        { m: "wood", x: 1030, y: 550, w: 24, h: 100 },
        { m: "wood", x: 980, y: 488, w: 140, h: 22 },
      ],
      par: [10000, 7000, 4000],
    },
    {
      name: "Tháp kính",
      birds: ["spark", "dash", "spark", "heavy"],
      targets: [
        { x: 920, y: 560, r: 22 },
        { x: 1080, y: 560, r: 22 },
      ],
      blocks: [
        { m: "stone", x: 1000, y: 620, w: 260, h: 28 },
        { m: "glass", x: 920, y: 540, w: 20, h: 120 },
        { m: "glass", x: 1080, y: 540, w: 20, h: 120 },
        { m: "wood", x: 1000, y: 470, w: 200, h: 20 },
        { m: "glass", x: 960, y: 410, w: 18, h: 90 },
        { m: "glass", x: 1040, y: 410, w: 18, h: 90 },
        { m: "wood", x: 1000, y: 355, w: 120, h: 18 },
        { m: "glass", x: 1000, y: 310, w: 50, h: 50 },
      ],
      par: [18000, 12000, 7000],
    },
    {
      name: "Pháo đài đá",
      birds: ["heavy", "spark", "dash", "spark", "heavy"],
      targets: [
        { x: 900, y: 500, r: 22 },
        { x: 1040, y: 500, r: 22 },
        { x: 970, y: 360, r: 24 },
      ],
      blocks: [
        { m: "stone", x: 970, y: 620, w: 280, h: 30 },
        { m: "stone", x: 860, y: 540, w: 30, h: 130 },
        { m: "stone", x: 1080, y: 540, w: 30, h: 130 },
        { m: "wood", x: 970, y: 460, w: 250, h: 24 },
        { m: "wood", x: 900, y: 400, w: 22, h: 90 },
        { m: "wood", x: 1040, y: 400, w: 22, h: 90 },
        { m: "glass", x: 970, y: 340, w: 180, h: 20 },
        { m: "stone", x: 930, y: 290, w: 24, h: 70 },
        { m: "stone", x: 1010, y: 290, w: 24, h: 70 },
        { m: "wood", x: 970, y: 245, w: 120, h: 18 },
      ],
      par: [28000, 18000, 10000],
    },
  ];

  const engine = Engine.create({ gravity: { x: 0, y: 1.05 } });
  const world = engine.world;

  const runner = Runner.create();
  Runner.run(runner, engine);

  let staticBodies = [];
  let dynamicBodies = [];

  function makeGround() {
    const ground = Bodies.rectangle(W / 2, GROUND_Y + 40, W + 200, 80, {
      isStatic: true,
      label: "ground",
      friction: 0.9,
      render: { visible: false },
    });
    const left = Bodies.rectangle(-40, H / 2, 80, H * 2, { isStatic: true, label: "wall" });
    const right = Bodies.rectangle(W + 40, H / 2, 80, H * 2, { isStatic: true, label: "wall" });
    staticBodies = [ground, left, right];
    Composite.add(world, staticBodies);
  }

  function clearDynamics() {
    for (const b of dynamicBodies) Composite.remove(world, b);
    dynamicBodies = [];
    state.currentBird = null;
    state.particles = [];
  }

  function addBody(body) {
    dynamicBodies.push(body);
    Composite.add(world, body);
    return body;
  }

  function createBlock(spec) {
    const mat = material[spec.m];
    const body = Bodies.rectangle(spec.x, spec.y, spec.w, spec.h, {
      density: mat.density,
      friction: mat.friction,
      restitution: mat.restitution,
      chamfer: { radius: spec.m === "glass" ? 4 : 6 },
      label: "block",
    });
    body.plugin = {
      kind: "block",
      material: spec.m,
      hp: mat.hp,
      maxHp: mat.hp,
      w: spec.w,
      h: spec.h,
    };
    return addBody(body);
  }

  function createTarget(spec) {
    const body = Bodies.circle(spec.x, spec.y, spec.r, {
      density: 0.0018,
      friction: 0.4,
      restitution: 0.3,
      label: "target",
    });
    body.plugin = {
      kind: "target",
      hp: 40,
      maxHp: 40,
      r: spec.r,
    };
    return addBody(body);
  }

  function createBird(typeKey, x, y) {
    const t = birdTypes[typeKey];
    const body = Bodies.circle(x, y, t.radius, {
      density: t.density,
      friction: 0.35,
      restitution: t.restitution,
      frictionAir: 0.01,
      label: "bird",
      collisionFilter: { group: 0 },
    });
    body.plugin = {
      kind: "bird",
      type: typeKey,
      radius: t.radius,
      launched: false,
    };
    Body.setStatic(body, true);
    return addBody(body);
  }

  function loadLevel(index) {
    clearDynamics();
    Composite.clear(world, false);
    staticBodies = [];
    makeGround();

    const level = levels[index];
    state.levelIndex = index;
    state.score = 0;
    state.birdsLeft = [...level.birds];
    state.launched = false;
    state.dragging = false;
    state.waitSettle = false;
    state.settledTimer = 0;
    state.trajectory = [];
    state.shake = 0;

    for (const b of level.blocks) createBlock(b);
    for (const t of level.targets) createTarget(t);

    spawnNextBird();
    updateHud();
    renderQueue();
  }

  function spawnNextBird() {
    if (state.currentBird) {
      // leave previous bird in world if still there
    }
    if (!state.birdsLeft.length) {
      state.currentBird = null;
      return false;
    }
    const type = state.birdsLeft.shift();
    state.currentBird = createBird(type, SLING.x, SLING.y);
    state.launched = false;
    state.dragging = false;
    state.waitSettle = false;
    renderQueue();
    return true;
  }

  function remainingTargets() {
    return dynamicBodies.filter((b) => b.plugin?.kind === "target" && !b.plugin.dead);
  }

  function updateHud() {
    const level = levels[state.levelIndex];
    levelLabel.textContent = `Level ${state.levelIndex + 1}`;
    scoreLabel.textContent = `${state.score}`;
    const stars = computeStars(state.score, level.par);
    const spans = starsLabel.querySelectorAll("span");
    spans.forEach((s, i) => s.classList.toggle("on", i < stars));
  }

  function computeStars(score, par) {
    if (score >= par[0]) return 3;
    if (score >= par[1]) return 2;
    if (score >= par[2]) return 1;
    return 0;
  }

  function renderQueue() {
    birdQueueEl.innerHTML = "";
    for (const type of state.birdsLeft) {
      const chip = document.createElement("div");
      chip.className = `chip ${type === "spark" ? "" : type}`.trim();
      birdQueueEl.appendChild(chip);
    }
  }

  function showOverlay({ eyebrow, title, copy, primary, secondary, onPrimary, onSecondary }) {
    panelEyebrow.textContent = eyebrow;
    panelTitle.textContent = title;
    panelCopy.textContent = copy;
    btnPrimary.textContent = primary;
    btnPrimary.onclick = onPrimary;
    if (secondary) {
      btnSecondary.hidden = false;
      btnSecondary.textContent = secondary;
      btnSecondary.onclick = onSecondary;
    } else {
      btnSecondary.hidden = true;
    }
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  }

  function clampPull(pos) {
    const dx = pos.x - SLING.x;
    const dy = pos.y - SLING.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= MAX_PULL) return { x: pos.x, y: pos.y };
    const s = MAX_PULL / dist;
    return { x: SLING.x + dx * s, y: SLING.y + dy * s };
  }

  function predictTrajectory(from, velocity) {
    const points = [];
    let x = from.x;
    let y = from.y;
    let vx = velocity.x;
    let vy = velocity.y;
    const g = engine.gravity.y * 0.001 * 60; // approx Matter gravity scale feel
    // Matter uses gravity.y * delta * body.mass internally; approximate visually:
    const gy = 0.55;
    for (let i = 0; i < 18; i++) {
      x += vx;
      y += vy;
      vy += gy;
      vx *= 0.995;
      points.push({ x, y });
    }
    return points;
  }

  function launchBird() {
    const bird = state.currentBird;
    if (!bird || state.launched) return;
    const pull = Vector.sub(SLING, bird.position);
    const speed = Math.min(Vector.magnitude(pull), MAX_PULL) * LAUNCH_MULT;
    const dir = Vector.normalise(pull);
    Body.setStatic(bird, false);
    Body.setVelocity(bird, { x: dir.x * speed * 1.85, y: dir.y * speed * 1.85 });
    bird.plugin.launched = true;
    state.launched = true;
    state.dragging = false;
    state.waitSettle = true;
    state.settledTimer = 0;
    state.trajectory = [];
    canvas.classList.remove("dragging");
    spawnParticles(bird.position.x, bird.position.y, bird.plugin.type === "heavy" ? "#7a88ff" : "#ff6b3d", 10);
  }

  function spawnParticles(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      state.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 8,
        vy: (Math.random() - 0.5) * 8 - 2,
        life: 30 + Math.random() * 20,
        color,
        size: 2 + Math.random() * 4,
      });
    }
  }

  function damageBody(body, amount, impactPoint) {
    if (!body.plugin || body.plugin.dead) return;
    if (body.plugin.kind !== "block" && body.plugin.kind !== "target") return;
    body.plugin.hp -= amount;
    if (impactPoint) spawnParticles(impactPoint.x, impactPoint.y, "#fff4d6", 6);
    if (body.plugin.hp <= 0) {
      body.plugin.dead = true;
      const pts = body.plugin.kind === "target" ? 5000 : body.plugin.material === "glass" ? 500 : body.plugin.material === "wood" ? 300 : 200;
      state.score += pts;
      spawnParticles(body.position.x, body.position.y, body.plugin.kind === "target" ? "#1f9b8a" : "#ffc93c", 16);
      state.shake = Math.min(12, state.shake + 6);
      Composite.remove(world, body);
      dynamicBodies = dynamicBodies.filter((b) => b !== body);
      updateHud();
    }
  }

  Events.on(engine, "collisionStart", (event) => {
    for (const pair of event.pairs) {
      const { bodyA, bodyB } = pair;
      const speed =
        Vector.magnitude(bodyA.velocity) + Vector.magnitude(bodyB.velocity);
      if (speed < 3.5) continue;
      const force = Math.min(80, speed * 4.2);
      const point = pair.collision.supports[0] || bodyA.position;

      for (const body of [bodyA, bodyB]) {
        if (body.plugin?.kind === "block") {
          const mult = body.plugin.material === "glass" ? 1.4 : body.plugin.material === "wood" ? 1 : 0.65;
          damageBody(body, force * mult, point);
        }
        if (body.plugin?.kind === "target") {
          damageBody(body, force * 1.1, point);
        }
      }

      // bird collision bonus shake
      if (bodyA.plugin?.kind === "bird" || bodyB.plugin?.kind === "bird") {
        state.shake = Math.min(14, state.shake + speed * 0.35);
      }
    }
  });

  Events.on(engine, "afterUpdate", () => {
    if (state.gamePhase !== "playing") return;

    // cull fallen bodies
    for (const b of [...dynamicBodies]) {
      if (b.position.y > H + 120 || b.position.x < -200 || b.position.x > W + 200) {
        if (b.plugin?.kind === "target") {
          state.score += 5000;
          b.plugin.dead = true;
          updateHud();
        }
        Composite.remove(world, b);
        dynamicBodies = dynamicBodies.filter((x) => x !== b);
        if (b === state.currentBird) state.currentBird = null;
      }
    }

    if (state.waitSettle && state.launched) {
      const moving = dynamicBodies.some((b) => {
        const sp = Vector.magnitude(b.velocity);
        const ang = Math.abs(b.angularVelocity);
        return sp > 0.35 || ang > 0.05;
      });
      if (!moving) {
        state.settledTimer++;
      } else {
        state.settledTimer = 0;
      }

      if (state.settledTimer > 55) {
        state.waitSettle = false;
        afterShotResolve();
      }
    }

    // particles
    state.particles = state.particles.filter((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.15;
      p.life--;
      return p.life > 0;
    });

    if (state.shake > 0) state.shake *= 0.86;
  });

  function afterShotResolve() {
    if (remainingTargets().length === 0) {
      winLevel();
      return;
    }
    // score leftover birds later; try next bird
    if (state.birdsLeft.length > 0 || (state.currentBird && !state.currentBird.plugin?.launched)) {
      // remove spent bird if still around after settle? keep debris, spawn next
      spawnNextBird();
      if (!state.currentBird && remainingTargets().length > 0) {
        loseLevel();
      }
    } else if (!state.currentBird || state.currentBird.plugin?.launched) {
      // no birds left and targets remain
      if (remainingTargets().length > 0) loseLevel();
      else winLevel();
    }
  }

  function winLevel() {
    const leftover = state.birdsLeft.length + (state.currentBird && !state.currentBird.plugin.launched ? 1 : 0);
    state.score += leftover * 10000;
    updateHud();
    const stars = computeStars(state.score, levels[state.levelIndex].par);
    state.bestStars[state.levelIndex] = Math.max(state.bestStars[state.levelIndex] || 0, stars);
    state.gamePhase = "won";
    const hasNext = state.levelIndex < levels.length - 1;
    showOverlay({
      eyebrow: `${stars} sao`,
      title: "Chiến thắng!",
      copy: `Bạn ghi ${state.score.toLocaleString("vi-VN")} điểm ở màn “${levels[state.levelIndex].name}”.`,
      primary: hasNext ? "Level tiếp" : "Chơi lại từ đầu",
      secondary: "Chơi lại màn này",
      onPrimary: () => {
        hideOverlay();
        if (hasNext) startLevel(state.levelIndex + 1);
        else startLevel(0);
      },
      onSecondary: () => {
        hideOverlay();
        startLevel(state.levelIndex);
      },
    });
  }

  function loseLevel() {
    state.gamePhase = "lost";
    showOverlay({
      eyebrow: "Hết chim",
      title: "Thử lại!",
      copy: "Mục tiêu vẫn còn. Kéo mạnh hơn hoặc đổi góc phóng.",
      primary: "Chơi lại",
      secondary: state.levelIndex > 0 ? "Về level trước" : null,
      onPrimary: () => {
        hideOverlay();
        startLevel(state.levelIndex);
      },
      onSecondary: () => {
        hideOverlay();
        startLevel(Math.max(0, state.levelIndex - 1));
      },
    });
  }

  function startLevel(index) {
    state.gamePhase = "playing";
    loadLevel(index);
    hideOverlay();
  }

  // Input
  function onDown(e) {
    if (state.gamePhase !== "playing") return;
    if (!state.currentBird || state.launched) return;
    const p = pointerPos(e);
    const bird = state.currentBird;
    const d = Math.hypot(p.x - bird.position.x, p.y - bird.position.y);
    if (d < bird.plugin.radius + 40) {
      state.dragging = true;
      canvas.classList.add("dragging");
      e.preventDefault();
    }
  }

  function onMove(e) {
    if (!state.dragging || !state.currentBird || state.launched) return;
    const p = clampPull(pointerPos(e));
    // bias pull mostly backward / down
    const clamped = {
      x: Math.min(p.x, SLING.x + 20),
      y: Math.max(Math.min(p.y, SLING.y + 90), SLING.y - 90),
    };
    const finalPos = clampPull(clamped);
    Body.setPosition(state.currentBird, finalPos);
    const pull = Vector.sub(SLING, finalPos);
    const speed = Math.min(Vector.magnitude(pull), MAX_PULL) * LAUNCH_MULT * 1.85;
    const dir = Vector.normalise(pull);
    state.trajectory = predictTrajectory(finalPos, { x: dir.x * speed, y: dir.y * speed });
    e.preventDefault();
  }

  function onUp(e) {
    if (!state.dragging) return;
    state.dragging = false;
    canvas.classList.remove("dragging");
    if (state.currentBird && !state.launched) {
      const pullDist = Vector.magnitude(Vector.sub(SLING, state.currentBird.position));
      if (pullDist > 18) launchBird();
      else {
        Body.setPosition(state.currentBird, SLING);
        state.trajectory = [];
      }
    }
    e.preventDefault();
  }

  canvas.addEventListener("mousedown", onDown);
  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
  canvas.addEventListener("touchstart", onDown, { passive: false });
  window.addEventListener("touchmove", onMove, { passive: false });
  window.addEventListener("touchend", onUp, { passive: false });

  // Drawing
  const ctx = canvas.getContext("2d");

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#6eb8dc");
    g.addColorStop(0.45, "#b7dceb");
    g.addColorStop(0.72, "#efc39a");
    g.addColorStop(1, "#d9a56e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // soft hills
    ctx.fillStyle = "rgba(70, 140, 100, 0.35)";
    ctx.beginPath();
    ctx.moveTo(0, 520);
    ctx.quadraticCurveTo(200, 460, 420, 510);
    ctx.quadraticCurveTo(650, 560, 900, 500);
    ctx.quadraticCurveTo(1100, 460, 1280, 520);
    ctx.lineTo(1280, GROUND_Y);
    ctx.lineTo(0, GROUND_Y);
    ctx.fill();

    ctx.fillStyle = "rgba(55, 120, 85, 0.45)";
    ctx.beginPath();
    ctx.moveTo(0, 560);
    ctx.quadraticCurveTo(300, 510, 560, 555);
    ctx.quadraticCurveTo(820, 600, 1280, 540);
    ctx.lineTo(1280, GROUND_Y);
    ctx.lineTo(0, GROUND_Y);
    ctx.fill();
  }

  function drawGround() {
    ctx.fillStyle = "#5a8f4a";
    ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = "#4a7a3c";
    ctx.fillRect(0, GROUND_Y, W, 12);
    // grass tufts
    ctx.strokeStyle = "rgba(35, 80, 40, 0.45)";
    ctx.lineWidth = 2;
    for (let x = 10; x < W; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y + 2);
      ctx.quadraticCurveTo(x + 3, GROUND_Y - 10, x + 6, GROUND_Y + 2);
      ctx.stroke();
    }
  }

  function drawClouds(t) {
    const clouds = [
      { x: 180 + Math.sin(t * 0.0002) * 20, y: 110, s: 1 },
      { x: 620 + Math.cos(t * 0.00015) * 25, y: 80, s: 1.3 },
      { x: 1050 + Math.sin(t * 0.00018) * 18, y: 140, s: 0.9 },
    ];
    for (const c of clouds) {
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      blob(c.x, c.y, 40 * c.s);
      blob(c.x + 36 * c.s, c.y + 6, 32 * c.s);
      blob(c.x - 34 * c.s, c.y + 8, 28 * c.s);
    }
  }

  function blob(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSlingshot() {
    // posts
    ctx.strokeStyle = "#5c3a22";
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(SLING.x - 28, GROUND_Y);
    ctx.lineTo(SLING.x - 18, SLING.y - 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(SLING.x + 28, GROUND_Y);
    ctx.lineTo(SLING.x + 18, SLING.y - 10);
    ctx.stroke();

    // fork
    ctx.fillStyle = "#7a4c2a";
    ctx.beginPath();
    ctx.roundRect(SLING.x - 34, SLING.y - 18, 20, 36, 6);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(SLING.x + 14, SLING.y - 18, 20, 36, 6);
    ctx.fill();

    const bird = state.currentBird;
    const anchorL = { x: SLING.x - 24, y: SLING.y - 4 };
    const anchorR = { x: SLING.x + 24, y: SLING.y - 4 };
    const hold =
      bird && !state.launched
        ? { x: bird.position.x, y: bird.position.y }
        : { x: SLING.x, y: SLING.y + 8 };

    ctx.strokeStyle = "rgba(40, 30, 25, 0.75)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(anchorL.x, anchorL.y);
    ctx.lineTo(hold.x, hold.y);
    ctx.lineTo(anchorR.x, anchorR.y);
    ctx.stroke();
  }

  function drawTrajectory() {
    if (!state.trajectory.length || state.launched) return;
    ctx.fillStyle = "rgba(26, 36, 51, 0.35)";
    state.trajectory.forEach((p, i) => {
      if (i % 2) return;
      const r = Math.max(1.5, 4 - i * 0.15);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawBlock(body) {
    const p = body.plugin;
    const mat = material[p.material];
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);
    const alpha = Math.max(0.35, p.hp / p.maxHp);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = mat.color;
    ctx.strokeStyle = mat.edge;
    ctx.lineWidth = 3;
    const hw = p.w / 2;
    const hh = p.h / 2;
    roundRectPath(-hw, -hh, p.w, p.h, 6);
    ctx.fill();
    ctx.stroke();
    if (p.material === "glass") {
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(-hw + 4, -hh + 4, p.w * 0.35, p.h * 0.25);
    }
    if (p.material === "wood") {
      ctx.strokeStyle = "rgba(0,0,0,0.12)";
      ctx.beginPath();
      ctx.moveTo(-hw + 8, 0);
      ctx.lineTo(hw - 8, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  function roundRectPath(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawTarget(body) {
    const r = body.plugin.r;
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);
    // body
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 4, 0, 0, r);
    g.addColorStop(0, "#4fd4b8");
    g.addColorStop(1, "#1f9b8a");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    // visor / smart face
    ctx.fillStyle = "rgba(26,36,51,0.75)";
    ctx.beginPath();
    ctx.roundRect(-r * 0.55, -r * 0.25, r * 1.1, r * 0.45, 6);
    ctx.fill();
    ctx.fillStyle = "#7dffce";
    ctx.beginPath();
    ctx.arc(-r * 0.22, -r * 0.02, 4, 0, Math.PI * 2);
    ctx.arc(r * 0.22, -r * 0.02, 4, 0, Math.PI * 2);
    ctx.fill();
    // ears
    ctx.fillStyle = "#178574";
    ctx.beginPath();
    ctx.arc(-r * 0.65, -r * 0.55, 7, 0, Math.PI * 2);
    ctx.arc(r * 0.65, -r * 0.55, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBird(body) {
    const t = birdTypes[body.plugin.type];
    const r = body.plugin.radius;
    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 3, 0, 0, r);
    g.addColorStop(0, t.color[0]);
    g.addColorStop(1, t.color[1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    // smart glasses
    ctx.fillStyle = "rgba(26,36,51,0.7)";
    ctx.fillRect(-r * 0.55, -r * 0.2, r * 1.1, r * 0.38);
    ctx.fillStyle = "rgba(180,230,255,0.85)";
    ctx.fillRect(-r * 0.45, -r * 0.12, r * 0.38, r * 0.22);
    ctx.fillRect(r * 0.07, -r * 0.12, r * 0.38, r * 0.22);
    // beak
    ctx.fillStyle = "#ffc14d";
    ctx.beginPath();
    ctx.moveTo(r * 0.55, 0.05 * r);
    ctx.lineTo(r * 1.05, 0.15 * r);
    ctx.lineTo(r * 0.55, 0.35 * r);
    ctx.closePath();
    ctx.fill();
    // wing hint
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.beginPath();
    ctx.ellipse(-r * 0.15, r * 0.25, r * 0.45, r * 0.28, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / 40);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBrandWatermark() {
    ctx.save();
    ctx.font = "800 64px Syne, sans-serif";
    ctx.fillStyle = "rgba(26,36,51,0.06)";
    ctx.textAlign = "right";
    ctx.fillText("Smart Bird", W - 36, 70);
    ctx.restore();
  }

  let lastTime = performance.now();
  function frame(now) {
    const dt = now - lastTime;
    lastTime = now;

    ctx.save();
    const sx = (Math.random() - 0.5) * state.shake;
    const sy = (Math.random() - 0.5) * state.shake;
    ctx.translate(sx, sy);

    drawSky();
    drawClouds(now);
    drawBrandWatermark();
    drawGround();
    drawSlingshot();
    drawTrajectory();

    for (const b of dynamicBodies) {
      if (!b.plugin) continue;
      if (b.plugin.kind === "block") drawBlock(b);
      else if (b.plugin.kind === "target") drawTarget(b);
      else if (b.plugin.kind === "bird") drawBird(b);
    }

    drawParticles();
    ctx.restore();

    // idle bob for unlaunched bird already handled by static position
    requestAnimationFrame(frame);
  }

  // Boot
  makeGround();
  showOverlay({
    eyebrow: "Physics remix",
    title: "Smart Bird",
    copy: "Kéo chim về phía sau rồi nhả để phóng. Phá trụ gỗ–kính–đá và hạ hết bot heo thông minh.",
    primary: "Chơi ngay",
    secondary: null,
    onPrimary: () => startLevel(0),
  });

  requestAnimationFrame(frame);
})();
