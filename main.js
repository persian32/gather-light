// ===== 빛을 모으다 · 1단계 =====
// 전체 흐름: config.json 읽기 → 별 위치 계산(layout) → draw()를 1초에 약 60번 반복해서 화면을 새로 그림
// 비유: canvas는 매 순간 지우고 다시 그리는 칠판. "지금 상태"(어떤 별이 켜졌나 등)만 변수에 기억해 두고,
//       draw()가 그 상태를 보고 칠판을 통째로 다시 그린다.
//
// 엔딩 시간표 (e = 엔딩 시작 후 지난 초)
//   0~3초   빛이 선을 따라 흐르고, 지나가는 별마다 차례로 번쩍
//   3~4초   2027 별 폭발 + 화면 번쩍 + 빛의 고리가 화면 끝까지 퍼짐
//   3~10초  고리가 지나간 자리에서 빛 알갱이가 나타나 소용돌이치며 은하수로 모임 (자동 재생: 코드 글자도 합류)
//   9초~    마지막 메시지 타이핑, 은하수 천천히 회전, 가끔 별똥별

const AUTO = new URLSearchParams(location.search).get('auto') === '1'; // 주소 끝에 ?auto=1이 있으면 자동 재생
const MOOD = { up: -1, mid: 0, down: 1 }; // canvas는 y가 아래로 갈수록 커지므로 '위(up)'가 -1
const LINE = '#8fe3ff';                   // 선 색 (참고 영상의 하늘색 발광선)
const FLOW = 3;                           // 엔딩 ①: 빛이 선 전체를 흐르는 시간(초)

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');

let config;          // config.json 내용
let stars = [];      // 별 12개: { x, y, lit(켜졌나), litAt(켜진 시각) }
let segStart = [];   // 선 조각 k(별 k와 k+1 사이)가 그려지기 시작한 시각. 아직이면 null
let dots = [];       // 배경 점. 위치를 0~1 비율로 저장 → 창 크기가 바뀌어도 W, H만 곱하면 됨
let galaxy = [];     // 엔딩에서 은하수를 이룰 빛 알갱이 (자동 재생이면 코드 글자도 포함)
let sparks = [];     // 별을 켤 때마다 흩어져 남는 빛 가루
let meteor = null;   // 지금 지나가는 별똥별 (없으면 null)
let W = 0, H = 0;    // 무대 크기(CSS 픽셀)
let endingAt = null; // 엔딩이 시작되는 시각
let captionTimer;

// ---------- 시작 ----------
async function start() {
  // fetch는 파일을 "주문"하고, await는 배달될 때까지 기다린다.
  // 그래서 파일을 더블클릭(file://)으로 열면 안 되고 로컬 서버가 필요하다.
  config = await (await fetch('config.json')).json();

  document.body.classList.toggle('auto', AUTO); // CSS가 .auto를 보고 9:16 틀·코드 영역을 켠다
  document.getElementById('title').textContent = config.title;
  document.getElementById('fromto').textContent = `${config.from} → ${config.to}`;
  document.querySelector('#finale .from').textContent = config.from;

  stars = config.items.map(() => ({ x: 0, y: 0, lit: false, litAt: 0 }));
  segStart = new Array(stars.length - 1).fill(null);
  makeDots();
  resize();
  updateCounter();

  window.addEventListener('resize', resize);       // 창 크기·화면 방향이 바뀌면 다시 배치
  canvas.addEventListener('pointerdown', onPointer); // pointerdown = 마우스 클릭과 손가락 터치를 한 번에 처리
  if (AUTO) startAuto();
  requestAnimationFrame(draw);
}

