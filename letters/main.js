// ===== 빛을 모으다 · 편지판 (학생 → 2학년 선생님들) =====
// 공개판(../main.js)을 복사해서 고친 파일. 공개판 파일은 건드리지 않는다 → 공개판이 깨질 일이 없다.
// 공개판과 다른 점:
//   ① 학생 글 = 작은 별. letters.json에서 읽어, 학생이 고른 달의 별 주위에 처음부터 작은 무리로 떠 있다
//      → 첫 화면부터 '어느 달에 글이 몰렸는지'가 보인다
//   ② 달 별을 누르면 그 달의 작은 별이 여러 겹 고리로 펼쳐지고, 작은 별을 누르면 글 카드 한 장
//   ③ 2027 별은 '문': 11개 달을 다 켜야 열리고, 누르면 엔딩 (작은 별을 다 읽을 필요는 없음)
//   ④ 색: 공개판은 하늘색(선생님의 빛), 편지판은 금색(학생의 빛)
//   ⑤ 자동 재생·코드 화면·2→3 연출·이름 파편은 뺐다
//
// 엔딩 시간표는 공개판과 같다 (e = 엔딩 시작 후 지난 초)
//   0~1.5초    별들이 '2027' 글씨 자리로 모이고 (작은 별 무리도 따라감), 1년의 선과 달 라벨은 희미해짐
//   1.8~5.8초  빛이 펜으로 '2', '0', '2', '7'을 차례로 씀 → 0.6초 멈춤
//   6.4초      2027 별 폭발 + 화면 번쩍 + 빛의 고리
//   6.4~13초   빛 알갱이가 소용돌이치며 은하수로
//   12.4초~    마지막 메시지 타이핑, 가끔 별똥별

const MOOD = { up: -1, mid: 0, down: 1 }; // canvas는 y가 아래로 갈수록 커지므로 '위(up)'가 -1
const LINE = '#ffc36b';       // 선 색: 금색 (공개판은 하늘색 #8fe3ff)
const GLOW = '255,196,110';   // 별 빛 무리 색. rgb 숫자만 적어 두고 rgba(...)에 끼워 써서 투명도만 바꾼다
const CORE = '255,246,228';   // 별 알맹이·빛 가루 색 (흰빛이 도는 금색)
const GATHER = 1.5;   // 그래프 → '2027' 자리로 모이는 데 걸리는 시간(초)
const FLOW_AT = 1.8;  // 펜(빛)이 쓰기 시작하는 시각
const FLOW = 4;       // '2027' 네 글자를 다 쓰는 데 걸리는 시간
const BOOM = 6.4;     // 2027 별 폭발 시각

// 작은 별 고리: 안쪽 고리 반지름 R0, 고리 사이 GAP, 같은 고리 안 작은 별 사이 SPACING(px).
// SPACING 30px = 손가락으로 하나씩 누를 수 있는 최소 간격
const R0 = 34, GAP = 28, SPACING = 30;

// 글씨 '2027'의 숫자 모양 (공개판과 같음): 숫자 하나 = 높이 1, 폭 0.6 상자. 펜으로 쓰는 순서대로 점을 찍어 둠
const GLYPHS = {
  '2': [[.02,.25],[.15,.05],[.33,0],[.5,.06],[.58,.24],[.5,.45],[.3,.68],[.02,1],[.32,1],[.62,1]],
  '0': [[.3,0],[.08,.15],[0,.5],[.08,.85],[.3,1],[.52,.85],[.6,.5],[.52,.15],[.3,0]],
  '7': [[0,0],[.3,0],[.6,0],[.42,.35],[.28,.68],[.2,1]],
};

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');

let config;          // config.json 내용
let stars = [];      // 달 별 12개: { x, y, lit, litAt, count(그 달 글 수), open(펼친 정도 0~1), cx, cy(고리 중심) }
let notes = [];      // 작은 별 = 학생 글 하나: { star(몇 번째 달), text, read(읽었나), ox, oy(고리 안 자리) ... }
let openMonth = -1;  // 지금 고리로 펼쳐진 달 번호 (-1 = 없음). 한 번에 한 달만
let cardNote = null; // 지금 카드로 떠 있는 작은 별 (없으면 null)
let segStart = [];   // 선 조각 k(별 k와 k+1 사이)가 그려지기 시작한 시각. 아직이면 null
let dots = [];       // 배경 점
let galaxy = [];     // 엔딩에서 은하수를 이룰 빛 알갱이
let sparks = [];     // 별을 켤 때마다 흩어져 남는 빛 가루
let meteor = null;   // 지금 지나가는 별똥별
let W = 0, H = 0;    // 무대 크기(CSS 픽셀)
let endingAt = null; // 엔딩이 시작되는 시각
let gathered = 0;    // '2027' 자리로 모인 정도(0~1)
let writing = [];    // 글씨 '2027'의 획 4개
let writingLen = 0;  // 획 4개 길이의 합
let lastNow = 0;     // 직전 프레임 시각 (고리를 펼치는 속도를 프레임 수와 상관없이 일정하게)
let captionTimer;

