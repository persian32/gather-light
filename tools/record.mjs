// 「빛을 모으다」 자동 재생(?auto=1)을 프레임 단위로 찍어 1080×1920 mp4로 만든다.
// 왜 화면 녹화가 아니라 이렇게? 페이지의 시계(performance.now·setTimeout·rAF·CSS 애니메이션)를
// 가짜 시계로 바꿔 1/30초씩 직접 넘기면서 한 장씩 찍으면, 컴퓨터가 느려도 끊김·밀림이 없다.
// 사용법(README "영상 만들기" 참고): node record.mjs <주소> <출력.mp4> [초]
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';

const [url, out, secArg] = process.argv.slice(2);
const FPS = 30, SECONDS = Number(secArg || 50);

// 페이지보다 먼저 실행되는 가짜 시계
const fakeClock = () => {
  let V = 0, nextId = 1;
  const base = Date.now();
  let timers = [], rafs = [];
  performance.now = () => V;
  Date.now = () => base + V;
  window.setTimeout = (fn, ms = 0, ...a) => { const id = nextId++; timers.push({ id, at: V + ms, fn: () => fn(...a) }); return id; };
  window.clearTimeout = id => { timers = timers.filter(t => t.id !== id); };
  window.requestAnimationFrame = fn => { const id = nextId++; rafs.push({ id, fn }); return id; };
  window.cancelAnimationFrame = id => { rafs = rafs.filter(r => r.id !== id); };
  // 시계를 dt(ms)만큼 넘긴다: 그 사이 예약된 타이머를 시간 순서대로 실행 → rAF 한 번 → CSS 애니메이션 맞추기
  window.__advance = dt => {
    const target = V + dt;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      if (!timers.length || timers[0].at > target) break;
      const t = timers.shift(); V = t.at; t.fn();
    }
    V = target;
    const now = rafs; rafs = [];
    now.forEach(r => r.fn(V));
    // CSS 전환·애니메이션은 브라우저 실제 시계로 돌기 때문에, 처음 본 순간을 시작점으로 잡고 가짜 시계에 맞춰 멈춘 채 위치를 지정
    for (const a of document.getAnimations()) {
      if (a.__done) continue; // 로딩 중에 생겨서 이미 끝낸 효과는 건드리지 않음
      if (a.__start === undefined) { a.__start = V; a.pause(); }
      a.currentTime = V - a.__start;
    }
  };
};

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 }); // 540×960 × 2배 = 1080×1920
await page.addInitScript(fakeClock);
await page.goto(url);
// config·코드 글자·글꼴은 실제 네트워크라서 다 불러온 뒤에 시계를 돌린다
await page.waitForFunction(() => document.getElementById('code').textContent.length > 1000 && document.fonts.status === 'loaded');

// 로딩 중에 생긴 CSS 전환(예: 서명이 사라지는 1.5초)은 실제 브라우저에선 로딩에 묻혀 안 보인다 → 녹화 전에 끝난 상태로
await page.evaluate(() => document.getAnimations().forEach(a => {
  if (a.effect.getComputedTiming().iterations !== Infinity) { a.finish(); a.__done = true; }
}));

const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });

const total = FPS * SECONDS;
for (let f = 0; f < total; f++) {
  await page.evaluate(dt => window.__advance(dt), 1000 / FPS);
  const img = await page.screenshot({ type: 'jpeg', quality: 95 });
  if (!ff.stdin.write(img)) await new Promise(r => ff.stdin.once('drain', r));
  if (f % 150 === 0) console.log(`${(f / FPS).toFixed(0)}초 / ${SECONDS}초`);
}
ff.stdin.end();
await new Promise(r => ff.on('close', r));
await browser.close();
console.log('완료:', out);