// ---------- ★ 별을 켜는 유일한 입구 ----------
// 클릭·자동 재생·(나중에) Firebase 모두 이 함수만 부른다.
// 한 곳에 모아 두면 "별이 켜질 때 할 일"을 바꿀 때 여기 한 군데만 고치면 된다.
function lightStar(i) {
  const s = stars[i];
  if (!s || s.lit) return; // 없는 번호거나 이미 켜졌으면 무시 → 서버가 같은 신호를 두 번 보내도 안전
  s.lit = true;
  s.litAt = performance.now();

  // 퍼즐 조각: 이웃 달이 이미 켜져 있으면 그 사이 선을 그리기 시작
  if (stars[i - 1]?.lit) segStart[i - 1] = s.litAt;
  if (stars[i + 1]?.lit) segStart[i] = s.litAt;

  addSparks(i, 50); // 빛 가루가 흩어져 하늘에 남는다 → 모을수록 하늘이 차오름
  showCaption(config.items[i]);
  updateCounter();

  // 12개 다 모이면, 마지막 조각과 자막이 끝난 뒤(2.6초 후) 엔딩 시작
  if (stars.every(st => st.lit)) endingAt = s.litAt + 2600;
}
window.lightStar = lightStar; // 바깥(콘솔, 나중의 Firebase 코드)에서도 부를 수 있게 공개

// 별 i 주변에 빛 가루 count개를 뿌린다.
// 위치를 "별로부터 얼마나 떨어졌나"로 저장 → 창 크기가 바뀌어 별이 움직여도 가루가 따라간다.
// (학급 버전에서 학생 답변 하나마다 이 함수를 부르면 "쓸수록 빛이 풍성해지는" 효과가 된다)
function addSparks(i, count) {
  for (let j = 0; j < count; j++) {
    sparks.push({
      star: i, born: performance.now(),
      angle: Math.random() * Math.PI * 2,
      dist: 0.02 + Math.random() * Math.random() * 0.16, // 곱하기 두 번 → 별 가까이에 많이, 멀리는 드물게
      size: Math.random() < 0.7 ? 1.2 : 2.2,
      speed: 0.5 + Math.random() * 2, phase: Math.random() * 7,
    });
  }
}

function showCaption(item) {
  const el = document.getElementById('caption');
  el.querySelector('.event').textContent = `${item.month} · ${item.event}`;
  el.querySelector('.note').textContent = item.note;
  el.classList.add('show');
  clearTimeout(captionTimer); // 연달아 누르면 이전 "사라지기 예약"을 취소하고 새로 예약
  captionTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

function updateCounter() {
  const n = stars.filter(s => s.lit).length;
  document.getElementById('counter').textContent = `모은 빛 ${n}/${stars.length}`;
}

// ---------- 입력 ----------
function onPointer(e) {
  if (AUTO) return; // 자동 재생 중에는 손으로 못 켜게
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  // 가장 가까운 별을 찾아서, 손가락 크기(30px) 안이면 켠다. 별 점이 작아서 정확히 누르기 어렵기 때문
  let best = -1, bestDist = 30;
  stars.forEach((s, i) => {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestDist) { best = i; bestDist = d; }
  });
  if (best >= 0) lightStar(best);
}

// ---------- 자동 재생 ----------
function startAuto() {
  loadCode();
  // 2월부터 3초 간격으로 차례로 켠다. 직접 켜지 않고 lightStar를 부르므로 클릭과 똑같이 동작
  stars.forEach((_, i) => setTimeout(() => lightStar(i), 1500 + i * 3000));
}

async function loadCode() {
  const text = await (await fetch('main.js')).text(); // 지금 이 파일 자신을 읽어 온다
  const pre = document.getElementById('code');
  pre.textContent = text + text; // 두 번 이어 붙여야 끝→처음이 끊김 없이 돈다 (CSS의 -50%와 짝)
  pre.style.animationDuration = text.split('\n').length * 0.3 + 's'; // 줄 수에 비례해 속도 일정하게

  // 엔딩 때 은하수로 날아갈 코드 글자 350개: 코드 영역(아래 25%)에서 출발한다
  const chars = text.replace(/\s/g, ''); // 공백을 뺀 글자만
  for (let i = 0; i < 350; i++) {
    galaxy.push({
      ...galaxySpot(),
      sx: 0.05 + Math.random() * 0.9, sy: 0.77 + Math.random() * 0.2,
      ch: chars[Math.floor(Math.random() * chars.length)],
      appear: 3.4 + Math.random() * 0.8, // 코드 영역이 사라지는 순간(CSS)과 맞춰 나타남
    });
  }
}