// ---------- 시작 ----------
async function start() {
  // 문구(config.json)와 학생 글(letters.json)을 동시에 주문해서 둘 다 올 때까지 기다린다
  const [cfg, letters] = await Promise.all([
    fetch('config.json', { cache: 'no-cache' }).then(r => r.json()),
    fetch('letters.json', { cache: 'no-cache' }).then(r => r.json()),
  ]);
  config = cfg;

  document.getElementById('title').textContent = config.title;
  document.getElementById('fromto').textContent = config.to;
  // 범례: 작은 별이 무엇인지 한 줄로 알려 준다 → 숫자 없이도 '별이 많은 달 = 많이 고른 달'로 읽힌다
  document.getElementById('legend').textContent = config.legend;
  document.querySelector('#finale .from').textContent = config.from;

  stars = config.items.map(() => ({ x: 0, y: 0, lit: false, litAt: 0, count: 0, open: 0 }));
  segStart = new Array(stars.length - 1).fill(null);
  makeNotes(letters);

  // 마지막 메시지의 {n}(글 수), {top}(글이 가장 많은 달)을 실제 데이터로 채운다
  // → 학생 목소리를 지어내지 않고, 모인 숫자만 말한다
  const top = stars.reduce((best, s, i) => (s.count > stars[best].count ? i : best), 0);
  config.finalMessage = config.finalMessage.replace('{n}', notes.length).replace('{top}', config.items[top].month);

  makeDots();
  setupMusic();
  resize();

  window.addEventListener('resize', resize);
  canvas.addEventListener('pointerdown', onPointer);
  document.getElementById('card').addEventListener('click', () => { if (cardNote) nextCard(); });
  requestAnimationFrame(draw);
}

// letters.json = { "2월": [글, 글, ...], ... } → 글 하나마다 작은 별 하나
function makeNotes(letters) {
  config.items.forEach((item, i) => {
    const list = letters[item.month] || []; // 빈 달이나 2027은 글이 없다 → 작은 별 없음
    stars[i].count = list.length;
    list.forEach(text => notes.push({
      star: i, text, read: false, ox: 0, oy: 0,
      angle: Math.random() * Math.PI * 2,
      r: Math.sqrt(Math.random()), // 제곱근을 씌워야 원 안에 고르게 퍼진다 (안 씌우면 가운데에 몰림)
      speed: 0.5 + Math.random() * 2, phase: Math.random() * 7,
    }));
  });
}

// ---------- ★ 별을 켜는 유일한 입구 ----------
// 클릭(그리고 나중의 다른 신호)은 모두 이 함수만 부른다
function lightStar(i) {
  const s = stars[i];
  if (!s || s.lit) return; // 없는 번호거나 이미 켜졌으면 무시
  s.lit = true;
  s.litAt = performance.now();

  // 퍼즐 조각: 이웃 달이 이미 켜져 있으면 그 사이 선을 그리기 시작
  if (stars[i - 1]?.lit) segStart[i - 1] = s.litAt;
  if (stars[i + 1]?.lit) segStart[i] = s.litAt;

  addSparks(i, 50);
  showCaption(i);

  // 12개(= 마지막으로 2027 문까지) 다 켜지면 2.6초 뒤 엔딩
  if (stars.every(st => st.lit)) {
    endingAt = s.litAt + 2600;
    captionTimer = setTimeout(() => document.getElementById('caption').classList.remove('show'), 2400);
  }
}
window.lightStar = lightStar;

// 별 i 주변에 빛 가루 count개 (공개판과 같음)
function addSparks(i, count) {
  for (let j = 0; j < count; j++) {
    sparks.push({
      star: i, born: performance.now(),
      angle: Math.random() * Math.PI * 2,
      dist: 0.02 + Math.random() * Math.random() * 0.16,
      size: Math.random() < 0.7 ? 1.2 : 2.2,
      speed: 0.5 + Math.random() * 2, phase: Math.random() * 7,
    });
  }
}

// 자막: 행사명만. 몇 명이 골랐는지는 숫자 대신 작은 별의 수로 보여 준다
// (2027처럼 config에 note가 있는 별만 둘째 줄을 쓴다)
function showCaption(i) {
  const item = config.items[i];
  const el = document.getElementById('caption');
  el.querySelector('.event').textContent = `${item.month} · ${item.event}`;
  el.querySelector('.note').textContent = item.note || '';
  el.classList.add('show');
  clearTimeout(captionTimer);
}

