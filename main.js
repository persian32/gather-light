// ===== 빛을 모으다 · 1단계 =====
// 전체 흐름: config.json 읽기 → 별 위치 계산(layout) → draw()를 1초에 약 60번 반복해서 화면을 새로 그림
// 비유: canvas는 매 순간 지우고 다시 그리는 칠판. "지금 상태"(어떤 별이 켜졌나 등)만 변수에 기억해 두고,
//       draw()가 그 상태를 보고 칠판을 통째로 다시 그린다.
//
// 엔딩 시간표 (e = 엔딩 시작 후 지난 초) — 메시지: "1년의 선이 2027이 된다"
//   0~1.5초    별들이 '2027' 글씨 자리로 미끄러져 모이고, 1년의 선과 달 라벨은 희미해짐
//   1.8~5.8초  빛이 펜으로 '2', '0', '2', '7'을 차례로 쓰고, 펜이 지나가는 별마다 번쩍 → 0.6초 멈춤
//   6.4초      2027 별 폭발 + 화면 번쩍 + 빛의 고리. 빛 하나가 위쪽 '2학년'의 '2'로 날아감
//   7.2초      빛이 '2'에 부딪혀 '2'가 가루로 부서지고, 그 자리에 하늘색 '3'이 나타남
//   6.4~13초   고리가 지나간 자리에서 빛 알갱이가 소용돌이치며 은하수로 (자동 재생: 코드 글자도 합류),
//              config.names가 있으면 이름 파편이 날아와 은하수 안에서 맞춰짐(공개판은 비어 있어 건너뜀)
//   12.4초~    마지막 메시지 타이핑, 은하수 천천히 회전, 가끔 별똥별

const AUTO = new URLSearchParams(location.search).get('auto') === '1'; // 주소 끝에 ?auto=1이 있으면 자동 재생
const MOOD = { up: -1, mid: 0, down: 1 }; // canvas는 y가 아래로 갈수록 커지므로 '위(up)'가 -1
const LINE = '#8fe3ff';                   // 선 색 (참고 영상의 하늘색 발광선)
const STEP = 1800;                        // 자동 재생: 다음 달로 넘어가는 간격(ms). 전광판 영상 길이를 조절하는 손잡이
const GATHER = 1.5;   // 그래프 → '2027' 자리로 모이는 데 걸리는 시간(초)
const FLOW_AT = 1.8;  // 펜(빛)이 쓰기 시작하는 시각
const FLOW = 4;       // '2027' 네 글자를 다 쓰는 데 걸리는 시간
const BOOM = 6.4;     // 2027 별 폭발 시각 (다 쓰고 0.6초 멈춘 뒤)
const FLY = 0.8;      // 폭발한 2027 별에서 위쪽 '2'까지 빛이 날아가는 시간(초)

// 글씨 '2027'의 숫자 모양: 숫자 하나 = 높이 1, 폭 0.6 상자. 펜으로 쓰는 순서대로 점을 찍어 두고,
// 그 점들을 매끈한 곡선으로 이어서 쓴다 (y는 아래로 갈수록 커짐)
const GLYPHS = {
  '2': [[.02,.25],[.15,.05],[.33,0],[.5,.06],[.58,.24],[.5,.45],[.3,.68],[.02,1],[.32,1],[.62,1]],
  '0': [[.3,0],[.08,.15],[0,.5],[.08,.85],[.3,1],[.52,.85],[.6,.5],[.52,.15],[.3,0]],
  '7': [[0,0],[.3,0],[.6,0],[.42,.35],[.28,.68],[.2,1]],
};

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');

