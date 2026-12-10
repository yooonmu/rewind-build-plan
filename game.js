const UPG = [
  { id: 'whet',    name: '숫돌',       cost: [20, 30, 40], max: 3, desc: '공격력 +5' },
  { id: 'vital',   name: '든든한 갑옷', cost: [20, 30, 40], max: 3, desc: '최대 체력 +50' },
  { id: 'shield',  name: '방패',       cost: [30], max: 1, desc: '강타 피해 절반' },
  { id: 'leech',   name: '흡혈 문양',   cost: [30, 50], max: 2, desc: '공격마다 체력 +5' },
  { id: 'rage',    name: '궁지의 힘',   cost: [40], max: 1, desc: '체력 절반 이하: 공격력 2배' },
  { id: 'counter', name: '되받아치기', cost: [20], max: 1, need: 'shield', desc: '강타를 막으면 적에게 50' },
  { id: 'glove',   name: '가벼운 장갑', cost: [60], max: 1, desc: '공격 속도 1회/s → 2회/s' },
  { id: 'sweep',   name: '휩쓸기',     cost: [50], max: 1, desc: '공격이 모든 적에게 맞는다' }
];
// 같은 강화는 살수록 비싸진다. cost[k]가 k+1번째 가격.
const spentOf = b => UPG.reduce((s, u) => s + u.cost.slice(0, b[u.id] || 0).reduce((x, y) => x + y, 0), 0);
const ogre = (name, hp, slam, size) => [{ name, hp, hit: 10, slam, spr: 'ogre', size }];
const within = s => ({ label: s + '초 안에 끝내기', ok: r => r.endTick <= s * 10, show: r => (r.endTick / 10).toFixed(1) + '초' });
const STAGES = [
  { id: '1-2', name: '어린 오우거', budget: 90, limit: 300, foes: ogre('어린 오우거', 350, 0, 180),
    items: ['whet', 'vital'], fresh: ['whet', 'vital'], keep: 40, third: within(20), answer: { whet: 2 } },
  { id: '1-5', name: '철갑 오우거', budget: 120, limit: 300, foes: ogre('철갑 오우거', 450, 50, 205),
    items: ['whet', 'vital', 'shield', 'leech', 'rage'], fresh: ['shield', 'leech', 'rage'], keep: 20,
    third: within(25), answer: { whet: 2, vital: 1, leech: 1 } },
  { id: '1-9', name: '오우거 대장', budget: 160, limit: 300, foes: ogre('오우거 대장', 900, 60, 230),
    items: ['whet', 'vital', 'shield', 'leech', 'rage', 'counter', 'glove'], fresh: ['counter', 'glove'], keep: 30,
    third: { label: '체력 70 이상 남기기', ok: r => r.heroHp >= 70, show: r => '체력 ' + r.heroHp }, answer: { whet: 1, vital: 1, leech: 1, glove: 1 } },
  { id: '2-1', name: '고블린 넷', budget: 110, limit: 300,
    foes: [1, 2, 3, 4].map(k => ({ name: '고블린 ' + k, hp: 150, hit: 5, slam: 0, spr: 'goblin', size: 108 })),
    items: ['whet', 'vital', 'shield', 'leech', 'rage', 'counter', 'glove', 'sweep'], fresh: ['sweep'], keep: 40,
    third: within(10), answer: { whet: 1, sweep: 1 } }
];

// 시간 단위는 틱(0.1초). 난수 없음: 같은 구성은 항상 같은 결과.
// 기본: 내 체력 100, 1초마다 공격력 10으로 맨 앞의 적을 공격. 적은 각자 2초마다 hit, 6초째에는 hit 대신 slam.
function simulate(stage, lv) {
  const n = id => lv[id] || 0;
  const max = 100 + 50 * n('vital');
  const base = 10 + 5 * n('whet');
  const every = n('glove') ? 5 : 10;
  let hero = max, raged = false;
  const foes = stage.foes.map(f => f.hp);
  const frames = [{ hero, foes: foes.slice(), rage: false }];
  const events = [], hits = [], heals = [];
  let result = 'timeout', endTick = stage.limit;
  const strike = (i, d, t) => {
    if (i < 0 || foes[i] <= 0) return;
    foes[i] = Math.max(0, foes[i] - d);
    hits.push({ t, to: i, d });
    if (foes[i] === 0 && stage.foes.length > 1) events.push({ t, kind: 'kill', text: stage.foes[i].name + ' 쓰러짐' });
  };
  for (let t = 1; t <= stage.limit; t++) {
    if (t % every === 0) {
      const on = n('rage') > 0 && hero <= max / 2;
      if (on !== raged) { raged = on; events.push({ t, kind: on ? 'rage' : 'calm', text: on ? '궁지의 힘 켜짐' : '궁지의 힘 꺼짐' }); }
      const d = base * (on ? 2 : 1);
      if (n('sweep')) foes.forEach((h, i) => strike(i, d, t)); else strike(foes.findIndex(h => h > 0), d, t);
      const was = hero;
      hero = Math.min(max, hero + 5 * n('leech'));
      if (hero > was) heals.push({ t, d: hero - was });
    }
    stage.foes.forEach((f, i) => {
      if (foes[i] <= 0 || hero <= 0) return;
      if (f.slam && t % 60 === 0) {
        const d = n('shield') ? f.slam / 2 : f.slam;
        hero = Math.max(0, hero - d);
        hits.push({ t, to: 'hero', d, by: i, slam: true });
        events.push({ t, kind: 'slam', text: (n('shield') ? '강타를 막음 -' : '강타 -') + d });
        if (hero > 0 && n('counter')) { strike(i, 50, t); events.push({ t, kind: 'counter', text: '되받아치기 50' }); }
      } else if (t % 20 === 0) {
        hero = Math.max(0, hero - f.hit);
        hits.push({ t, to: 'hero', d: f.hit, by: i });
      }
    });
    frames.push({ hero, foes: foes.slice(), rage: raged });
    if (foes.every(h => h <= 0)) { result = 'win'; endTick = t; events.push({ t, kind: 'win', text: '모두 쓰러뜨림' }); break; }
    if (hero <= 0) { result = 'lose'; endTick = t; events.push({ t, kind: 'lose', text: '쓰러짐' }); break; }
  }
  return { result, endTick, frames, events, hits, heals, heroHp: hero, foeHp: foes.reduce((a, b) => a + b, 0), heroMax: max };
}