// 2027 문이 열렸나 = 앞의 11개 달이 다 켜졌나
function doorOpen() { return stars.slice(0, -1).every(s => s.lit); }

// ---------- 글 카드 ----------
function showCard(p) {
  p.read = true;
  cardNote = p;
  cardShownAt = performance.now(); // 실수 방지(nextCard)용: 카드가 뜬 시각
  const card = document.getElementById('card');
  card.querySelector('.month').textContent = config.items[p.star].month;
  card.querySelector('.text').textContent = p.text; // textContent: 글에 < > 같은 기호가 있어도 그대로 글자로 보임(안전)
  card.classList.toggle('long', p.text.length > 60); // 60자 넘는 글(폰에서 3줄 이상)은 읽기 편한 본문 모양으로(style.css)
  card.scrollTop = 0; // 앞 글을 스크롤해 내려간 상태로 다음 글이 열리지 않게 맨 위로
  // 카드 아래 안내: 그 달에서 몇 개 읽었는지, 누르면 무엇이 되는지
  const month = notes.filter(n => n.star === p.star);
  const read = month.filter(n => n.read).length;
  card.querySelector('.hint').textContent = read < month.length
    ? `눌러서 다음 글 · ${read}/${month.length}`
    : `마지막 글 · 누르면 닫힘`;
  document.body.classList.add('card-open'); // CSS: 카드 나타남 + 배경 어둡게
}

// 카드를 톡 누르면 → 같은 달의 다음 안 읽은 글 (고리 순서대로, 끝에 가면 앞에서 다시 찾음). 없으면 닫기.
// 손가락으로 끌어 스크롤한 뒤에는 브라우저가 click을 보내지 않으므로, 스크롤과 누름이 저절로 구분된다
let cardShownAt = 0;
function nextCard() {
  // 카드가 뜬 지 0.6초 안의 누름은 무시 → 손가락이 두 번 닿아 글을 못 보고 넘어가는(그리고 ○가 되는) 실수 방지
  if (performance.now() - cardShownAt < 600) return;
  const month = notes.filter(n => n.star === cardNote.star);
  const i = month.indexOf(cardNote);
  const rest = month.slice(i + 1).concat(month.slice(0, i)); // 지금 글 다음부터 한 바퀴
  const next = rest.find(n => !n.read);
  if (next) showCard(next); else closeCard();
}

function closeCard() {
  cardNote = null;
  document.body.classList.remove('card-open');
}

// ---------- 입력 ----------
// 누른 곳에 따라 차례로 판단한다: ① 펼친 달의 작은 별 → 카드 ② 카드가 떠 있으면 닫기
// ③ 달 별 → 켜기/펼치기 ④ 빈 곳 → 펼친 고리 오므리기
// 글자 층은 터치를 통과시키고 판단은 여기서 한다. 단, 열린 카드는 스크롤을 위해 터치를 직접 받으므로
// 카드 위를 누른 건 여기까지 오지 않고 nextCard가 받는다(카드 밖 = 빈 곳을 눌러야 닫힘)
function onPointer(e) {
  if (endingAt !== null) return; // 엔딩이 시작되면 입력 받지 않음
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;

  // 반지름 15px = 고리 간격(30px)의 절반 → 이웃 작은 별과 누르는 범위가 겹치지 않음
  const mine = notes.filter(p => p.star === openMonth);
  const note = nearest(mine, notePos, x, y, 15);
  if (note) return showCard(note); // 카드가 떠 있어도 다른 작은 별을 누르면 그 글로 바뀜
  if (cardNote) return closeCard();

  // 별 점이 작아서 손가락 크기(30px) 안이면 누른 것으로.
  // 달 이름 글자를 눌러도 같은 별로 친다: 큰 화면(PC)에선 글자가 별에서 30px보다 멀어 글자만 누르면 아무 일도 없었음
  const fs = Math.max(14, Math.min(W, H) * 0.036); // 그리기(draw)의 달 이름 글자 크기와 같은 식
  const s = nearest(stars, st => st, x, y, 30)
         || nearest(stars, st => ({ x: st.x, y: st.y + fs * 1.2 }), x, y, Math.max(30, fs)); // 글자 한가운데쯤
  if (!s) { openMonth = -1; return; }           // 빈 곳: 펼친 고리를 오므림
  const i = stars.indexOf(s);
  if (i === stars.length - 1 && !doorOpen()) return; // 2027 문은 아직 잠김

  // 글이 없는 달(빈 달, 2027)은 펼칠 고리가 없으니 펼치지 않는다 → 다른 달이 괜히 흐려지지 않게
  if (!s.lit) { lightStar(i); openMonth = s.count ? i : -1; openFirstSoon(i); return; }
  // 이미 켜진 별: 펼쳐져 있으면 오므리고 자막도 숨김, 아니면 펼치고 자막
  if (openMonth === i) {
    openMonth = -1;
    document.getElementById('caption').classList.remove('show');
  } else {
    openMonth = s.count ? i : -1;
    showCaption(i);
    openFirstSoon(i);
  }
}