let config;          // config.json 내용
let stars = [];      // 별 12개: { x, y, lit(켜졌나), litAt(켜진 시각) }
let segStart = [];   // 선 조각 k(별 k와 k+1 사이)가 그려지기 시작한 시각. 아직이면 null
let dots = [];       // 배경 점. 위치를 0~1 비율로 저장 → 창 크기가 바뀌어도 W, H만 곱하면 됨
let galaxy = [];     // 엔딩에서 은하수를 이룰 빛 알갱이 (자동 재생이면 코드 글자도 포함)
let sparks = [];     // 별을 켤 때마다 흩어져 남는 빛 가루
let names = [];      // config.names(지금은 비어 있음)의 낱글자 파편: 날아와서 은하수 안에서 이름으로 맞춰짐
let shards = [];     // '2'가 부서질 때 흩어지는 가루
let gradeHit = false; // 날아간 빛이 '2'에 닿아 '3'으로 바뀌었나
let meteor = null;   // 지금 지나가는 별똥별 (없으면 null)
let W = 0, H = 0;    // 무대 크기(CSS 픽셀)
let endingAt = null; // 엔딩이 시작되는 시각
let gathered = 0;    // '2027' 자리로 모인 정도(0~1). 1년의 선·달 라벨을 흐리게 할 때 씀
let writing = [];    // 글씨 '2027'의 획 4개 (숫자 하나 = 획 하나). 각 획: { pts(잘게 나눈 점들), cum(누적 길이), len }
let writingLen = 0;  // 획 4개 길이의 합
let captionTimer;

// ---------- 시작 ----------
async function start() {
  // fetch는 파일을 "주문"하고, await는 배달될 때까지 기다린다.
  // 그래서 파일을 더블클릭(file://)으로 열면 안 되고 로컬 서버가 필요하다.
  // cache: 'no-cache' = "기억해 둔 게 있어도 서버에 바뀌었는지 꼭 물어보고 써라".
  // 문구(config.json)는 자주 고치니까 고친 내용이 학생 폰에 바로 보이게 한다.
  config = await (await fetch('config.json', { cache: 'no-cache' })).json();

  document.body.classList.toggle('auto', AUTO); // CSS가 .auto를 보고 9:16 틀·코드 영역을 켠다
  document.getElementById('title').textContent = config.title;
  // 위쪽에는 받는 사람만. 보내는 사람은 엔딩 서명(#finale .from)에서만 보여 준다
  showTo();
  document.querySelector('#finale .from').textContent = config.from;

  stars = config.items.map(() => ({ x: 0, y: 0, lit: false, litAt: 0 }));
  segStart = new Array(stars.length - 1).fill(null);
  makeDots();
  makeNames();
  setupMusic();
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
  if (stars.every(st => st.lit)) {
    endingAt = s.litAt + 2600;
    // 자막은 이제 저절로 안 사라지므로, 마지막 별 자막만은 엔딩 직전(2.4초 뒤)에 지운다 → 엔딩 화면을 가리지 않게
    captionTimer = setTimeout(() => document.getElementById('caption').classList.remove('show'), 2400);
  }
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
  // 자동 재생은 다음 달 전에 저절로 사라지게. 손으로 누를 때는 그대로 두고, 같은 별을 다시 누르거나 다른 별을 누르면 바뀐다
  if (AUTO) captionTimer = setTimeout(() => el.classList.remove('show'), STEP - 500);
}

// 켜진 별을 다시 눌렀을 때: 그 별의 자막이 떠 있으면 지우고, 아니면(다른 달 자막이 떠 있거나 비어 있으면) 그 별 자막을 띄운다
function toggleCaption(i) {
  const el = document.getElementById('caption');
  const item = config.items[i];
  const showingThis = el.classList.contains('show') && el.querySelector('.event').textContent === `${item.month} · ${item.event}`;
  if (showingThis) el.classList.remove('show');
  else showCaption(item);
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
  // 달 이름 글자를 눌러도 같은 별로 친다: 큰 화면(PC)에선 글자가 별에서 30px보다 멀어 글자만 누르면 아무 일도 없었음
  const fs = Math.max(10, Math.min(W, H) * 0.028); // drawStars의 달 이름 글자 크기와 같은 식
  let best = -1, bestDist = 30;
  stars.forEach((s, i) => {
    const d = Math.min(Math.hypot(s.x - x, s.y - y),
                       Math.hypot(s.x - x, s.y + fs * 1.2 - y) * 30 / Math.max(30, fs)); // 글자 한가운데쯤(큰 글자는 범위도 넓게)
    if (d < bestDist) { best = i; bestDist = d; }
  });
  if (best < 0) return;
  // 이미 켜진 별을 다시 누르면: lightStar는 '켜기' 전용이라(두 번 켜도 무시) 여기서 자막 보이기/숨기기만 바꾼다
  if (stars[best].lit) { if (endingAt === null) toggleCaption(best); } // 엔딩이 시작되면 자막을 다시 띄우지 않는다
  else lightStar(best);
}