const $ = id => document.getElementById(id);
const sec = k => (k / 10).toFixed(1);
const sum = a => a.reduce((x, y) => x + y, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// 저장소가 막힌 환경(파일로 직접 열기, 샌드박스 패널)에서는 저장 없이 그대로 동작한다
const store = {
  get(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch (e) { return fallback; } },
  set(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 저장 불가 */ } }
};

// 시트 한 칸의 크기(cw×ch)와 동작별 그림 크기. 모든 동작은 칸 아래 가운데에 맞춰져 있다.
const SPR = {
  hero:   { img: 'hero.png',   cw: 410, ch: 350, cells: [[255, 342], [325, 337], [368, 317], [276, 288], [283, 323], [402, 128]] },
  ogre:   { img: 'ogre.png',   cw: 401, ch: 374, cells: [[329, 311], [286, 332], [364, 269], [260, 366], [284, 318], [393, 143]] },
  goblin: { img: 'goblin.png', cw: 393, ch: 292, cells: [[287, 272], [245, 267], [385, 233], [310, 202], [311, 284], [341, 128]] }
};
// ALT: 검투사는 막기, 오우거는 강타 준비, 고블린은 웅크리기
const IDLE = 0, WINDUP = 1, ATTACK = 2, ALT = 3, HURT = 4, DEAD = 5;
const ARENA_H = 440, FLOOR = 34, HERO_X = 285, HERO_H = 150, AFTER = 8;
const T_HERO = { pre: 3, dash: 1.1, hold: 1.8, back: 1.8 };
const T_FAST = { pre: 1.7, dash: 0.8, hold: 1.2, back: 1.1 };
const T_GUARD = { pre: 3, dash: 1.1, hold: 3.2, back: 1.8, guard: true };
const T_GUARD_FAST = { pre: 1.7, dash: 0.8, hold: 2.2, back: 1.1, guard: true };
const T_FOE = { pre: 3, dash: 0.8, hold: 2, back: 1.6 };
const T_SLAM = { pre: 10, dash: 1, hold: 2.8, back: 2.2 };
const MARK = { rage: '#6fbf7c', calm: '#bdb1a1', counter: '#e3b54a', slam: '#e0694f', kill: '#efe6d8', win: '#e3b54a', lose: '#efe6d8' };
const SPARK = ['#fff6d0', '#ffd866', '#ff9a3c'], BLOOD = ['#ff5a3c', '#c0281c', '#ffb09a'], SAND = ['#d9a35a', '#b9803e', '#f0c98a'];

