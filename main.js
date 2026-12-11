// ===== 빛을 모으다 · 1단계 =====
// 전체 흐름: config.json 읽기 → 별 위치 계산(layout) → draw()를 1초에 약 60번 반복해서 화면을 새로 그림
// 비유: canvas는 매 순간 지우고 다시 그리는 칠판. "지금 상태"(어떤 별이 켜졌나 등)만 변수에 기억해 두고,
//       draw()가 그 상태를 보고 칠판을 통째로 다시 그린다.

const AUTO = new URLSearchParams(location.search).get('auto') === '1'; // 주소 끝에 ?auto=1이 있으면 자동 재생
const MOOD = { up: -1, mid: 0, down: 1 }; // canvas는 y가 아래로 갈수록 커지므로 '위(up)'가 -1
const LINE = '#8fe3ff';                   // 선 색 (참고 영상의 하늘색 발광선)

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');

let config;          // config.json 내용
let stars = [];      // 별 12개: { x, y, lit(켜졌나), litAt(켜진 시각) }
let segStart = [];   // 선 조각 k(별 k와 k+1 사이)가 그려지기 시작한 시각. 아직이면 null
let dots = [];       // 배경 점. 위치를 0~1 비율로 저장 → 창 크기가 바뀌어도 W, H만 곱하면 됨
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
  document.querySelector('#finale .msg').textContent = config.finalMessage;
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

  showCaption(config.items[i]);
  updateCounter();

  // 12개 다 모이면, 마지막 조각과 자막이 끝난 뒤(2.6초 후) 엔딩 시작
  if (stars.every(st => st.lit)) endingAt = s.litAt + 2600;
}
window.lightStar = lightStar; // 바깥(콘솔, 나중의 Firebase 코드)에서도 부를 수 있게 공개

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

function makeDots() {
  for (let i = 0; i < 420; i++) {
    // 은하수 목표 자리: 왼쪽 아래 → 오른쪽 위 대각선 띠. 띠 중심에 많이, 가장자리로 갈수록 적게(정규분포)
    const along = Math.random(), off = gauss() * 0.07;
    dots.push({
      x: Math.random(), y: Math.random(),                       // 처음 자리
      gx: 0.05 + 0.9 * along + off * 0.6, gy: 0.85 - 0.75 * along + off, // 은하수 자리
      galaxy: Math.random() < 0.75,                             // 4개 중 3개만 은하수로 이동
      size: Math.random() < 0.9 ? 1 : 1.8,
      speed: 0.5 + Math.random() * 2, phase: Math.random() * 7, // 반짝이는 빠르기·시작점을 제각각
    });
  }
}

// ---------- 그리기 (매 프레임) ----------
function draw(now) {
  ctx.clearRect(0, 0, W, H);
  // 엔딩 시작 후 지난 초. 시작 전이면 -1
  const e = endingAt !== null && now > endingAt ? (now - endingAt) / 1000 : -1;
  if (e >= 0) document.body.classList.add('ending'); // CSS: 자막·코드 사라짐
  if (e >= 5) document.body.classList.add('finale'); // CSS: 마지막 메시지 나타남

  drawDots(now, e);
  drawLine(now, e);
  drawStars(now, e);
  requestAnimationFrame(draw); // 다음 프레임에 다시 나를 불러 달라 → 반복
}

function drawDots(now, e) {
  const g = ease(clamp((e - 3.2) / 5)); // 엔딩 3.2초부터 5초 동안 0→1: 점들이 은하수 자리로 모임
  if (g > 0) {
    // 은하수 뒤쪽의 옅은 빛 띠: 원을 기울이고 납작하게 눌러서 그림
    ctx.save();
    ctx.translate(W * 0.5, H * 0.475);
    ctx.rotate(Math.atan2(-0.75 * H, 0.9 * W));
    ctx.scale(1, 0.16);
    const R = Math.hypot(0.9 * W, 0.75 * H) / 2;
    const band = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    band.addColorStop(0, `rgba(150,200,255,${0.24 * g})`);
    band.addColorStop(1, 'rgba(150,200,255,0)');
    ctx.fillStyle = band;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#dff4ff';
  for (const d of dots) {
    const m = d.galaxy ? g : 0;
    const x = (d.x + (d.gx - d.x) * m) * W; // 처음 자리와 은하수 자리 사이를 m만큼 이동
    const y = (d.y + (d.gy - d.y) * m) * H;
    const tw = 0.5 + 0.5 * Math.sin(now / 1000 * d.speed + d.phase); // 사인파로 밝기가 오르내림 = 반짝임
    ctx.globalAlpha = Math.min(1, (0.12 + 0.4 * tw) * (1 + m));
    ctx.fillRect(x, y, d.size, d.size);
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

  // 엔딩 ①: 빛이 2월부터 2027까지 2.4초 동안 한 번 흐른다
  if (e >= 0) {
    const pos = Math.min(e / 2.4, 1) * segStart.length; // 빛의 머리가 지금 몇 번째 조각 어디쯤인지 (예: 3.5 = 4번째 조각 절반)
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
  ctx.font = `300 ${fs}px Paperlogy, sans-serif`;
  ctx.textAlign = 'center';
  stars.forEach((s, i) => {
    const on = s.lit ? ease(clamp((now - s.litAt) / 600)) : 0; // 0.6초에 걸쳐 0→1로 밝아짐
    const tw = 0.5 + 0.5 * Math.sin(now / 600 + i);             // 안 켜진 별도 숨쉬듯 깜빡 → "누를 수 있다" 신호
    // 엔딩 ②: 2027 별이 2.4~3.6초에 크게 한 번 반짝 (sin으로 0→1→0)
    const burst = i === stars.length - 1 && e > 2.4 ? Math.sin(Math.PI * clamp((e - 2.4) / 1.2)) : 0;
    const r = 2.2 + on * 1.8;

    const R = r * 6 + burst * 70; // 빛 무리 반지름
    const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, R);
    glow.addColorStop(0, `rgba(160,230,255,${0.15 + tw * 0.08 + on * 0.4 + burst * 0.5})`);
    glow.addColorStop(1, 'rgba(160,230,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(s.x, s.y, R, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = `rgba(240,252,255,${0.4 + tw * 0.15 + on * 0.45})`; // 별 알맹이
    ctx.beginPath(); ctx.arc(s.x, s.y, r + burst * 4, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = `rgba(200,228,240,${0.25 + on * 0.5})`; // 달 라벨
    ctx.fillText(config.items[i].month, s.x, s.y + r + fs * 1.6);
  });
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

start();