// ---------- 음악 ----------
// '♪ 음악과 함께'를 눌러야만 켜진다. 교실·교무실에서 열자마자 소리가 나면 곤란하기 때문
// (브라우저도 사람이 누르기 전에는 소리를 막으므로, 버튼 누름이 곧 '사람의 터치'가 된다)
let music = null;

function setupMusic() {
  // 자동 재생(?auto=1)은 전광판(소리 끔)·쇼츠(앱에서 음악 입힘) 녹화용이라 음악을 넣지 않는다
  if (AUTO) return;
  if (config.youtube) return setupYoutube(); // 시판 곡은 mp3 대신 공식 유튜브 플레이어로
  if (!config.music) return;
  music = new Audio(config.music);
  music.loop = true;   // 별을 천천히 누르는 학생도 있으니 곡이 끝나면 처음부터 반복
  music.volume = 0;    // 0에서 시작해 startMusic에서 서서히 키운다
  const btn = document.getElementById('sound');
  btn.hidden = false;  // 눌러야 음악이 시작되므로 처음부터 보여 준다
  document.getElementById('credit').textContent = config.musicCredit || ''; // AI 곡은 AI로 만들었다고 밝혀야 함(아트리스트 라이선스)
  btn.addEventListener('click', () => {
    if (music.paused) startMusic(); else music.pause();
    btn.textContent = music.paused ? '♪ 음악과 함께' : '✕ 끄기'; // 버튼 글자로 지금 할 수 있는 일을 알려 준다
  });
}

// 유튜브 플레이어: ♪를 누르면 화면 오른쪽 아래에 열리고, 다시 누르면 닫힌다.
// 왜 이렇게? 시판 곡(mp3)은 공개 저장소에 올릴 수 없지만, 공식 영상을 '보이는 플레이어'로 퍼가는 건
// 유튜브가 허용하는 방식이다. 그래서 플레이어를 숨기지 않고, 닫으면 소리도 멈추게 한다.
function setupYoutube() {
  const btn = document.getElementById('sound');
  const box = document.getElementById('yt');
  btn.hidden = false; // mp3와 달리 처음부터 보여 준다 (눌러야 음악이 시작되므로)
  btn.addEventListener('click', () => {
    const open = document.body.classList.toggle('yt-open'); // toggle은 바꾼 뒤의 상태(true=열림)를 돌려준다
    btn.textContent = open ? '✕ 끄기' : '♪ 음악과 함께'; // 버튼 글자로 지금 할 수 있는 일을 알려 준다
    // 열 때 iframe을 새로 넣고, 닫을 때 통째로 지운다 → 페이지를 열기만 한 학생은 유튜브에 접속하지 않고, 닫으면 음악도 멈춤
    // youtube-nocookie.com = 유튜브 공식 '개인정보 보호 모드' 주소 (재생 전에는 쿠키를 남기지 않음)
    // autoplay=1: ♪를 누른 것 자체가 '사람의 터치'라서 PC에서는 바로 재생된다. 폰에서는 플레이어의 ▶를 한 번 더 눌러야 할 수 있음
    // loop=1: 곡이 끝나면 처음부터 다시. 유튜브는 loop만 주면 무시하고, playlist에 같은 영상 ID를 함께 줘야 반복한다
    const id = encodeURIComponent(config.youtube);
    box.innerHTML = open
      ? `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&loop=1&playlist=${id}"
           title="배경음악" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`
      : '';
  });
}