const sfx = (() => {
  let ac = null, out = null;
  const lastAt = {};
  const tone = (type, f0, f1, dur, vol, at = 0) => {
    const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(f0, s);
    o.frequency.exponentialRampToValueAtTime(f1, s + dur);
    g.gain.setValueAtTime(vol, s);
    g.gain.exponentialRampToValueAtTime(0.001, s + dur);
    o.connect(g).connect(out);
    o.start(s);
    o.stop(s + dur + 0.02);
  };
  const noise = (dur, vol, cut) => {
    const len = Math.ceil(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = vol;
    src.connect(f).connect(g).connect(out);
    src.start();
  };
  // gap: 빠른 배속에서 같은 소리가 겹쳐 뭉개지지 않게 하는 최소 간격(ms)
  const make = (name, gap, fn) => () => {
    if (api.muted) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ac) { ac = new AC(); out = ac.createGain(); out.gain.value = 0.45; out.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume();
    const now = performance.now();
    if (now - (lastAt[name] || -1e9) < gap) return;
    lastAt[name] = now;
    fn();
  };
  const api = {
    muted: false,
    click: make('click', 30, () => tone('square', 520, 390, 0.05, 0.1)),
    buy: make('buy', 30, () => { tone('square', 880, 880, 0.06, 0.14); tone('square', 1320, 1320, 0.1, 0.14, 0.06); }),
    refund: make('refund', 30, () => { tone('square', 660, 660, 0.06, 0.12); tone('square', 440, 440, 0.09, 0.12, 0.06); }),
    hit: make('hit', 70, () => { noise(0.07, 0.5, 2600); tone('square', 220, 90, 0.08, 0.16); }),
    hurt: make('hurt', 70, () => { noise(0.08, 0.45, 1200); tone('sawtooth', 160, 70, 0.1, 0.18); }),
    slam: make('slam', 100, () => { noise(0.3, 0.9, 700); tone('sine', 120, 38, 0.36, 0.7); }),
    block: make('block', 100, () => { noise(0.06, 0.3, 5000); tone('square', 900, 500, 0.09, 0.2); tone('triangle', 1800, 1200, 0.14, 0.16); }),
    warn: make('warn', 300, () => { tone('square', 300, 300, 0.07, 0.1); tone('square', 300, 300, 0.07, 0.1, 0.14); }),
    fall: make('fall', 100, () => { noise(0.2, 0.5, 420); tone('sine', 90, 45, 0.22, 0.4); }),
    star: [784, 988, 1319].map((f, j) => make('star' + j, 30, () => { tone('square', f, f, 0.14, 0.16); tone('triangle', f * 2, f * 2, 0.2, 0.12); })),
    win: make('win', 300, () => [523, 659, 784, 1047].forEach((f, j) => tone('square', f, f, 0.16, 0.14, j * 0.09))),
    lose: make('lose', 300, () => [392, 311, 233].forEach((f, j) => tone('sawtooth', f, f * 0.94, 0.26, 0.14, j * 0.2)))
  };
  return api;
})();

// view: 지금 보이는 화면. seen: 재생해서 실제로 본 가장 늦은 시각. 그래프·결과·되감기는 여기까지만 허용한다.
let view = 'Title', stage = STAGES[0], lv = {}, sim, cue, popList, t = 0, seen = 0, playing = false, speed = 1, last = null;
let dirty = true, freeze = 0, heroNow = HERO_X, parts = [], shake = { end: 0, amp: 0, dur: 1 }, fxLast = 0, timers = [], rwTimer = 0;
const best = store.get('rewind-build-stars', {});
const cache = {};
const ctx = $('fxCanvas').getContext('2d');

const n = id => lv[id] || 0;
const spent = () => spentOf(lv);
const goalsMet = () => { const win = sim.result === 'win'; return [win, win && stage.budget - spent() >= stage.keep, win && stage.third.ok(sim)]; };
const foeTotal = () => sum(stage.foes.map(f => f.hp));
const slamOf = () => Math.max(...stage.foes.map(f => f.slam));
const foeX = i => stage.foes.length > 1 ? 510 + i * 86 : 615;
const scaleOf = (kind, size) => size / SPR[kind].cells[IDLE][1];
// 검투사가 i번 적 앞까지 달려드는 거리. 적 그림은 무기가 앞으로 나와 있어 몸통은 가운데보다 조금 뒤에 있다.
const dashTo = i => {
  const f = stage.foes[i];
  return foeX(i) - SPR[f.spr].cells[IDLE][0] * scaleOf(f.spr, f.size) * 0.28 - HERO_X - SPR.hero.cells[ATTACK][0] * scaleOf('hero', HERO_H) / 2;
};
const targetAt = k => Math.max(0, sim.frames[Math.max(0, k - 1)].foes.findIndex(h => h > 0));
// 매 프레임 불리므로, 내용이 바뀐 때만 DOM을 건드린다
const put = (id, html) => { if (cache[id] !== html) { cache[id] = html; $(id).innerHTML = html; } };
const say = (id, text) => { if (cache[id] !== text) { cache[id] = text; $(id).textContent = text; } };
// map에 기록된 사건 중 tt 직전 w틱 안에 있는 것이 얼마나 지났는지. 없으면 Infinity.
const since = (map, tt, w) => { for (let k = Math.floor(tt); k >= 1 && tt - k < w; k--) if (map.has(k)) return tt - k; return Infinity; };

function sprStyle(kind, size, pose) {
  const S = SPR[kind], k = scaleOf(kind, size);
  return 'width:' + S.cw * k + 'px;height:' + S.ch * k + 'px;background-image:url(' + S.img + ');background-size:' + S.cw * k * 3 + 'px ' + S.ch * k * 2 + 'px;' +
    'background-position:' + -(pose % 3) * S.cw * k + 'px ' + -Math.floor(pose / 3) * S.ch * k + 'px';
}
function actorHtml(id, kind, size, z, mini) {
  const S = SPR[kind], k = scaleOf(kind, size), w = S.cells[IDLE][0] * k;
  return '<div class="actor" id="' + id + '" style="z-index:' + z + '"><i class="shadow" style="left:' + -w * 0.55 + 'px;width:' + w * 1.1 + 'px"></i>' +
    (mini ? '<div class="mini" style="bottom:' + (size + 12) + 'px"><i></i></div>' : '') +
    '<i class="spr" style="' + sprStyle(kind, size, IDLE) + ';left:' + -S.cw * k / 2 + 'px;bottom:' + -4 * k + 'px"></i></div>';
}

// 전투 기록에서 연출에 필요한 것만 뽑아 둔다(누가 몇 틱에 때리고 맞고 쓰러지는지).
function prep() {
  sim = simulate(stage, lv);
  cue = {
    every: n('glove') ? 5 : 10, tEnd: sim.endTick + AFTER, heroHit: new Map(), heal: new Map(), guardAt: new Set(),
    foeHit: stage.foes.map(() => new Map()), foeAtk: stage.foes.map(() => new Map()),
    death: stage.foes.map((f, i) => sim.frames.findIndex(fr => fr.foes[i] <= 0)),
    heroDeath: sim.result === 'lose' ? sim.endTick : -1
  };
  sim.hits.forEach(h => {
    if (h.to === 'hero') {
      const e = cue.heroHit.get(h.t) || { d: 0, slam: false };
      e.d += h.d; e.slam = e.slam || !!h.slam;
      cue.heroHit.set(h.t, e);
      cue.foeAtk[h.by].set(h.t, h.slam ? 'slam' : 'hit');
      if (h.slam && n('shield')) cue.guardAt.add(h.t);
    } else cue.foeHit[h.to].set(h.t, (cue.foeHit[h.to].get(h.t) || 0) + h.d);
  });
  sim.heals.forEach(h => cue.heal.set(h.t, h.d));
  popList = [];
  cue.heroHit.forEach((h, k) => popList.push({ t: k, who: 'hero', text: (cue.guardAt.has(k) ? '막음 ' : '') + '-' + h.d, cls: cue.guardAt.has(k) ? 'ok' : h.slam ? 'big' : 'me' }));
  cue.foeHit.forEach((m, i) => m.forEach((d, k) => popList.push({ t: k, who: i, text: '-' + d, cls: 'it' })));
  cue.heal.forEach((d, k) => popList.push({ t: k, who: 'hero', text: '+' + d, cls: 'heal', side: -52 }));
}

// 시각 tt가 공격 흐름의 어디인지: 준비(pre) → 달려듦(dash) → 휘두름(hold) → 돌아옴(back).
// timing(k)는 k틱에 공격이 있으면 그 길이 표를, 없으면 null을 준다. 시각만으로 정해지므로 되감아도 같은 자세가 나온다.
function swing(tt, period, timing) {
  const k0 = Math.floor(tt / period) * period, k1 = k0 + period, a = tt - k0, b = k1 - tt;
  const T1 = timing(k1), T0 = timing(k0);
  if (T1 && b <= T1.dash) return { k: k1, T: T1, phase: 'dash', go: (1 - b / T1.dash) ** 2 };
  if (T1 && b <= T1.pre) return { k: k1, T: T1, phase: 'pre', p: 1 - (b - T1.dash) / (T1.pre - T1.dash) };
  if (T0 && a < T0.hold) return { k: k0, T: T0, phase: 'hold', a };
  if (T0 && a < T0.hold + T0.back) return { k: k0, T: T0, phase: 'back', a, go: 1 - (a - T0.hold) / T0.back };
  return null;
}
const heroTiming = k => k < cue.every || k > sim.endTick ? null
  : cue.guardAt.has(k) ? (cue.every === 5 ? T_GUARD_FAST : T_GUARD) : cue.every === 5 ? T_FAST : T_HERO;

// cut: 휘두르는 그림이 보이기 시작한 뒤 지난 시간(없으면 -1). 베는 궤적을 그릴 때 쓴다.
function heroPose(tt) {
  if (cue.heroDeath >= 0 && tt >= cue.heroDeath) {
    const a = tt - cue.heroDeath;
    return { pose: a < 1.4 ? HURT : DEAD, x: dashTo(targetAt(cue.heroDeath)) - 30 * Math.min(1, a / 1.4), y: 0, cut: -1 };
  }
  const s = swing(tt, cue.every, heroTiming);
  if (!s) return { pose: IDLE, x: 0, y: 0, cut: -1 };
  const dist = dashTo(targetAt(s.k)), guard = s.T.guard, hurt = cue.heroHit.has(s.k) && !guard;
  if (s.phase === 'pre') return { pose: WINDUP, x: -8 * s.p, y: 0, cut: -1 };
  if (s.phase === 'dash') return { pose: s.go < 0.3 ? WINDUP : guard ? ALT : ATTACK, x: dist * s.go, y: -12 * Math.sin(s.go * Math.PI), cut: -1 };
  if (s.phase === 'hold') {
    const wait = guard ? s.T.hold * 0.55 : 0;
    if (guard && (s.a < wait || !n('counter'))) return { pose: ALT, x: dist - 10 * Math.max(0, 1 - s.a), y: 0, cut: -1 };
    const hit = hurt && s.a >= 0.9;
    return { pose: hit ? HURT : ATTACK, x: dist - (hit ? 12 : 0), y: 0, cut: hit ? -1 : s.a - wait, k: s.k };
  }
  return { pose: hurt && s.a < s.T.hold + 0.5 ? HURT : IDLE, x: dist * s.go, y: -10 * Math.sin(s.go * Math.PI), cut: -1 };
}

function foePose(i, tt) {
  const foe = stage.foes[i], d = cue.death[i];
  if (d >= 0 && tt >= d) { const a = tt - d; return { pose: a < 1.4 ? HURT : DEAD, x: 22 * Math.min(1, a / 1.4), charge: 0 }; }
  // 여럿일 때 한 덩어리로 움직이지 않게 뒤쪽 적은 조금씩 늦게 움직인다
  const s = swing(tt - i * 0.4, 20, k => { const kind = cue.foeAtk[i].get(k); return kind === 'slam' ? T_SLAM : kind ? T_FOE : null; });
  if (s) {
    const slam = s.T === T_SLAM, reach = slam ? 46 : 28;
    if (s.phase === 'pre') return { pose: slam || (foe.spr === 'goblin' && s.p < 0.5) ? ALT : WINDUP, x: 6 * s.p + (slam ? Math.sin(tt * 7) * 2 * s.p : 0), charge: slam ? s.p : 0 };
    if (s.phase === 'dash') return { pose: s.go < 0.3 ? (slam ? ALT : WINDUP) : ATTACK, x: -reach * s.go, charge: slam ? 1 : 0 };
    if (s.phase === 'hold') return { pose: ATTACK, x: -reach, charge: 0 };
    return { pose: IDLE, x: -reach * s.go, charge: 0 };
  }
  const a = since(cue.foeHit[i], tt, 2);
  return a < 2 ? { pose: HURT, x: 9 * (1 - a / 2), charge: 0 } : { pose: IDLE, x: 0, charge: 0 };
}

function paint(el, kind, size, pose, x, y, breath, filter) {
  const S = SPR[kind], k = scaleOf(kind, size), spr = el.lastChild;
  el.style.transform = 'translateX(' + x.toFixed(1) + 'px)';
  spr.style.backgroundPosition = -(pose % 3) * S.cw * k + 'px ' + -Math.floor(pose / 3) * S.ch * k + 'px';
  spr.style.transform = 'translateY(' + y.toFixed(1) + 'px) scaleY(' + (pose === IDLE ? 1 + 0.018 * Math.sin(breath) : 1).toFixed(3) + ')';
  spr.style.filter = filter;
}

function drawActors(tt, f, now) {
  // 시작 전에는 실제 시간으로 숨을 쉬고, 전투 중에는 전투 시각에 묶인다(멈추면 같이 멈춘다)
  const breath = t === 0 && !playing ? now / 420 : tt * 0.6;
  const h = heroPose(tt);
  heroNow = HERO_X + h.x;
  paint($('aHero'), 'hero', HERO_H, h.pose, heroNow, h.y, breath,
    (since(cue.heroHit, tt, 0.9) < 0.9 ? 'brightness(2.6) ' : '') + (f.rage ? 'drop-shadow(0 0 6px #ff3b1f) drop-shadow(0 0 2px #ff3b1f)' : ''));
  let danger = false;
  stage.foes.forEach((foe, i) => {
    const p = foePose(i, tt), el = $('aFoe' + i), mini = el.querySelector('.mini');
    if (p.charge > 0) danger = true;
    paint(el, foe.spr, foe.size, p.pose, foeX(i) + p.x, 0, breath + i,
      since(cue.foeHit[i], tt, 0.9) < 0.9 ? 'brightness(2.6)' : p.pose === DEAD ? 'brightness(.55)' : p.charge ? 'drop-shadow(0 0 ' + Math.round(p.charge * 10) + 'px #ff3b1f)' : '');
    if (mini) { mini.style.visibility = f.foes[i] > 0 ? 'visible' : 'hidden'; mini.firstChild.style.width = f.foes[i] / foe.hp * 100 + '%'; }
  });
  $('arena').classList.toggle('danger', danger);

  const sl = $('slash');
  if (h.cut >= 0 && h.cut < 1.2) {
    const before = sim.frames[h.k - 1].foes, first = targetAt(h.k), foe = stage.foes[first];
    const span = n('sweep') ? foeX(before.reduce((m, hp, i) => hp > 0 ? i : m, first)) - foeX(first) : 0;
    sl.style.left = foeX(first) - 70 + 'px';
    sl.style.top = ARENA_H - FLOOR - foe.size * 0.62 - 50 + 'px';
    sl.style.transform = 'translateX(' + h.cut * 16 + 'px) scale(' + (108 + span) / 108 + ',' + (span ? 1.25 : 1) + ')';
    sl.style.opacity = 1 - h.cut / 1.2;
  } else sl.style.opacity = 0;

  put('popLayer', popList.filter(p => tt >= p.t && tt - p.t < 9).map(p => {
    const age = tt - p.t, hero = p.who === 'hero';
    const x = (hero ? HERO_X + heroPose(p.t + 0.5).x : foeX(p.who)) + (p.side || 0);
    const top = ARENA_H - FLOOR - (hero ? HERO_H : stage.foes[p.who].size) - 26 - age * 5 + (p.side ? 34 : 0);
    return '<span class="' + p.cls + '" style="left:' + x.toFixed(0) + 'px;top:' + top.toFixed(0) + 'px;opacity:' + Math.min(1, (9 - age) / 3).toFixed(2) +
      ';transform:translateX(-50%) scale(' + (1 + 0.6 * Math.max(0, 1 - age / 1.2)).toFixed(2) + ')">' + p.text + '</span>';
  }).join(''));
}

function drawSelect() {
  $('cards').innerHTML = STAGES.map((s, i) => {
    const f = s.foes[0], many = s.foes.length > 1, size = many ? 84 : 112 + i * 12, S = SPR[f.spr], k = scaleOf(f.spr, size);
    const pic = many
      ? s.foes.map((x, j) => '<i class="spr" style="' + sprStyle(f.spr, size, IDLE) + ';left:' + (4 + j * 40) + 'px;bottom:' + (8 + (j % 2) * 8) + 'px"></i>').join('')
      : '<i class="spr" style="' + sprStyle(f.spr, size, IDLE) + ';left:' + (248 - S.cw * k) / 2 + 'px;bottom:8px"></i>';
    const got = best[s.id] || 0;
    return '<button type="button" class="card" data-stage="' + i + '">' +
      '<span class="pic">' + pic + '</span>' +
      '<span class="id">' + s.id + '</span><span class="nm">' + s.name + '</span>' +
      '<span class="kv"><span>전투</span><b>1 대 ' + s.foes.length + '</b></span>' +
      '<span class="kv"><span>쓸 수 있는 돈</span><b>' + s.budget + 'G</b></span>' +
      '<span class="new"><span>새 강화</span>' + s.fresh.map(id => { const j = UPG.findIndex(u => u.id === id); return '<i class="ico" style="--c:' + j % 3 + ';--r:' + Math.floor(j / 3) + '" title="' + UPG[j].name + '"></i>'; }).join('') + '</span>' +
      '<span class="best" aria-label="받은 별 ' + got + '개">' + [0, 1, 2].map(j => '<i class="star' + (j < got ? ' lit' : '') + '"></i>').join('') + '</span>' +
      '</button>';
  }).join('');
}

function show(name) {
  ['Title', 'Select', 'Battle'].forEach(s => $('scr' + s).classList.toggle('on', s === name));
  view = name;
  playing = false;
  closeResult();
  if (name === 'Select') drawSelect();
}

function drawStage() {
  $('stId').textContent = stage.id;
  $('stName').textContent = stage.name;
  $('foeName').textContent = stage.name + (stage.foes.length > 1 ? ' · 각 체력 ' + stage.foes[0].hp : '');
  $('limit').textContent = '/ ' + sec(stage.limit) + '초';
  $('scrub').max = stage.limit;
  $('slamKey').style.display = slamOf() ? '' : 'none';
  $('shop').innerHTML = UPG.filter(u => stage.items.includes(u.id)).map(u => {
    const j = UPG.indexOf(u);
    return '<div class="item" data-id="' + u.id + '"><i class="ico" style="--c:' + j % 3 + ';--r:' + Math.floor(j / 3) + '"></i>' +
      '<div class="nm">' + u.name + (stage.fresh.includes(u.id) ? '<em>NEW</em>' : '') + '</div>' +
      '<div class="btns"><button type="button" class="btn" data-d="-1" aria-label="' + u.name + ' 하나 환불">−</button><button type="button" class="btn buy" data-d="1"></button></div>' +
      '<div class="ds">' + u.desc + '</div>' +
      '<div class="ladder" aria-label="구매 횟수별 가격">' + u.cost.map(c => '<span>' + c + '</span>').join('') + '</div></div>';
  }).join('');
  $('actors').innerHTML = actorHtml('aHero', 'hero', HERO_H, 20, false) +
    stage.foes.map((f, i) => actorHtml('aFoe' + i, f.spr, f.size, 19 - i, stage.foes.length > 1)).join('') + '<i id="slash" class="ico"></i>';
  let g = '';
  for (let k = 50; k < stage.limit; k += 50) {
    const x = k / stage.limit * 1000;
    g += '<line x1="' + x + '" x2="' + x + '" y1="0" y2="100" stroke="#2a2420" vector-effect="non-scaling-stroke"/>';
  }
  if (slamOf()) for (let k = 60; k <= stage.limit; k += 60) {
    const x = k / stage.limit * 1000;
    g += '<line x1="' + x + '" x2="' + x + '" y1="0" y2="100" stroke="#b3261a" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>';
  }
  $('grid').innerHTML = g;
}

function drawBuild() {
  const left = stage.budget - spent();
  $('money').textContent = left;
  $('budget').textContent = '/ ' + stage.budget + 'G';
  $('spentLbl').textContent = '쓴 돈 ' + spent() + 'G';
  document.querySelectorAll('#shop .item').forEach(el => {
    const u = UPG.find(x => x.id === el.dataset.id), k = n(u.id);
    const why = k >= u.max ? '최대' : u.need && !lv[u.need] ? '방패 필요' : '';
    const poor = !why && u.cost[k] > left;
    const [minus, plus] = el.querySelectorAll('button');
    el.classList.toggle('own', k > 0);
    minus.disabled = !k;
    plus.disabled = !!why || poor;
    plus.textContent = why || (poor ? '부족 ' : '+ ') + u.cost[k] + 'G';
    plus.setAttribute('aria-label', u.name + ' ' + (why || (poor ? '돈 부족' : '구매') + ' ' + u.cost[k] + 'G'));
    el.querySelectorAll('.ladder span').forEach((s, j) => { s.className = j < k ? 'got' : j === k ? 'next' : ''; });
  });
}

function drawSeen() {
  const upto = Math.floor(seen), total = foeTotal();
  const pts = v => sim.frames.slice(0, upto + 1).map((f, i) => (i / stage.limit * 1000).toFixed(1) + ',' + (96 - v(f) * 92).toFixed(1)).join(' ');
  $('lineMe').setAttribute('points', pts(f => f.hero / sim.heroMax));
  $('lineIt').setAttribute('points', pts(f => sum(f.foes) / total));
  $('marks').innerHTML = sim.events.filter(e => e.t <= upto).map(e =>
    '<rect x="' + (e.t / stage.limit * 1000 - 3) + '" y="2" width="6" height="8" fill="' + MARK[e.kind] + '"/>').join('');
  $('fog').style.left = (seen >= sim.endTick ? 100 : seen / stage.limit * 100) + '%';
}

function drawTime(now) {
  const i = Math.min(Math.floor(t), sim.endTick), f = sim.frames[i], tt = Math.min(t, cue.tEnd);
  if (Math.min(t, sim.endTick) > seen) seen = Math.min(t, sim.endTick);
  const known = seen >= sim.endTick, total = foeTotal(), alive = f.foes.filter(h => h > 0).length, many = stage.foes.length, slam = slamOf();
  if (cache.seen !== Math.floor(seen) + '/' + known) { cache.seen = Math.floor(seen) + '/' + known; drawSeen(); }

  ['hpMe', 'hpMeT'].forEach(id => { $(id).style.width = f.hero / sim.heroMax * 100 + '%'; });
  ['hpIt', 'hpItT'].forEach(id => { $(id).style.width = sum(f.foes) / total * 100 + '%'; });
  say('hpMeN', f.hero + ' / ' + sim.heroMax);
  say('hpItN', sum(f.foes) + ' / ' + total);
  const cell = (label, value, up, sub, extra) => '<div><small>' + label + '</small><b' + (up ? ' class="up"' : '') + '>' + value + (sub ? '<em>' + sub + '</em>' : '') + '</b>' + (extra || '') + '</div>';
  put('stMe', cell('최대 체력', sim.heroMax, n('vital')) +
    cell('공격력', (10 + 5 * n('whet')) * (f.rage ? 2 : 1), n('whet') || f.rage || n('sweep'), [f.rage && '2배', n('sweep') && '전체'].filter(Boolean).join(' ')) +
    cell('공격 속도', (n('glove') ? 2 : 1) + '회/s', n('glove')) +
    cell('회복', n('leech') ? '+' + 5 * n('leech') + '/회' : '없음', n('leech')));
  const hit = stage.foes[0].hit, toSlam = i % 60;
  put('stIt',
    (many > 1 ? cell('남은 적', alive + ' / ' + many, alive < many) + cell('공격력 ' + hit + '×' + alive, hit * alive, alive < many)
      : cell('최대 체력', total) + cell('공격력', hit)) +
    cell('공격 속도', '0.5회/s') +
    cell('6초마다 강타', slam ? (n('shield') ? slam / 2 : slam) : '없음', slam && n('shield'), slam && n('shield') ? '막음' : '',
      slam && i < sim.endTick ? '<u' + (toSlam >= 50 ? ' class="hot"' : '') + ' style="width:' + (toSlam / 60 * 100).toFixed(0) + '%"></u>' : ''));

  say('clock', sec(i));
  $('head').style.left = i / stage.limit * 100 + '%';
  $('scrub').value = i;
  const ev = sim.events.filter(e => e.t <= i).pop();
  say('log', seen === 0 ? '결과는 재생해야 알 수 있다' : ev ? sec(ev.t) + '초 · ' + ev.text : '아직 큰 사건 없음');
  say('play', playing ? '❚❚ 멈춤' : t >= cue.tEnd ? '▶ 다시' : '▶ 재생');
  $('hint').style.display = t === 0 && !playing ? '' : 'none';

  const met = goalsMet();
  put('goals', ['클리어', stage.keep + 'G 이상 남기기', stage.third.label].map((g, j) => {
    const lit = known && met[j];
    return '<li' + (lit ? ' class="lit"' : '') + '><i class="star' + (lit ? ' lit' : '') + '"></i>' + g + '</li>';
  }).join(''));
  const k = met.filter(Boolean).length;
  put('ribbon', sim.result === 'win'
    ? '클리어 · ' + sec(sim.endTick) + '초 · 남은 돈 ' + (stage.budget - spent()) + 'G ' + [0, 1, 2].map(j => '<i class="star' + (j < k ? ' lit' : '') + '"></i>').join('')
    : (sim.result === 'lose' ? '패배 · ' + sec(sim.endTick) + '초에 쓰러짐' : '시간 초과') + ' · 적 체력 ' + sim.foeHp + ' 남음');
  $('ribbon').classList.toggle('on', t >= cue.tEnd && !$('over').classList.contains('on'));
  drawActors(tt, f, now);
}

function burst(x, y, count, colors, power) {
  for (let j = 0; j < count; j++) {
    const a = Math.random() * Math.PI * 2, v = power * (0.35 + Math.random() * 0.65);
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.4, g: 900, life: 0.3 + Math.random() * 0.3, s: 3 + (j % 3), c: colors[j % colors.length] });
  }
}
function kick(now, amp, dur) { if (!calm) shake = { end: now + dur, amp, dur }; }
// 맞는 순간 아주 잠깐 멈춘다. 빠른 배속에서는 흐름을 끊으므로 쓰지 않는다.
function stop(now, ms) { if (!calm && speed < 4) freeze = Math.max(freeze, now + ms / speed); }