// ---------- 배치 ----------
function resize() {
  const r = canvas.getBoundingClientRect();
  W = r.width; H = r.height;
  // 레티나 화면은 1 CSS픽셀 = 실제 픽셀 2~3개. 실제 픽셀 수만큼 canvas를 키워야 흐리지 않다
  const dpr = window.devicePixelRatio || 1;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); // 그 뒤로는 CSS픽셀 단위로 그리면 알아서 확대됨
  layout();
}

function layout() {
  const n = stars.length;
  // 별이 놓일 세로 범위: 자동 재생은 아래에 자막·코드 자리를 비워야 해서 더 위쪽에 모은다
  const top = H * (AUTO ? 0.19 : 0.22);
  const bottom = H * (AUTO ? 0.56 : W < H ? 0.66 : 0.6);

  if (W < H) {
    // 세로 화면: 4개씩 3줄 '뱀 모양'. 짝수 줄은 왼→오, 홀수 줄은 오→왼으로 이어 지그재그로 내려간다
    // 12개를 한 줄로 세우면 폰에선 간격이 너무 좁아서 이렇게 접는다
    const cols = 4, rows = Math.ceil(n / cols);
    const left = W * 0.15, right = W * 0.85; // 줄 끝에서 선이 바깥으로 돌아 나갈 여백
    const rowH = (bottom - top) / rows;
    stars.forEach((s, i) => {
      const row = Math.floor(i / cols);
      let col = i % cols;
      if (row % 2 === 1) col = cols - 1 - col;
      s.x = left + (right - left) * col / (cols - 1);
      s.y = top + rowH * (row + 0.5) + MOOD[config.items[i].mood] * rowH * 0.25; // 기분은 줄 안에서 위아래로
    });
  } else {
    // 가로 화면: 한 줄. x = 달 순서, y = 기분
    const left = W * 0.08, right = W * 0.92, mid = (top + bottom) / 2;
    stars.forEach((s, i) => {
      s.x = left + (right - left) * i / (n - 1);
      s.y = mid + MOOD[config.items[i].mood] * (bottom - top) * 0.35;
    });
  }
}

// 은하수 안의 자리 하나: 왼쪽 아래 → 오른쪽 위 대각선 띠. 띠 중심에 많이, 가장자리로 갈수록 적게(정규분포)
function galaxySpot() {
  const along = Math.random(), off = gauss() * 0.06;
  return { gx: 0.05 + 0.9 * along + off * 0.6, gy: 0.85 - 0.75 * along + off };
}

function makeDots() {
  const twinkle = () => ({ size: Math.random() < 0.9 ? 1 : 1.8, speed: 0.5 + Math.random() * 2, phase: Math.random() * 7 });
  // 배경 점 420개: 처음부터 있는 밤하늘
  for (let i = 0; i < 420; i++) dots.push({ x: Math.random(), y: Math.random(), ...twinkle() });
  // 은하수 알갱이 1400개: 엔딩 전에는 안 보이다가, 빛의 고리가 지나가면 나타난다
  for (let i = 0; i < 1400; i++) galaxy.push({ sx: Math.random(), sy: Math.random(), ...galaxySpot(), ...twinkle() });
}

// ---------- 그리기 (매 프레임) ----------
function draw(now) {
  ctx.clearRect(0, 0, W, H);
  // 엔딩 시작 후 지난 초. 시작 전이면 -1
  const e = endingAt !== null && now > endingAt ? (now - endingAt) / 1000 : -1;
  if (e >= 0) document.body.classList.add('ending'); // CSS: 자막 사라짐, 3.4초 뒤 코드 영역 사라짐
  if (e >= 9) typeFinale(e - 9);

  drawDots(now, e);
  drawGalaxy(now, e);
  drawSparks(now);
  drawLine(now, e);
  drawStars(now, e);
  drawMeteor(now, e);

  // 2027 폭발 순간 화면 전체가 0.8초 동안 하얗게 번쩍
  if (e > FLOW && e < FLOW + 0.8) {
    ctx.fillStyle = `rgba(220,245,255,${0.3 * (1 - (e - FLOW) / 0.8)})`;
    ctx.fillRect(0, 0, W, H);
  }
  requestAnimationFrame(draw); // 다음 프레임에 다시 나를 불러 달라 → 반복
}