// 달을 누르면: 고리가 펼쳐지는 걸 먼저 보여 주고(글이 몇 통인지 눈으로) 0.6초 뒤 그 달의 안 읽은 첫 글을 카드로.
// 작은 별을 따로 눌러야 한다는 걸 몰라도 바로 읽을 수 있게. 다 읽은 달은 띄우지 않음(작은 별을 골라 다시 읽기)
function openFirstSoon(i) {
  setTimeout(() => {
    // 기다리는 동안 다른 달·빈 곳·작은 별을 눌렀거나 엔딩이 시작됐으면 띄우지 않는다
    if (openMonth !== i || cardNote || endingAt !== null) return;
    const first = notes.find(n => n.star === i && !n.read);
    if (first) showCard(first);
  }, 600);
}

// list에서 (x, y)에 가장 가까운 것을 찾되, maxD(px)보다 멀면 null. pos = 항목의 좌표를 구하는 함수
function nearest(list, pos, x, y, maxD) {
  let best = null, bestDist = maxD;
  for (const it of list) {
    const p = pos(it);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) { best = it; bestDist = d; }
  }
  return best;
}

// ---------- 음악: 유튜브면 플레이어 여닫기, mp3면 버튼으로 켜고 끄기 ----------
// 편지판은 교무실에서 열 수도 있어서, 공개판처럼 첫 터치에 저절로 켜지지 않고 버튼을 눌러야만 소리가 난다
let music = null;

function setupMusic() {
  if (config.youtube) return setupYoutube();
  if (!config.music) return;
  music = new Audio(config.music);
  music.loop = true; // 끝나면 처음부터 다시
  const btn = document.getElementById('sound');
  btn.hidden = false;
  document.getElementById('credit').textContent = config.musicCredit || ''; // AI 곡은 AI로 만들었다고 밝혀야 함(아트리스트 라이선스)
  btn.addEventListener('click', () => {
    if (music.paused) startMusic(); else music.pause();
    btn.textContent = music.paused ? '♪ 음악과 함께' : '✕ 끄기';
  });
}

function setupYoutube() {
  const btn = document.getElementById('sound');
  const box = document.getElementById('yt');
  btn.hidden = false;
  btn.addEventListener('click', () => {
    const open = document.body.classList.toggle('yt-open');
    btn.textContent = open ? '✕ 끄기' : '♪ 음악과 함께';
    // 열 때 iframe을 새로 넣고, 닫을 때 통째로 지운다 → 닫으면 음악도 멈춤 (youtube-nocookie = 개인정보 보호 모드)
    const id = encodeURIComponent(config.youtube);
    box.innerHTML = open
      ? `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&loop=1&playlist=${id}"
           title="배경음악" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`
      : '';
  });
}

// 2초에 걸쳐 소리를 키운다(갑자기 크게 나오지 않게). 아이폰은 볼륨 조절을 막아 두어서 바로 제 크기로 나옴
function startMusic() {
  music.volume = 0;
  music.play().catch(() => {});
  const t0 = performance.now();
  const fade = () => {
    const k = Math.min(1, (performance.now() - t0) / 2000);
    music.volume = 0.6 * k;
    if (k < 1) requestAnimationFrame(fade);
  };
  fade();
}

// ---------- 배치 ----------
function resize() {
  const r = canvas.getBoundingClientRect();
  W = r.width; H = r.height;
  const dpr = window.devicePixelRatio || 1; // 레티나 화면에서 흐리지 않게 실제 픽셀 수만큼 키움
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout();
}