// 재생 중 k틱을 지나는 순간의 소리·불꽃·흔들림. 전투 결과에는 영향을 주지 않는다.
function crossed(k, now) {
  const hh = cue.heroHit.get(k);
  let struck = false;
  cue.foeHit.forEach((m, i) => {
    if (!m.has(k)) return;
    struck = true;
    burst(foeX(i) - 14, ARENA_H - FLOOR - stage.foes[i].size * 0.55, 7, SPARK, 260);
  });
  if (struck) { sfx.hit(); kick(now, 3, 90); stop(now, 35); }
  if (hh) {
    const guarded = cue.guardAt.has(k), x = HERO_X + heroPose(k + 0.5).x;
    burst(x + 16, ARENA_H - FLOOR - 80, hh.slam ? 18 : 6, guarded ? SPARK : BLOOD, hh.slam ? 380 : 220);
    if (hh.slam) {
      if (guarded) sfx.block(); else sfx.slam();
      kick(now, guarded ? 6 : 13, 320);
      stop(now, 110);
      const v = $('vig');
      v.classList.remove('hit'); void v.offsetWidth; v.classList.add('hit');
    } else { sfx.hurt(); kick(now, 4, 120); stop(now, 40); }
  }
  cue.death.forEach((d, i) => { if (d === k) { burst(foeX(i), ARENA_H - FLOOR - 8, 16, SAND, 170); sfx.fall(); } });
  if (cue.heroDeath === k) { burst(heroNow, ARENA_H - FLOOR - 8, 16, SAND, 170); sfx.fall(); }
  if (cue.foeAtk.some(m => m.get(k + 10) === 'slam')) sfx.warn();
}

