const canvas = document.getElementById("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b3b24);
scene.fog = new THREE.FogExp2(0x1b3b24, 0.006);

const camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, 0.1, 220);
camera.position.set(0, 12.5, 22);
camera.lookAt(0, 1.2, -3);

// Lighting
scene.add(new THREE.HemisphereLight(0xdff6ff, 0x1f4d2b, 0.95));
const sun = new THREE.DirectionalLight(0xfff4d6, 2.2);
sun.position.set(16, 28, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);

// Procedural Grass & Pitch Canvas Texture
function makeFieldTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const ctx = c.getContext("2d");
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 ? "#2f7d32" : "#266b2a";
    ctx.fillRect(0, i * 64, 1024, 64);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(512, 512, 270, 0, Math.PI * 2); ctx.stroke();
  return new THREE.CanvasTexture(c);
}

const outfield = new THREE.Mesh(
  new THREE.CircleGeometry(46, 64),
  new THREE.MeshStandardMaterial({ map: makeFieldTexture(), roughness: 0.85 })
);
outfield.rotation.x = -Math.PI / 2;
outfield.receiveShadow = true;
scene.add(outfield);

const pitch = new THREE.Mesh(
  new THREE.BoxGeometry(3.2, 0.06, 20.5),
  new THREE.MeshStandardMaterial({ color: 0xc8a97e, roughness: 0.92 })
);
pitch.position.set(0, 0.02, 0);
pitch.receiveShadow = true;
scene.add(pitch);

// LED Stumps + Glowing Bails
const ledMat = new THREE.MeshStandardMaterial({
  color: 0x1e293b, emissive: 0x00e5ff, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.6
});
const stumps = [];
function createStumps(zPos) {
  const g = new THREE.Group();
  [-0.14, 0, 0.14].forEach((x) => {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 12), ledMat.clone());
    s.position.set(x, 0.36, 0);
    s.castShadow = true;
    g.add(s);
    stumps.push(s);
  });
  const bail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.04), ledMat.clone());
  bail.position.set(0, 0.73, 0);
  g.add(bail);
  stumps.push(bail);
  g.position.set(0, 0, zPos);
  scene.add(g);
}
createStumps(-9.2);
createStumps(9.2);

function triggerLedFlash(colorHex = 0xff1744) {
  stumps.forEach((m) => {
    m.material.emissive.setHex(colorHex);
    m.material.emissiveIntensity = 3.2;
  });
  setTimeout(() => {
    stumps.forEach((m) => {
      m.material.emissive.setHex(0x00e5ff);
      m.material.emissiveIntensity = 0.25;
    });
  }, 900);
}

// Ball
const ball = new THREE.Mesh(
  new THREE.SphereGeometry(0.11, 20, 20),
  new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 })
);
ball.castShadow = true;
scene.add(ball);

// Game State & HUD
let runs = 0, wkts = 0, balls = 0, state = "IDLE";
let ballVel = new THREE.Vector3(), pitchTarget = new THREE.Vector3(0, 0.05, 5.5);
const scoreEl = document.getElementById("sb-score");
const oversEl = document.getElementById("sb-overs");
const speedEl = document.getElementById("sb-speed");
const ballsEl = document.getElementById("sb-balls");
const toastEl = document.getElementById("toast-msg");
const timingEl = document.getElementById("timing-fill");

function pushBallLog(label) {
  const d = document.createElement("div");
  d.className = "sb-ball";
  d.textContent = label;
  ballsEl.appendChild(d);
  if (ballsEl.children.length > 6) ballsEl.removeChild(ballsEl.firstChild);
}

function resetBall() {
  state = "IDLE";
  ball.position.set(pitchTarget.x * 0.4, 2.2, -9.8);
  ballVel.set(0, 0, 0);
}
resetBall();

// Pitch Pad Bowling Aim
const pitchPad = document.getElementById("pitch-pad");
const pitchMarker = document.getElementById("pitch-marker");
pitchPad.addEventListener("pointermove", (e) => {
  if (e.buttons === 0 && e.pointerType === "mouse") return;
  const r = pitchPad.getBoundingClientRect();
  const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
  const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
  pitchMarker.style.transform = `translate(${nx * 36}px, ${ny * 36}px)`;
  pitchTarget.set(nx * 1.3, 0.05, 3 + (ny + 1) * 3.2);
});

document.getElementById("bowl-btn").addEventListener("click", () => {
  if (state !== "IDLE") return;
  state = "BOWLING";
  const speed = 22 + Math.random() * 6;
  const dir = pitchTarget.clone().sub(ball.position).normalize().multiplyScalar(speed);
  ballVel.copy(dir);
  speedEl.textContent = `${Math.round(speed * 5.2)} KPH`;
  toastEl.textContent = "SWIPE NOW!";
});

// Swipe-to-Shot Controls (No shot buttons)
let swipeStart = null;
const indicator = document.getElementById("swipe-indicator");
canvas.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".pitch-pad, .bowl-btn, .scoreboard")) return;
  swipeStart = { x: e.clientX, y: e.clientY, t: performance.now() };
  indicator.style.display = "block";
  indicator.style.left = `${e.clientX}px`;
  indicator.style.top = `${e.clientY}px`;
});

canvas.addEventListener("pointerup", (e) => {
  if (!swipeStart) return;
  indicator.style.display = "none";
  const dx = e.clientX - swipeStart.x;
  const dy = e.clientY - swipeStart.y;
  const dt = Math.max(60, performance.now() - swipeStart.t);
  swipeStart = null;

  if (state !== "BOWLING" || Math.hypot(dx, dy) < 24) return;
  if (ball.position.z > 5.2 && ball.position.z < 10.2) {
    const power = Math.min(34, Math.max(14, (Math.hypot(dx, dy) / dt) * 18));
    const loft = dy < -35 ? 11.5 : 4.2;
    ballVel.set((dx / 120) * 16, loft, -power);
    state = "HIT";
    const timingPct = Math.max(15, Math.min(100, 100 - Math.abs(ball.position.z - 8.4) * 28));
    timingEl.style.width = `${timingPct}%`;
    toastEl.textContent = loft > 8 ? "LOFTED SHOT!" : "CRISP DRIVE!";
  }
});

// Loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.033);

  if (state === "BOWLING" || state === "HIT") {
    ballVel.y -= 9.81 * dt;
    ball.position.addScaledVector(ballVel, dt);
    if (ball.position.y <= 0.11) {
      ball.position.y = 0.11;
      ballVel.y = Math.abs(ballVel.y) * 0.62;
    }

    // Stump hit check -> LED flash
    if (Math.abs(ball.position.z - 9.2) < 0.35 && Math.abs(ball.position.x) < 0.45 && ball.position.y < 0.8) {
      wkts++; balls++;
      triggerLedFlash(0xff1744);
      pushBallLog("W");
      toastEl.textContent = "CLEAN BOWLED! LED FLASH";
      resetBall();
    } else if (ball.position.length() > 38) {
      const isSix = ball.position.y > 2.2;
      const r = state === "HIT" ? (isSix ? 6 : 4) : 0;
      runs += r; balls++;
      if (r === 6) triggerLedFlash(0x00ff88);
      pushBallLog(r ? String(r) : ".");
      toastEl.textContent = r === 6 ? "SIX!" : r === 4 ? "FOUR!" : "DOT BALL";
      resetBall();
    }
  }

  scoreEl.textContent = `${runs}-${wkts}`;
  oversEl.textContent = `${Math.floor(balls / 6)}.${balls % 6}`;
  renderer.render(scene, camera);
}
animate();

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