function drawDots(now, e) {
  const lit = stars.filter(s => s.lit).length;
  const boost = 0.7 + 0.6 * lit / stars.length;       // 모은 별이 많을수록 배경도 밝아짐
  const fade = 1 - 0.4 * ease(clamp((e - 5) / 4));    // 은하수가 생기면 배경은 살짝 물러남
  ctx.fillStyle = '#dff4ff';
  for (const d of dots) {
    const tw = 0.5 + 0.5 * Math.sin(now / 1000 * d.speed + d.phase); // 사인파로 밝기가 오르내림 = 반짝임
    ctx.globalAlpha = Math.min(1, (0.12 + 0.4 * tw) * boost * fade);
    ctx.fillRect(d.x * W, d.y * H, d.size, d.size);
  }
  ctx.globalAlpha = 1;
}

function drawSparks(now) {
  ctx.fillStyle = '#e6f8ff';
  const unit = Math.min(W, H);
  for (const p of sparks) {
    const s = stars[p.star];
    const age = (now - p.born) / 1000;
    const out = ease(clamp(age / 1.8)); // 1.8초 동안 밖으로 퍼진 뒤 멈춤
    const drift = Math.sin(now / 2000 + p.phase) * 3; // 멈춘 뒤에도 살짝 떠다님
    const x = s.x + Math.cos(p.angle) * (p.dist * unit * out + drift);
    const y = s.y + Math.sin(p.angle) * (p.dist * unit * out + drift);
    const tw = 0.5 + 0.5 * Math.sin(now / 1000 * p.speed + p.phase);
    const flash = Math.max(0, 1 - age / 0.6); // 갓 생겼을 때 0.6초 동안 더 밝음
    ctx.globalAlpha = Math.min(1, 0.2 + 0.45 * tw + flash);
    ctx.fillRect(x, y, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawGalaxy(now, e) {
  if (e < FLOW) return;
  const last = stars[stars.length - 1];
  const cx = W * 0.5, cy = H * 0.475;           // 은하수 중심
  const ringSpeed = Math.hypot(W, H) / 2.5;     // 빛의 고리가 2.5초 만에 화면 끝까지 퍼지는 속도(px/초)
  const spin = Math.max(0, e - 4) * 0.012;      // 다 모인 뒤 은하수 전체가 아주 천천히 회전

  // 빛의 고리: 2027 별에서 화면 끝까지 퍼짐
  const ringR = (e - FLOW) * ringSpeed;
  const ringA = 0.6 * (1 - clamp((e - FLOW) / 3));
  if (ringA > 0) {
    ctx.strokeStyle = `rgba(200,240,255,${ringA})`;
    ctx.lineWidth = 2;
    ctx.shadowColor = LINE; ctx.shadowBlur = 20;
    ctx.beginPath(); ctx.arc(last.x, last.y, ringR, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // 은하수 뒤쪽의 옅은 빛 띠: 원을 기울이고 납작하게 눌러서 그림
  const g = ease(clamp((e - 5) / 5));
  if (g > 0) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(-0.75 * H, 0.9 * W) + spin);
    ctx.scale(1, 0.18);
    const R = Math.hypot(0.9 * W, 0.75 * H) / 2;
    const band = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    band.addColorStop(0, `rgba(170,210,255,${0.3 * g})`);
    band.addColorStop(0.4, `rgba(130,180,255,${0.12 * g})`);
    band.addColorStop(1, 'rgba(130,180,255,0)');
    ctx.fillStyle = band;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  ctx.font = `${Math.max(8, Math.min(W, H) * 0.02)}px ui-monospace, Menlo, monospace`;
  for (const p of galaxy) {
    const sx = p.sx * W, sy = p.sy * H;
    // 언제 나타나나: 코드 글자는 정해진 시각, 나머지는 고리가 자기 자리에 닿는 순간
    const appear = p.ch ? p.appear : FLOW + Math.hypot(sx - last.x, sy - last.y) / ringSpeed;
    const t = e - appear;
    if (t < 0) continue;
    const m = ease(clamp(t / 4.5)); // 4.5초에 걸쳐 은하수 자리로 이동 (0=출발, 1=도착)

    const [tx, ty] = rotate(p.gx * W - cx, p.gy * H - cy, spin); // 도착할 자리(회전 반영)
    // 출발점→도착점 직선 위의 위치를, 은하수 중심 기준으로 돌려서 소용돌이를 만든다.
    // sin(π·m)은 출발(0)과 도착(1)에서 0, 중간에서 최대 → 가는 도중에만 휘감기듯 돈다
    const [x, y] = rotate(sx - cx + (tx - sx + cx) * m, sy - cy + (ty - sy + cy) * m, Math.sin(Math.PI * m) * 1.3);

    const tw = 0.5 + 0.5 * Math.sin(now / 1000 * (p.speed || 1.5) + (p.phase || 0));
    const fadeIn = clamp(t / 0.4);
    if (p.ch) {
      ctx.fillStyle = '#9fd8e6';
      ctx.globalAlpha = fadeIn * (0.3 + 0.4 * m) * (0.6 + 0.4 * tw);
      ctx.fillText(p.ch, cx + x, cy + y);
    } else {
      ctx.fillStyle = '#e6f4ff';
      ctx.globalAlpha = fadeIn * (0.25 + 0.6 * tw);
      ctx.fillRect(cx + x, cy + y, p.size, p.size);
    }
  }
  ctx.globalAlpha = 1;
}

function drawLine(now, e) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.6;
  ctx.shadowColor = LINE;
  ctx.shadowBlur = 8; // shadowBlur로 선 주위에 번지는 빛을 만든다
  segStart.forEach((st, k) => {
    if (st === null) return;
    strokeCurve(k, 0, ease(clamp((now - st) / 900))); // 0.9초 동안 왼쪽 별→오른쪽 별로 뻗어 나감
  });

  // 엔딩 ①: 빛이 2월부터 2027까지 FLOW초 동안 한 번 흐른다
  if (e >= 0) {
    const pos = Math.min(e / FLOW, 1) * segStart.length; // 빛의 머리가 지금 몇 번째 조각 어디쯤인지 (예: 3.5 = 4번째 조각 절반)
    ctx.strokeStyle = '#e8fbff';
    ctx.lineWidth = 2.4;
    ctx.shadowBlur = 16;
    for (let k = 0; k < segStart.length; k++) {
      const t = clamp(pos - k);
      if (t > 0) strokeCurve(k, 0, t);
    }
    if (pos < segStart.length) { // 흐르는 빛의 머리
      const k = Math.floor(pos), p = bezier(curve(k), pos - k);
      ctx.fillStyle = '#fff';
      ctx.shadowBlur = 25;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.shadowBlur = 0;
}

function drawStars(now, e) {
  const fs = Math.max(10, Math.min(W, H) * 0.028);
  const n = stars.length;
  ctx.font = `300 ${fs}px Paperlogy, sans-serif`;
  ctx.textAlign = 'center';
  stars.forEach((s, i) => {
    const on = s.lit ? ease(clamp((now - s.litAt) / 600)) : 0; // 0.6초에 걸쳐 0→1로 밝아짐
    const tw = 0.5 + 0.5 * Math.sin(now / 600 + i);             // 안 켜진 별도 숨쉬듯 깜빡 → "누를 수 있다" 신호
    // 엔딩 ①: 흐르는 빛이 이 별에 닿은 뒤 지난 초 → 0.8초 동안 번쩍 + 고리
    const hit = e - FLOW * i / (n - 1);
    const flash = i < n - 1 && hit > 0 && hit < 0.8 ? 1 - hit / 0.8 : 0;
    // 엔딩 ②: 2027 별이 크게 한 번 폭발 (sin으로 0→1→0)
    const burst = i === n - 1 && e > FLOW ? Math.sin(Math.PI * clamp((e - FLOW) / 1.2)) : 0;
    const r = 2.2 + on * 1.8 + flash * 2;

    if (flash > 0) { // 번쩍일 때 퍼지는 작은 고리
      ctx.strokeStyle = `rgba(200,240,255,${flash * 0.8})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(s.x, s.y, 6 + (1 - flash) * 40, 0, Math.PI * 2); ctx.stroke();
    }

    const R = r * 6 + burst * 110 + flash * 20; // 빛 무리 반지름
    const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, R);
    glow.addColorStop(0, `rgba(160,230,255,${Math.min(1, 0.15 + tw * 0.08 + on * 0.4 + burst * 0.6 + flash * 0.4)})`);
    glow.addColorStop(1, 'rgba(160,230,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(s.x, s.y, R, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = `rgba(240,252,255,${Math.min(1, 0.4 + tw * 0.15 + on * 0.45)})`; // 별 알맹이
    ctx.beginPath(); ctx.arc(s.x, s.y, r + burst * 6, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = `rgba(200,228,240,${0.25 + on * 0.5})`; // 달 라벨
    ctx.fillText(config.items[i].month, s.x, s.y + r + fs * 1.6);
  });
}

// 엔딩 ④: 가끔 지나가는 별똥별
function drawMeteor(now, e) {
  if (e < 10) return;
  if (!meteor && Math.random() < 0.006) meteor = { x: W * (0.3 + Math.random() * 0.7), y: H * Math.random() * 0.4, born: now };
  if (!meteor) return;
  const t = (now - meteor.born) / 900;
  if (t > 1) { meteor = null; return; }
  const len = Math.min(W, H) * 0.3;
  const hx = meteor.x - len * 1.5 * t, hy = meteor.y + len * 1.1 * t; // 왼쪽 아래로 이동하는 머리
  const tail = ctx.createLinearGradient(hx, hy, hx + len * 0.5, hy - len * 0.37);
  tail.addColorStop(0, `rgba(255,255,255,${Math.sin(Math.PI * t)})`);
  tail.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.strokeStyle = tail;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + len * 0.5, hy - len * 0.37); ctx.stroke();
}

// 엔딩 ③: 마지막 메시지를 한 글자씩 (1초에 12글자)
function typeFinale(t) {
  document.body.classList.add('finale');
  const msg = config.finalMessage;
  const n = Math.min(msg.length, Math.floor(t * 12));
  const el = document.querySelector('#finale .msg');
  if (el.textContent.length !== n) el.textContent = msg.slice(0, n); // 바뀔 때만 고쳐 씀
  if (n === msg.length) document.body.classList.add('typed');        // CSS: 보내는 사람 이름 나타남
}

// ---------- 곡선 도구 ----------
// 별 k → k+1 곡선의 조절점: 앞뒤 별까지 보고 방향을 정하는 Catmull-Rom 방식.
// 그냥 직선으로 이으면 별에서 각지게 꺾이는데, 이렇게 하면 별을 지날 때 매끈하게 이어진다.
function curve(k) {
  const p0 = stars[Math.max(k - 1, 0)], p1 = stars[k], p2 = stars[k + 1], p3 = stars[Math.min(k + 2, stars.length - 1)];
  return [
    p1,
    { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
    { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
    p2,
  ];
}

// 3차 베지어 곡선 위에서 t(0~1) 지점의 좌표
function bezier([a, b, c, d], t) {
  const u = 1 - t;
  return {
    x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
    y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
  };
}

// 곡선의 0~to 구간만 그린다. 점 24개로 잘게 나눠 이으면, to를 키울수록 선이 뻗어 나가는 것처럼 보인다
function strokeCurve(k, from, to) {
  const c = curve(k), N = 24;
  ctx.beginPath();
  for (let j = 0; j <= N; j++) {
    const p = bezier(c, from + (to - from) * j / N);
    if (j === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

// ---------- 작은 계산 도구 ----------
function clamp(v) { return Math.min(1, Math.max(0, v)); } // 0~1 밖으로 못 나가게
function ease(t) { return t * t * (3 - 2 * t); }          // 처음과 끝을 부드럽게(천천히 출발, 천천히 멈춤)
function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()); } // 종 모양 분포 난수
function rotate(x, y, a) { return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; } // (0,0) 기준으로 a라디안 회전

start();