function drawFx(now) {
  const dt = Math.min(0.05, (now - fxLast) / 1000);
  fxLast = now;
  ctx.clearRect(0, 0, 864, ARENA_H);
  for (let j = 0; j < 26; j++) {
    const x = (j * 137 + now / 1000 * (4 + j % 5 * 2)) % 864, y = 130 + j * 71 % 270 + Math.sin(now / 1300 + j) * 8;
    ctx.fillStyle = 'rgba(255,190,120,' + (0.12 + 0.08 * Math.sin(now / 900 + j * 2)).toFixed(2) + ')';
    ctx.fillRect(x | 0, y | 0, 2 + j % 2, 2 + j % 2);
  }
  if (playing && sim.frames[Math.min(Math.floor(t), sim.endTick)].rage && Math.random() < 0.3)
    parts.push({ x: heroNow - 30 + Math.random() * 60, y: ARENA_H - FLOOR - 20 - Math.random() * 90, vx: 0, vy: -60, g: -40, life: 0.6, s: 3, c: '#ff5a3c' });
  parts = parts.filter(p => (p.life -= dt) > 0);
  parts.forEach(p => {
    p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    ctx.globalAlpha = Math.min(1, p.life / 0.2);
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x | 0, Math.min(p.y, ARENA_H - FLOOR + 6) | 0, p.s, p.s);
  });
  ctx.globalAlpha = 1;
  const left = shake.end - now, a = left > 0 ? shake.amp * left / shake.dur : 0;
  $('world').style.transform = a ? 'translate(' + ((Math.random() * 2 - 1) * a).toFixed(1) + 'px,' + ((Math.random() * 2 - 1) * a).toFixed(1) + 'px)' : '';
}