function startMusic() {
  if (!music || !music.paused) return; // 음악이 없거나 이미 재생 중이면 할 일 없음
  // play()는 "재생해 달라"는 약속(Promise)을 돌려준다. 성공했을 때만 음소거 버튼을 보여 주고,
  // 파일이 없거나 막히면(catch) 조용히 넘어간다 → music.mp3를 아직 안 넣어도 페이지는 그대로 동작
  music.play().then(() => { document.getElementById('sound').hidden = false; }).catch(() => {});
  // 2초에 걸쳐 볼륨 0 → 0.6 (갑자기 꽝 하고 시작하지 않게)
  // ponytail: 아이폰은 volume 조절을 무시해서 페이드 없이 바로 시작됨. 필요하면 Web Audio의 GainNode로 교체
  const t0 = performance.now();
  const fade = () => {
    const k = Math.min(1, (performance.now() - t0) / 2000);
    music.volume = 0.6 * k;
    if (k < 1) requestAnimationFrame(fade);
  };
  fade();
}

// ---------- 자동 재생 ----------
function startAuto() {
  loadCode();
  // 2월부터 STEP 간격으로 차례로 켠다. 직접 켜지 않고 lightStar를 부르므로 클릭과 똑같이 동작
  stars.forEach((_, i) => setTimeout(() => lightStar(i), 1500 + i * STEP));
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
      appear: BOOM + 0.4 + Math.random() * 0.8, // 코드 영역이 사라지는 순간(CSS의 6.8초)과 맞춰 나타남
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
      s.bx = left + (right - left) * col / (cols - 1);
      s.by = top + rowH * (row + 0.5) + MOOD[config.items[i].mood] * rowH * 0.25; // 기분은 줄 안에서 위아래로
    });
  } else {
    // 가로 화면: 한 줄. x = 달 순서, y = 기분
    const left = W * 0.08, right = W * 0.92, mid = (top + bottom) / 2;
    stars.forEach((s, i) => {
      s.bx = left + (right - left) * i / (n - 1);
      s.by = mid + MOOD[config.items[i].mood] * (bottom - top) * 0.35;
    });
  }

  // 엔딩용 글씨 '2027': 숫자 4개를 가로로, 별 영역 가운데에. 폭 3.15 = 숫자 4개(0.6씩) + 사이 3번(0.25씩)
  const digitH = Math.min(H * (W < H ? 0.2 : 0.22), W * 0.84 / 3.15);
  const x0 = W / 2 - digitH * 3.15 / 2, y0 = (top + bottom) / 2 - digitH / 2;
  writing = [...'2027'].map((d, k) =>
    smooth(GLYPHS[d].map(([x, y]) => ({ x: x0 + (k * 0.85 + x) * digitH, y: y0 + y * digitH }))));
  writingLen = writing.reduce((sum, w) => sum + w.len, 0);
  // 별 12개 = 숫자마다 3개씩: 획의 처음·가운데·끝 (0은 처음과 끝이 같은 점이라 처음·1/3·2/3)
  stars.forEach((s, i) => {
    const k = Math.floor(i / 3), j = i % 3;
    const at = ('2027'[k] === '0' ? j / 3 : j / 2) * writing[k].len; // 이 획에서 몇 px 지점인지
    const p = pointAt(writing[k], at);
    s.x2 = p.x; s.y2 = p.y;
    // 펜이 이 별에 닿는 때 = 앞 획들 길이 + 이 획 안의 위치 (전체 길이 중 비율). 별이 번쩍일 시각 계산에 씀
    s.f = (writing.slice(0, k).reduce((sum, w) => sum + w.len, 0) + at) / writingLen;
  });
  placeStars(endingAt === null ? -1 : (performance.now() - endingAt) / 1000);
}