function layout() {
  const n = stars.length;
  // 가로 화면은 위쪽 글자(범례 포함 4줄)가 화면 높이에서 차지하는 비율이 커서 별을 더 아래(30%)부터 놓는다
  const top = H * (W < H ? 0.22 : 0.3);
  const bottom = H * (W < H ? 0.66 : 0.6);

  if (W < H) {
    // 세로 화면: 4개씩 3줄 '뱀 모양' (공개판과 같음)
    const cols = 4, rows = Math.ceil(n / cols);
    const left = W * 0.15, right = W * 0.85;
    const rowH = (bottom - top) / rows;
    stars.forEach((s, i) => {
      const row = Math.floor(i / cols);
      let col = i % cols;
      if (row % 2 === 1) col = cols - 1 - col;
      s.bx = left + (right - left) * col / (cols - 1);
      s.by = top + rowH * (row + 0.5) + MOOD[config.items[i].mood] * rowH * 0.25;
    });
  } else {
    // 가로 화면: 한 줄. x = 달 순서, y = 기분
    const left = W * 0.08, right = W * 0.92, mid = (top + bottom) / 2;
    stars.forEach((s, i) => {
      s.bx = left + (right - left) * i / (n - 1);
      s.by = mid + MOOD[config.items[i].mood] * (bottom - top) * 0.35;
    });
  }

  // 펼친 고리 자리: 안쪽 고리부터 채운다. 한 고리에 들어가는 수 = 고리 둘레 ÷ 간격(30px)
  // (반지름 34 → 7개, 62 → 12개, 90 → 18개, 118 → 24개 … 40개면 4겹)
  // ponytail: 간격 고정이라 한 달에 110개쯤 넘으면 고리가 폰 화면보다 커진다. 그때는 SPACING을 줄이거나 고리를 두 화면으로
  stars.forEach((s, i) => {
    const mine = notes.filter(p => p.star === i);
    let k = 0, placed = 0;
    while (placed < mine.length) {
      const rad = R0 + k * GAP;
      const m = Math.min(Math.floor(2 * Math.PI * rad / SPACING), mine.length - placed);
      for (let j = 0; j < m; j++) {
        const a = 2 * Math.PI * j / m + k * 0.5; // 고리마다 시작 각도를 틀어서 바큇살처럼 일렬로 서지 않게
        mine[placed + j].ox = Math.cos(a) * rad;
        mine[placed + j].oy = Math.sin(a) * rad;
      }
      placed += m;
      k++;
    }
    // 고리 중심 = 달 별 자리. 단, 가장 바깥 고리가 화면 밖으로 나가지 않게 안쪽으로 당긴다
    const R = R0 + Math.max(0, k - 1) * GAP + 12;
    s.cx = fit(s.bx, R, W - R);
    s.cy = fit(s.by, H * (W < H ? 0.24 : 0.3) + R, H * 0.74 - R); // 위 = 위쪽 글자 아래, 아래 0.74 = 자막 위
  });

  // 엔딩용 글씨 '2027' (공개판과 같음)
  const digitH = Math.min(H * (W < H ? 0.2 : 0.22), W * 0.84 / 3.15);
  const x0 = W / 2 - digitH * 3.15 / 2, y0 = (top + bottom) / 2 - digitH / 2;
  writing = [...'2027'].map((d, k) =>
    smooth(GLYPHS[d].map(([x, y]) => ({ x: x0 + (k * 0.85 + x) * digitH, y: y0 + y * digitH }))));
  writingLen = writing.reduce((sum, w) => sum + w.len, 0);
  stars.forEach((s, i) => {
    const k = Math.floor(i / 3), j = i % 3;
    const at = ('2027'[k] === '0' ? j / 3 : j / 2) * writing[k].len;
    const p = pointAt(writing[k], at);
    s.x2 = p.x; s.y2 = p.y;
    s.f = (writing.slice(0, k).reduce((sum, w) => sum + w.len, 0) + at) / writingLen;
  });
  placeStars(endingAt === null ? -1 : (performance.now() - endingAt) / 1000);
}

// v를 lo~hi 안으로. 화면이 너무 좁아 lo > hi면 가운데로
function fit(v, lo, hi) { return lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)); }

function placeStars(e) {
  gathered = ease(clamp(e / GATHER));
  for (const s of stars) {
    s.x = mix(s.bx, s.x2, gathered);
    s.y = mix(s.by, s.y2, gathered);
  }
}

// 작은 별의 지금 위치 = '오므린 무리 자리'와 '펼친 고리 자리' 사이 (그 달의 open 값만큼)
// 오므린 무리는 달 별을 따라다니므로, 엔딩에서 별이 '2027'로 모일 때 무리도 함께 간다
function notePos(p) {
  const s = stars[p.star];
  const tightR = Math.min(W, H) * (0.02 + 0.006 * Math.sqrt(s.count)) * p.r; // 글이 많은 달일수록 무리가 넓다
  const tx = s.x + Math.cos(p.angle) * tightR, ty = s.y + Math.sin(p.angle) * tightR;
  return { x: mix(tx, s.cx + p.ox, s.open), y: mix(ty, s.cy + p.oy, s.open) };
}

function galaxySpot() {
  const along = Math.random(), off = gauss() * 0.06;
  return { gx: 0.05 + 0.9 * along + off * 0.6, gy: 0.85 - 0.75 * along + off };
}

function makeDots() {
  const twinkle = () => ({ size: Math.random() < 0.9 ? 1 : 1.8, speed: 0.5 + Math.random() * 2, phase: Math.random() * 7 });
  for (let i = 0; i < 420; i++) dots.push({ x: Math.random(), y: Math.random(), ...twinkle() });
  for (let i = 0; i < 1400; i++) galaxy.push({ sx: Math.random(), sy: Math.random(), ...galaxySpot(), ...twinkle() });
}