function closeResult() {
  timers.forEach(clearTimeout);
  timers = [];
  $('over').classList.remove('on');
  dirty = true;
}

function openResult() {
  const win = sim.result === 'win', met = goalsMet(), k = met.filter(Boolean).length, next = STAGES[STAGES.indexOf(stage) + 1];
  if (k > (best[stage.id] || 0)) { best[stage.id] = k; store.set('rewind-build-stars', best); }
  $('res').classList.toggle('bad', !win);
  $('ovTitle').textContent = win ? '승리' : sim.result === 'lose' ? '패배' : '시간 초과';
  $('ovStars').style.display = $('ovGoals').style.display = win ? '' : 'none';
  $('ovStars').innerHTML = [0, 1, 2].map(j => '<i class="star' + (j < k ? ' lit" style="animation-delay:' + (0.3 + 0.35 * j) + 's' : '') + '"></i>').join('');
  $('ovGoals').innerHTML = [
    ['클리어', sec(sim.endTick) + '초'],
    [stage.keep + 'G 이상 남기기', '남은 돈 ' + (stage.budget - spent()) + 'G'],
    [stage.third.label, stage.third.show(sim)]
  ].map((g, j) => '<li' + (met[j] ? ' class="lit"' : '') + '><i class="star' + (met[j] ? ' lit' : '') + '"></i>' + g[0] + '<b>' + g[1] + '</b></li>').join('');
  $('ovNote').innerHTML = win ? '' : (sim.result === 'lose' ? sec(sim.endTick) + '초에 쓰러졌다' : sec(stage.limit) + '초 안에 끝내지 못했다') +
    ' · 적 체력 ' + sim.foeHp + ' 남음<small>타임라인을 끌어 어디서 밀렸는지 다시 볼 수 있다</small>';
  $('ovNote').style.display = win ? 'none' : '';
  $('ovNext').style.display = win ? '' : 'none';
  $('ovNext').textContent = next ? '다음 스테이지 ▶' : '스테이지 선택';
  $('over').classList.add('on');
  if (win) {
    sfx.win();
    for (let j = 0; j < k; j++) timers.push(setTimeout(sfx.star[j], 300 + 350 * j));
  } else sfx.lose();
  dirty = true;
}