// 별의 실제 위치 = 그래프 자리와 '2027' 글씨 자리 사이 어딘가 (엔딩 시각 e에 따라)
function placeStars(e) {
  gathered = ease(clamp(e / GATHER));
  for (const s of stars) {
    s.x = mix(s.bx, s.x2, gathered);
    s.y = mix(s.by, s.y2, gathered);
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

// 선생님 이름을 낱글자로 쪼갠다. 은하수 띠의 양 끝(가운데는 숫자 '3' 자리라 비움)에 이름별 자리를 정해 두고,
// 각 글자는 화면 아무 데서나 출발해 그 자리 + (몇 번째 글자인지)만큼 옆으로 → 도착하면 이름이 읽힌다
function makeNames() {
  const list = config.names || []; // names가 없으면 그냥 건너뜀
  list.forEach((name, k) => {
    const half = Math.ceil(list.length / 2);
    const side = k < half ? k : k - half;                              // 각 끝에서 몇 번째인지
    // 왼쪽 묶음은 띠를 따라 조금 위(0.18~)에서 시작 → 화면 아래쪽 마지막 메시지와 떨어지게. 오른쪽 위 묶음은 끝에서부터
    const along = k < half ? 0.18 + side * 0.04 : 0.97 - side * 0.045;
    // 지그재그는 좌우로만 준다. 위아래로 주면 세로 화면에서 이름이 화면 끝에 몰릴 때 서로 겹치기 때문
    // (along이 이름마다 다르니 높이 gy는 이름마다 한 줄씩 따로 생긴다)
    const off = (k % 2 ? 1 : -1) * 0.03;
    [...name].forEach((ch, slot) => names.push({
      ch, slot, name,
      sx: Math.random(), sy: Math.random(),
      gx: 0.05 + 0.9 * along + off, gy: 0.85 - 0.75 * along,
      appear: BOOM + 0.8 + k * 0.25 + Math.random() * 0.4,
    }));
  });
}

// ---------- 2 → 3 ----------
// 위쪽 문구 '대구남산고 2학년들'에서 숫자 '2'만 <span id="grade">로 따로 감싼다.
// 왜? 글자 하나만 색을 바꾸고 튀어나오게 하려면 그 글자가 따로 떨어진 상자여야 하고,
// 빛이 날아갈 목표 좌표도 그 상자 위치(getBoundingClientRect)로 알 수 있기 때문
function showTo() {
  const el = document.getElementById('fromto');
  const at = config.to.indexOf('2학년');
  if (at < 0) { el.textContent = config.to; return; } // '2학년'이 없는 문구면(학급 판 등) 연출 없이 그대로
  const grade = document.createElement('span');
  grade.id = 'grade';
  grade.textContent = '2';
  el.replaceChildren(config.to.slice(0, at), grade, config.to.slice(at + 1)); // 글자를 HTML로 넣지 않고 조각으로 → 문구에 < > 가 있어도 안전
}

// t = 2027 별 폭발 후 지난 초
function drawGradeHit(t) {
  const grade = document.getElementById('grade');
  if (!grade) return;
  // 목표: '2' 글자의 가운데. 글자는 HTML, 그림은 canvas라서 두 좌표계를 맞추려고 canvas 위치를 빼 준다
  const g = grade.getBoundingClientRect(), c = canvas.getBoundingClientRect();
  const tx = g.left + g.width / 2 - c.left, ty = g.top + g.height / 2 - c.top;
  const from = stars[stars.length - 1]; // 출발: 방금 터진 2027 별

  if (t < FLY) {
    // 날아가는 빛: 직선이 아니라 옆으로 살짝 휘게(sin) → '던져진' 느낌. 꼬리는 지나온 자리에 점 몇 개를 흐리게
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = LINE;
    ctx.shadowBlur = 14;
    for (let k = 0; k < 8; k++) {
      const m = ease(clamp(t / FLY - k * 0.025));
      const x = mix(from.x, tx, m) + Math.sin(Math.PI * m) * W * 0.08;
      const y = mix(from.y, ty, m);
      ctx.globalAlpha = 1 - k / 8;
      ctx.beginPath();
      ctx.arc(x, y, 3.2 - k * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    return;
  }

  if (!gradeHit) {
    // 부딪힌 순간 딱 한 번: '2'를 '3'으로 바꾸고(CSS .hit: 하늘색·튀어나옴), 그 자리에 가루를 뿌린다
    gradeHit = true;
    grade.textContent = '3';
    grade.classList.add('hit');
    document.body.classList.add('third'); // CSS: 위쪽 문구가 밝아지고 조금 커짐
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * Math.PI * 2, v = 20 + Math.random() * 70; // 사방으로, 속도는 제각각
      shards.push({ x: tx, y: ty, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: Math.random() < 0.6 ? 1.4 : 2.4 });
    }
  }

  // 부서진 '2'의 가루: 1.4초 동안 퍼지며 사라짐 (위치 = 시작점 + 속도 × 시간)
  const age = t - FLY;
  if (age > 1.4) return;
  ctx.fillStyle = '#e6f8ff';
  ctx.globalAlpha = 1 - age / 1.4;
  for (const p of shards) ctx.fillRect(p.x + p.vx * age, p.y + p.vy * age, p.size, p.size);
  ctx.globalAlpha = 1;
}

// ---------- 그리기 (매 프레임) ----------
function draw(now) {
  ctx.clearRect(0, 0, W, H);
  // 엔딩 시작 후 지난 초. 시작 전이면 -1
  const e = endingAt !== null && now > endingAt ? (now - endingAt) / 1000 : -1;
  if (e >= 0) {
    document.body.classList.add('ending'); // CSS: 자막 사라짐, 6.8초 뒤 코드 영역 사라짐
    placeStars(e);                         // 별을 그래프 자리 → '2027' 글씨 자리로 옮김
  }
  if (e >= BOOM + 6) typeFinale(e - BOOM - 6);

  drawDots(now, e);
  drawGalaxy(now, e);
  drawSparks(now);
  drawLine(now, e);
  drawStars(now, e);
  drawMeteor(now, e);
  if (e >= BOOM) drawGradeHit(e - BOOM); // 2→3: 맨 마지막에 그려서 다른 그림 위에 보이게

  // 2027 폭발 순간 화면 전체가 0.8초 동안 하얗게 번쩍
  if (e > BOOM && e < BOOM + 0.8) {
    ctx.fillStyle = `rgba(220,245,255,${0.3 * (1 - (e - BOOM) / 0.8)})`;
    ctx.fillRect(0, 0, W, H);
  }
  requestAnimationFrame(draw); // 다음 프레임에 다시 나를 불러 달라 → 반복
}

function drawDots(now, e) {
  const lit = stars.filter(s => s.lit).length;
  const boost = 0.7 + 0.6 * lit / stars.length;       // 모은 별이 많을수록 배경도 밝아짐
  const fade = 1 - 0.4 * ease(clamp((e - BOOM - 2) / 4)); // 은하수가 생기면 배경은 살짝 물러남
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
  if (e < BOOM) return;
  const last = stars[stars.length - 1];
  const cx = W * 0.5, cy = H * 0.475;           // 은하수 중심
  const ringSpeed = Math.hypot(W, H) / 2.5;     // 빛의 고리가 2.5초 만에 화면 끝까지 퍼지는 속도(px/초)
  const spin = Math.max(0, e - BOOM - 1) * 0.012;      // 다 모인 뒤 은하수 전체가 아주 천천히 회전

  // 빛의 고리: 2027 별에서 화면 끝까지 퍼짐
  const ringR = (e - BOOM) * ringSpeed;
  const ringA = 0.6 * (1 - clamp((e - BOOM) / 3));
  if (ringA > 0) {
    ctx.strokeStyle = `rgba(200,240,255,${ringA})`;
    ctx.lineWidth = 2;
    ctx.shadowColor = LINE; ctx.shadowBlur = 20;
    ctx.beginPath(); ctx.arc(last.x, last.y, ringR, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // 은하수 뒤쪽의 옅은 빛 띠: 원을 기울이고 납작하게 눌러서 그림
  const g = ease(clamp((e - BOOM - 2) / 5));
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
    const appear = p.ch ? p.appear : BOOM + Math.hypot(sx - last.x, sy - last.y) / ringSpeed;
    const t = e - appear;
    if (t < 0) continue;
    const m = ease(clamp(t / 4.5)); // 4.5초에 걸쳐 은하수 자리로 이동 (0=출발, 1=도착)

    const [x, y] = swirl(sx - cx, sy - cy, p.gx * W - cx, p.gy * H - cy, m, spin);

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

  // config.names 이름 파편
  const fs = Math.min(W, H) * 0.026;
  ctx.font = `300 ${fs}px Paperlogy, sans-serif`;
  ctx.fillStyle = '#f2f8ff';
  for (const p of names) {
    const t = e - p.appear;
    if (t < 0) continue;
    const m = ease(clamp(t / 4.5));
    // 이름 안에서 이 글자가 놓일 자리: 앞 글자들의 실제 폭(measureText)만큼 옆으로.
    // 글자 수 × 고정 폭으로 계산하면 '2', '-'처럼 좁은 글자 사이가 '2 - 1 반'처럼 벌어진다
    const full = ctx.measureText(p.name).width;
    const slotX = ctx.measureText(p.name.slice(0, p.slot)).width + ctx.measureText(p.ch).width / 2 - full / 2;
    const half = full / 2 + 8; // 이름 폭의 절반 + 여백
    const [x, y] = swirl(p.sx * W - cx, p.sy * H - cy, p.gx * W - cx, p.gy * H - cy, m, spin); // 이름 가운데 자리로 날아감
    const nameX = Math.min(W - half, Math.max(half, cx + x));  // 이름이 화면 밖으로 잘리지 않게 안쪽으로
    ctx.globalAlpha = clamp(t / 0.4) * (0.3 + 0.4 * m);
    ctx.fillText(p.ch, nameX + slotX * m, cy + y);             // 도착할수록 글자들이 제 순서 자리로 벌어짐
  }
  ctx.globalAlpha = 1;
}

// 소용돌이 이동: 출발점→도착점 직선 위의 m 지점을, 은하수 중심 기준으로 돌려서 휘감기게 한다.
// sin(π·m)은 출발(0)과 도착(1)에서 0, 중간에서 최대 → 가는 도중에만 돌고 도착 자리는 정확히 지킨다.
// 좌표는 모두 은하수 중심 기준. spin은 다 모인 은하수 전체의 느린 회전
function swirl(sx, sy, tx, ty, m, spin) {
  [tx, ty] = rotate(tx, ty, spin);
  return rotate(mix(sx, tx, m), mix(sy, ty, m), Math.sin(Math.PI * m) * 1.3);
}

function drawLine(now, e) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.6;
  ctx.shadowColor = LINE;
  ctx.shadowBlur = 8; // shadowBlur로 선 주위에 번지는 빛을 만든다
  ctx.globalAlpha = 1 - gathered; // 엔딩에서 별들이 '2027'로 모이는 동안 1년의 선은 사라짐
  segStart.forEach((st, k) => {
    if (st === null) return;
    strokeCurve(k, 0, ease(clamp((now - st) / 900))); // 0.9초 동안 왼쪽 별→오른쪽 별로 뻗어 나감
  });
  ctx.globalAlpha = 1;

  // 엔딩 ①: 빛(펜)이 '2027'을 한 글자씩 쓴다. 속도가 일정하도록 '시간'이 아니라 '쓴 길이'로 계산
  if (e >= FLOW_AT) {
    let left = Math.min((e - FLOW_AT) / FLOW, 1) * writingLen; // 지금까지 쓴 길이(px)
    ctx.strokeStyle = '#e8fbff';
    ctx.lineWidth = 2.4;
    ctx.shadowBlur = 16;
    let head = null;
    for (const w of writing) {
      if (left <= 0) break;
      const L = Math.min(left, w.len); // 이 획에서 쓸 길이
      strokePath(w, L);
      if (L < w.len) head = pointAt(w, L); // 아직 쓰는 중인 획이면 거기가 펜 끝
      left -= w.len;
    }
    if (head) { // 펜 끝의 밝은 점
      ctx.fillStyle = '#fff';
      ctx.shadowBlur = 25;
      ctx.beginPath(); ctx.arc(head.x, head.y, 4, 0, Math.PI * 2); ctx.fill();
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
    const hit = e - FLOW_AT - FLOW * s.f;
    const flash = i < n - 1 && hit > 0 && hit < 0.8 ? 1 - hit / 0.8 : 0;
    // 엔딩 ②: 2027 별이 크게 한 번 폭발 (sin으로 0→1→0)
    const burst = i === n - 1 && e > BOOM ? Math.sin(Math.PI * clamp((e - BOOM) / 1.2)) : 0;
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

    ctx.fillStyle = `rgba(200,228,240,${(0.4 + on * 0.35) * (1 - gathered)})`; // 달 라벨: 꺼진 별 40%(가까이 보면 읽힘), 켜지면 75% ('2027'로 모일 때 사라짐)
    ctx.fillText(config.items[i].month, s.x, s.y + r + fs * 1.6);
  });
}

// 엔딩 ④: 가끔 지나가는 별똥별
function drawMeteor(now, e) {
  if (e < BOOM + 7) return;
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
function curve(k) { return catmull(stars, k); }

// 점 배열 pts에서 k번째 → k+1번째 점을 잇는 곡선의 조절점 (1년의 선과 '2027' 글씨가 같이 씀)
function catmull(pts, k) {
  const p0 = pts[Math.max(k - 1, 0)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(k + 2, pts.length - 1)];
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

// 글씨 획 만들기: 점들을 곡선으로 잇고, 곡선을 짧은 직선 조각으로 잘게 나눠 저장한다.
// 누적 길이(cum)를 같이 저장해 두면 "획 처음부터 120px 지점" 같은 위치를 바로 찾을 수 있다
function smooth(pts) {
  const out = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const c = catmull(pts, k);
    for (let j = 0; j < 10; j++) out.push(bezier(c, j / 10));
  }
  out.push(pts[pts.length - 1]);
  const cum = [0];
  for (let j = 1; j < out.length; j++) cum.push(cum[j - 1] + Math.hypot(out[j].x - out[j - 1].x, out[j].y - out[j - 1].y));
  return { pts: out, cum, len: cum[cum.length - 1] };
}

// 획 처음부터 L(px) 지점의 좌표
function pointAt(w, L) {
  let j = 1;
  while (j < w.pts.length - 1 && w.cum[j] < L) j++;
  const a = w.pts[j - 1], b = w.pts[j];
  const t = clamp((L - w.cum[j - 1]) / (w.cum[j] - w.cum[j - 1] || 1));
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) };
}

// 획을 처음부터 L(px)까지만 그린다 → L을 키우면 펜으로 쓰는 것처럼 보임
function strokePath(w, L) {
  ctx.beginPath();
  ctx.moveTo(w.pts[0].x, w.pts[0].y);
  for (let j = 1; j < w.pts.length && w.cum[j] <= L; j++) ctx.lineTo(w.pts[j].x, w.pts[j].y);
  const end = pointAt(w, L);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
}

// ---------- 작은 계산 도구 ----------
function mix(a, b, t) { return a + (b - a) * t; }        // a와 b 사이 t(0~1) 지점
function clamp(v) { return Math.min(1, Math.max(0, v)); } // 0~1 밖으로 못 나가게
function ease(t) { return t * t * (3 - 2 * t); }          // 처음과 끝을 부드럽게(천천히 출발, 천천히 멈춤)
function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()); } // 종 모양 분포 난수
function rotate(x, y, a) { return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; } // (0,0) 기준으로 a라디안 회전

start();