// ---------- 그리기 (매 프레임) ----------
function draw(now) {
  ctx.clearRect(0, 0, W, H);
  const e = endingAt !== null && now > endingAt ? (now - endingAt) / 1000 : -1;
  if (e >= 0) {
    document.body.classList.add('ending');
    openMonth = -1;              // 엔딩: 고리는 오므리고 카드는 닫는다
    if (cardNote) closeCard();
    placeStars(e);
  }
  if (e >= BOOM + 6) typeFinale(e - BOOM - 6);

  // 고리 펼치기/오므리기: 목표(1 또는 0)와의 차이를 매 프레임 일정 비율씩 줄인다 → 빨리 출발해서 부드럽게 멈춤
  const dt = Math.min(0.1, (now - (lastNow || now)) / 1000);
  lastNow = now;
  stars.forEach((s, i) => { s.open += ((i === openMonth ? 1 : 0) - s.open) * Math.min(1, dt * 7); });
  // 한 달을 펼치면 나머지 달(별·라벨·작은 별 무리)은 흐리게 → 펼친 고리가 다른 달 무리와 겹쳐도 구분된다
  const most = Math.max(...stars.map(s => s.open));
  stars.forEach(s => { s.fade = 1 - 0.7 * (most - s.open); });

  drawDots(now, e);
  drawGalaxy(now, e);
  drawSparks(now);
  drawLine(now, e);
  drawNotes(now, e);
  drawStars(now, e);
  drawMeteor(now, e);

  if (e > BOOM && e < BOOM + 0.8) {
    ctx.fillStyle = `rgba(255,240,215,${0.3 * (1 - (e - BOOM) / 0.8)})`;
    ctx.fillRect(0, 0, W, H);
  }
  requestAnimationFrame(draw);
}

function drawDots(now, e) {
  const lit = stars.filter(s => s.lit).length;
  const boost = 0.7 + 0.6 * lit / stars.length;
  const fade = 1 - 0.4 * ease(clamp((e - BOOM - 2) / 4));
  ctx.fillStyle = '#e8eef8'; // 배경 하늘은 공개판처럼 무채색 쪽으로 → 금색 별이 더 도드라짐
  for (const d of dots) {
    const tw = 0.5 + 0.5 * Math.sin(now / 1000 * d.speed + d.phase);
    ctx.globalAlpha = Math.min(1, (0.12 + 0.4 * tw) * boost * fade);
    ctx.fillRect(d.x * W, d.y * H, d.size, d.size);
  }
  ctx.globalAlpha = 1;
}