function setBuild(next) {
  lv = next;
  prep();
  t = 0; seen = 0; playing = false; parts = [];
  cache.seen = null;
  closeResult();
  drawBuild();
}

function enter(i) {
  stage = STAGES[i];
  drawStage();
  setBuild({});
  show('Battle');
}

function seek(v) {
  const to = clamp(v, 0, seen), back = to < Math.min(t, sim.endTick);
  playing = false;
  closeResult();
  t = to >= sim.endTick ? cue.tEnd : to;
  if (back) {
    $('arena').classList.add('rw');
    clearTimeout(rwTimer);
    rwTimer = setTimeout(() => $('arena').classList.remove('rw'), 320);
  }
}

function togglePlay() {
  playing = !playing;
  if (playing) { closeResult(); if (t >= cue.tEnd) t = 0; }
  last = null;
  dirty = true;
  sfx.click();
}

function frame(now) {
  if (view !== 'Battle') return;
  if (playing) {
    // 첫 프레임은 기준 시각만 잡고 시간을 흘리지 않는다
    if (last !== null && now >= freeze) {
      const before = t;
      t = Math.min(cue.tEnd, t + (now - last) / 100 * speed);
      for (let k = Math.floor(before) + 1; k <= Math.floor(t) && k <= sim.endTick; k++) crossed(k, now);
      if (t >= cue.tEnd) { playing = false; openResult(); }
    }
    last = now;
  }
  if (playing || dirty || t === 0) { dirty = false; drawTime(now); }
  drawFx(now);
}
function loop(now) {
  requestAnimationFrame(loop);
  frame(now);
}

$('start').addEventListener('click', () => { sfx.click(); show('Select'); });
$('toTitle').addEventListener('click', () => { sfx.click(); show('Title'); });
$('toSelect').addEventListener('click', () => { sfx.click(); show('Select'); });
$('cards').addEventListener('click', e => {
  const b = e.target.closest('[data-stage]');
  if (b) { sfx.click(); enter(Number(b.dataset.stage)); }
});
$('shop').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const item = b.closest('.item'), d = Number(b.dataset.d), next = Object.assign({}, lv);
  next[item.dataset.id] = (next[item.dataset.id] || 0) + d;
  UPG.forEach(u => { if (u.need && !next[u.need]) next[u.id] = 0; });
  if (d > 0) sfx.buy(); else sfx.refund();
  setBuild(next);
  item.classList.remove('bump'); void item.offsetWidth; item.classList.add('bump');
});
$('refund').addEventListener('click', () => { sfx.refund(); setBuild({}); });
$('answer').addEventListener('click', () => { sfx.buy(); setBuild(Object.assign({}, stage.answer)); });
document.querySelectorAll('[data-speed]').forEach(b => b.addEventListener('click', () => {
  speed = Number(b.dataset.speed);
  document.querySelectorAll('[data-speed]').forEach(x => x.setAttribute('aria-pressed', x === b));
  sfx.click();
}));
$('play').addEventListener('click', togglePlay);
$('rew').addEventListener('click', () => { sfx.click(); seek(0); });
$('scrub').addEventListener('input', e => seek(Number(e.target.value)));
$('ovWatch').addEventListener('click', () => { sfx.click(); closeResult(); });
$('ovRetry').addEventListener('click', () => { sfx.click(); seek(0); });
$('ovNext').addEventListener('click', () => {
  const i = STAGES.indexOf(stage) + 1;
  sfx.click();
  if (STAGES[i]) enter(i); else show('Select');
});
function setMute(on) {
  sfx.muted = on;
  $('mute').setAttribute('aria-pressed', on);
  $('mute').textContent = on ? '소리 꺼짐' : '소리 켜짐';
}
$('mute').addEventListener('click', () => { setMute(!sfx.muted); store.set('rewind-build-mute', sfx.muted); sfx.click(); });
document.addEventListener('keydown', e => {
  if (view !== 'Battle' || e.target.closest('button, input')) return;
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); seek(Math.min(Math.floor(t), sim.endTick) + (e.code === 'ArrowLeft' ? -10 : 10)); }
});

function fitFrame() {
  const k = Math.min(innerWidth / 1280, innerHeight / 720);
  $('frame').style.transform = 'translate(' + (innerWidth - 1280 * k) / 2 + 'px,' + (innerHeight - 720 * k) / 2 + 'px) scale(' + k + ')';
}
addEventListener('resize', fitFrame);
fitFrame();
setMute(store.get('rewind-build-mute', false));
Promise.all(['key-art.png', 'arena.png', 'hero.png', 'ogre.png', 'goblin.png', 'icons.png']
  .map(src => new Promise(done => { const im = new Image(); im.onload = im.onerror = done; im.src = src; }))
  .concat(document.fonts.ready)).then(() => { $('start').disabled = false; $('start').textContent = '시작'; });
requestAnimationFrame(loop);