function drawSparks(now) {
  ctx.fillStyle = `rgb(${CORE})`;
  const unit = Math.min(W, H);
  for (const p of sparks) {
    const s = stars[p.star];
    const age = (now - p.born) / 1000;
    const out = ease(clamp(age / 1.8));
    const drift = Math.sin(now / 2000 + p.phase) * 3;
    const x = s.x + Math.cos(p.angle) * (p.dist * unit * out + drift);
    const y = s.y + Math.sin(p.angle) * (p.dist * unit * out + drift);
    const tw = 0.5 + 0.5 * Math.sin(now / 1000 * p.speed + p.phase);
    const flash = Math.max(0, 1 - age / 0.6);
    ctx.globalAlpha = Math.min(1, 0.2 + 0.45 * tw + flash);
    ctx.fillRect(x, y, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

// 작은 별(학생 글). 오므렸을 때: 작고 희미한 금빛 무리(첫 화면부터 보임).
// 펼쳤을 때: 누를 수 있게 크고 밝게. 읽은 글은 더 밝게, 지금 카드로 떠 있는 글은 가장 크게
function drawNotes(now, e) {
  const fade = 1 - 0.5 * ease(clamp((e - BOOM - 2) / 4)); // 은하수가 생기면 살짝 물러남
  ctx.fillStyle = `rgb(${CORE})`;
  ctx.strokeStyle = `rgb(${CORE})`;
  ctx.lineWidth = 1.2;
  ctx.shadowColor = LINE;
  for (const p of notes) {
    const s = stars[p.star];
    const { x, y } = notePos(p);
    const tw = 0.5 + 0.5 * Math.sin(now / 1000 * p.speed + p.phase);
    const size = 1.1 + s.open * 2.2 + (p === cardNote ? 1.5 : 0);
    // 펼친 고리에서 읽은 글은 '흐린 빈 고리(○)', 안 읽은 글은 '밝게 반짝이는 점(●)'
    // → 밝기만이 아니라 모양도 달라서 어떤 글을 읽었는지 한눈에 구분된다(작은 화면·어두운 화면에서도)
    const done = p.read && p !== cardNote && s.open > 0.5;
    ctx.globalAlpha = Math.min(1, (done ? 0.35 : 0.4 + 0.3 * tw + s.open * 0.4) * fade * s.fade);
    ctx.shadowBlur = done ? 0 : 4 + s.open * 8;
    ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2);
    if (done) ctx.stroke(); else ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function drawGalaxy(now, e) {
  if (e < BOOM) return;
  const last = stars[stars.length - 1];
  const cx = W * 0.5, cy = H * 0.475;
  const ringSpeed = Math.hypot(W, H) / 2.5;
  const spin = Math.max(0, e - BOOM - 1) * 0.012;

  const ringR = (e - BOOM) * ringSpeed;
  const ringA = 0.6 * (1 - clamp((e - BOOM) / 3));
  if (ringA > 0) {
    ctx.strokeStyle = `rgba(255,225,170,${ringA})`;
    ctx.lineWidth = 2;
    ctx.shadowColor = LINE; ctx.shadowBlur = 20;
    ctx.beginPath(); ctx.arc(last.x, last.y, ringR, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
  }

  const g = ease(clamp((e - BOOM - 2) / 5));
  if (g > 0) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(-0.75 * H, 0.9 * W) + spin);
    ctx.scale(1, 0.18);
    const R = Math.hypot(0.9 * W, 0.75 * H) / 2;
    const band = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    band.addColorStop(0, `rgba(255,215,160,${0.28 * g})`);
    band.addColorStop(0.4, `rgba(240,180,120,${0.11 * g})`);
    band.addColorStop(1, 'rgba(240,180,120,0)');
    ctx.fillStyle = band;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = '#fff1dc';
  for (const p of galaxy) {
    const sx = p.sx * W, sy = p.sy * H;
    const t = e - (BOOM + Math.hypot(sx - last.x, sy - last.y) / ringSpeed); // 고리가 자기 자리에 닿은 뒤 지난 초
    if (t < 0) continue;
    const m = ease(clamp(t / 4.5));
    const [x, y] = swirl(sx - cx, sy - cy, p.gx * W - cx, p.gy * H - cy, m, spin);
    const tw = 0.5 + 0.5 * Math.sin(now / 1000 * p.speed + p.phase);
    ctx.globalAlpha = clamp(t / 0.4) * (0.25 + 0.6 * tw);
    ctx.fillRect(cx + x, cy + y, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function swirl(sx, sy, tx, ty, m, spin) {
  [tx, ty] = rotate(tx, ty, spin);
  return rotate(mix(sx, tx, m), mix(sy, ty, m), Math.sin(Math.PI * m) * 1.3);
}

function drawLine(now, e) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.6;
  ctx.shadowColor = LINE;
  ctx.shadowBlur = 8;
  ctx.globalAlpha = 1 - gathered;
  segStart.forEach((st, k) => {
    if (st === null) return;
    strokeCurve(k, 0, ease(clamp((now - st) / 900)));
  });
  ctx.globalAlpha = 1;

  if (e >= FLOW_AT) {
    let left = Math.min((e - FLOW_AT) / FLOW, 1) * writingLen;
    ctx.strokeStyle = '#fff3dc';
    ctx.lineWidth = 2.4;
    ctx.shadowBlur = 16;
    let head = null;
    for (const w of writing) {
      if (left <= 0) break;
      const L = Math.min(left, w.len);
      strokePath(w, L);
      if (L < w.len) head = pointAt(w, L);
      left -= w.len;
    }
    if (head) {
      ctx.fillStyle = '#fff';
      ctx.shadowBlur = 25;
      ctx.beginPath(); ctx.arc(head.x, head.y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.shadowBlur = 0;
}

function drawStars(now, e) {
  // 달 라벨: 누를 곳을 알려 주는 글자라 잘 읽혀야 한다(돋보기 없이). 폰 최소 14px
  const fs = Math.max(14, Math.min(W, H) * 0.036); // 상한 없이 화면에 비례 (큰 화면에서도 별 간격과 함께 커지게)
  const n = stars.length;
  const door = doorOpen();
  ctx.font = `500 ${fs}px Paperlogy, sans-serif`; // 300(얇은 글씨)은 어두운 배경에서 흐려 보여 500으로
  ctx.textAlign = 'center';
  stars.forEach((s, i) => {
    const on = s.lit ? ease(clamp((now - s.litAt) / 600)) : 0;
    let tw = 0.5 + 0.5 * Math.sin(now / 600 + i);
    // 2027 문: 잠겨 있으면 깜빡이지 않고 흐리게(dim), 열리면 다른 별보다 크게 숨 쉼(pulse)
    const isDoor = i === n - 1 && !s.lit;
    const dim = (isDoor && !door ? 0.45 : 1) * s.fade; // 잠긴 2027 문, 또는 다른 달이 펼쳐졌을 때 흐리게
    if (isDoor && !door) tw = 0;
    const pulse = isDoor && door ? 0.5 + 0.5 * Math.sin(now / 350) : 0;

    const hit = e - FLOW_AT - FLOW * s.f;
    const flash = i < n - 1 && hit > 0 && hit < 0.8 ? 1 - hit / 0.8 : 0;
    const burst = i === n - 1 && e > BOOM ? Math.sin(Math.PI * clamp((e - BOOM) / 1.2)) : 0;
    const r = 2.2 + on * 1.8 + flash * 2 + pulse * 1.2;

    if (flash > 0) {
      ctx.strokeStyle = `rgba(255,225,170,${flash * 0.8})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(s.x, s.y, 6 + (1 - flash) * 40, 0, Math.PI * 2); ctx.stroke();
    }

    const R = r * 6 + burst * 110 + flash * 20 + pulse * 14;
    const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, R);
    glow.addColorStop(0, `rgba(${GLOW},${dim * Math.min(1, 0.15 + tw * 0.08 + on * 0.4 + burst * 0.6 + flash * 0.4 + pulse * 0.35)})`);
    glow.addColorStop(1, `rgba(${GLOW},0)`);
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(s.x, s.y, R, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = `rgba(${CORE},${dim * Math.min(1, 0.4 + tw * 0.15 + on * 0.45 + pulse * 0.3)})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, r + burst * 6, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = `rgba(240,226,205,${dim * (0.75 + on * 0.2) * (1 - gathered)})`; // 달 라벨: 꺼진 별 75%, 켜지면 95%
    ctx.fillText(config.items[i].month, s.x, s.y + r + fs * 1.6);
  });
}

function drawMeteor(now, e) {
  if (e < BOOM + 7) return;
  if (!meteor && Math.random() < 0.006) meteor = { x: W * (0.3 + Math.random() * 0.7), y: H * Math.random() * 0.4, born: now };
  if (!meteor) return;
  const t = (now - meteor.born) / 900;
  if (t > 1) { meteor = null; return; }
  const len = Math.min(W, H) * 0.3;
  const hx = meteor.x - len * 1.5 * t, hy = meteor.y + len * 1.1 * t;
  const tail = ctx.createLinearGradient(hx, hy, hx + len * 0.5, hy - len * 0.37);
  tail.addColorStop(0, `rgba(255,250,240,${Math.sin(Math.PI * t)})`);
  tail.addColorStop(1, 'rgba(255,250,240,0)');
  ctx.strokeStyle = tail;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + len * 0.5, hy - len * 0.37); ctx.stroke();
}

function typeFinale(t) {
  document.body.classList.add('finale');
  const msg = config.finalMessage;
  const n = Math.min(msg.length, Math.floor(t * 12));
  const el = document.querySelector('#finale .msg');
  if (el.textContent.length !== n) el.textContent = msg.slice(0, n);
  if (n === msg.length) document.body.classList.add('typed');
}

// ---------- 곡선 도구 (공개판과 같음) ----------
function curve(k) { return catmull(stars, k); }

function catmull(pts, k) {
  const p0 = pts[Math.max(k - 1, 0)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(k + 2, pts.length - 1)];
  return [
    p1,
    { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 },
    { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 },
    p2,
  ];
}

function bezier([a, b, c, d], t) {
  const u = 1 - t;
  return {
    x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
    y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
  };
}

function strokeCurve(k, from, to) {
  const c = curve(k), N = 24;
  ctx.beginPath();
  for (let j = 0; j <= N; j++) {
    const p = bezier(c, from + (to - from) * j / N);
    if (j === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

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

function pointAt(w, L) {
  let j = 1;
  while (j < w.pts.length - 1 && w.cum[j] < L) j++;
  const a = w.pts[j - 1], b = w.pts[j];
  const t = clamp((L - w.cum[j - 1]) / (w.cum[j] - w.cum[j - 1] || 1));
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) };
}

function strokePath(w, L) {
  ctx.beginPath();
  ctx.moveTo(w.pts[0].x, w.pts[0].y);
  for (let j = 1; j < w.pts.length && w.cum[j] <= L; j++) ctx.lineTo(w.pts[j].x, w.pts[j].y);
  const end = pointAt(w, L);
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
}

// ---------- 작은 계산 도구 ----------
function mix(a, b, t) { return a + (b - a) * t; }
function clamp(v) { return Math.min(1, Math.max(0, v)); }
function ease(t) { return t * t * (3 - 2 * t); }
function gauss() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()); }
function rotate(x, y, a) { return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; }

start();
