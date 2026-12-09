const UPG = [
  { id: 'whet',    name: '숫돌',       cost: [20, 30, 40], max: 3, desc: '공격력 +5' },
  { id: 'vital',   name: '든든한 갑옷', cost: [20, 30, 40], max: 3, desc: '최대 체력 +50' },
  { id: 'shield',  name: '방패',       cost: [30], max: 1, desc: '강타 피해 절반' },
  { id: 'leech',   name: '흡혈 문양',   cost: [30, 50], max: 2, desc: '공격할 때마다 체력 +5' },
  { id: 'rage',    name: '궁지의 힘',   cost: [40], max: 1, desc: '내 체력이 절반 이하인 동안 공격력 2배' },
  { id: 'counter', name: '되받아치기', cost: [20], max: 1, need: 'shield', desc: '강타를 막을 때마다 그 적에게 50 피해' },
  { id: 'glove',   name: '가벼운 장갑', cost: [60], max: 1, desc: '공격 속도 1회/s → 2회/s' },
  { id: 'sweep',   name: '휩쓸기',     cost: [50], max: 1, desc: '공격이 모든 적에게 맞는다' }
];
// 같은 강화는 살수록 비싸진다. cost[k]가 k+1번째 가격.
const spentOf = b => UPG.reduce((s, u) => s + u.cost.slice(0, b[u.id] || 0).reduce((x, y) => x + y, 0), 0);
const ogre = (name, hp, slam, size) => [{ name, hp, hit: 10, slam, img: 'sprite-ogre.png', size }];
const STAGES = [
  { id: '1-2', name: '어린 오우거', budget: 90, limit: 300, foes: ogre('어린 오우거', 350, 0, 170),
    items: ['whet', 'vital'], fresh: ['whet', 'vital'], keep: 40,
    third: { label: '20초 안에 끝내기', ok: r => r.endTick <= 200 }, answer: { whet: 2 } },
  { id: '1-5', name: '철갑 오우거', budget: 120, limit: 300, foes: ogre('철갑 오우거', 450, 50, 195),
    items: ['whet', 'vital', 'shield', 'leech', 'rage'], fresh: ['shield', 'leech', 'rage'], keep: 20,
    third: { label: '25초 안에 끝내기', ok: r => r.endTick <= 250 }, answer: { whet: 2, vital: 1, leech: 1 } },
  { id: '1-9', name: '오우거 대장', budget: 160, limit: 300, foes: ogre('오우거 대장', 900, 60, 215),
    items: ['whet', 'vital', 'shield', 'leech', 'rage', 'counter', 'glove'], fresh: ['counter', 'glove'], keep: 30,
    third: { label: '체력 70 이상 남기기', ok: r => r.heroHp >= 70 }, answer: { whet: 1, vital: 1, leech: 1, glove: 1 } },
  { id: '2-1', name: '고블린 넷', budget: 110, limit: 300,
    foes: [1, 2, 3, 4].map(k => ({ name: '고블린 ' + k, hp: 150, hit: 5, slam: 0, img: 'sprite-goblin.png', size: 112 })),
    items: ['whet', 'vital', 'shield', 'leech', 'rage', 'counter', 'glove', 'sweep'], fresh: ['sweep'], keep: 40,
    third: { label: '10초 안에 끝내기', ok: r => r.endTick <= 100 }, answer: { whet: 1, sweep: 1 } }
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
  const events = [], hits = [];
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
      hero = Math.min(max, hero + 5 * n('leech'));
    }
    stage.foes.forEach((f, i) => {
      if (foes[i] <= 0 || hero <= 0) return;
      if (f.slam && t % 60 === 0) {
        const d = n('shield') ? f.slam / 2 : f.slam;
        hero = Math.max(0, hero - d);
        hits.push({ t, to: 'hero', d });
        events.push({ t, kind: 'slam', text: (n('shield') ? '강타를 막음 -' : '강타 -') + d });
        if (hero > 0 && n('counter')) { strike(i, 50, t); events.push({ t, kind: 'counter', text: '되받아치기 50' }); }
      } else if (t % 20 === 0) {
        hero = Math.max(0, hero - f.hit);
        hits.push({ t, to: 'hero', d: f.hit });
      }
    });
    frames.push({ hero, foes: foes.slice(), rage: raged });
    if (foes.every(h => h <= 0)) { result = 'win'; endTick = t; events.push({ t, kind: 'win', text: '모두 쓰러뜨림' }); break; }
    if (hero <= 0) { result = 'lose'; endTick = t; events.push({ t, kind: 'lose', text: '쓰러짐' }); break; }
  }
  return { result, endTick, frames, events, hits, heroHp: hero, foeHp: foes.reduce((a, b) => a + b, 0), heroMax: max };
}

const $ = id => document.getElementById(id);
const sec = t => (t / 10).toFixed(1) + '초';
const sum = a => a.reduce((x, y) => x + y, 0);
const MARK = { rage: '#6fbf7c', calm: '#bdb1a1', counter: '#e3b54a', slam: '#e0694f', kill: '#efe6d8', win: '#e3b54a', lose: '#efe6d8' };
const HERO = { left: 90, size: 150 };
const FLOOR = 26;
// seen: 재생해서 실제로 본 가장 늦은 시각. 그래프·결과·되감기는 여기까지만 허용한다.
let stage = STAGES[0], lv = {}, sim, pops, t = 0, seen = 0, playing = false, speed = 1, last = 0;

const n = id => lv[id] || 0;
const spent = () => spentOf(lv);
const stars = () => sim.result === 'win' ? 1 + (stage.budget - spent() >= stage.keep) + stage.third.ok(sim) : 0;
const foeTotal = () => sum(stage.foes.map(f => f.hp));
const slamOf = () => Math.max(...stage.foes.map(f => f.slam));
const foeLeft = i => { const k = stage.foes.length, f = stage.foes[i]; return 848 - (k > 1 ? 30 : 60) - f.size - (k - 1 - i) * 88; };

function verdictText() {
  if (sim.result === 'win') return '<b>' + sec(sim.endTick) + '에 클리어</b> · 내 체력 ' + sim.heroHp + ' · 남은 돈 ' + (stage.budget - spent()) + 'G · 별 ' + stars() + '개';
  if (sim.result === 'lose') return '<b>' + sec(sim.endTick) + '에 패배</b> · 적 체력 ' + sim.foeHp + ' 남음';
  return '<b>시간 초과</b> · 적 체력 ' + sim.foeHp + ' 남음';
}

function drawBuild() {
  const left = stage.budget - spent();
  $('stName').textContent = stage.id + ' · ' + stage.name;
  $('goals').textContent = '별 목표: 클리어 / ' + stage.keep + 'G 이상 남기기 / ' + stage.third.label;
  $('money').textContent = left;
  $('budget').textContent = '/ ' + stage.budget + 'G';
  $('foeName').textContent = stage.name;
  $('shop').innerHTML = UPG.filter(u => stage.items.includes(u.id)).map(u => {
    const k = n(u.id);
    const why = k >= u.max ? '최대' : u.need && !lv[u.need] ? '방패 필요' : u.cost[k] > left ? '돈 부족' : '';
    return '<div class="item' + (k ? ' own' : '') + '">' +
      '<div><div class="nm">' + u.name + (stage.fresh.includes(u.id) ? '<em>새로 나옴</em>' : '') + '</div>' +
      '<div class="ds">' + u.desc + ' · ' + u.cost.map((c, j) => j === k ? '<b>' + c + 'G</b>' : c + 'G').join(' › ') + (why ? ' · ' + why : '') + '</div></div>' +
      '<div class="lv">' + k + '<small>최대 ' + u.max + '</small></div>' +
      '<button type="button" data-id="' + u.id + '" data-d="-1" aria-label="' + u.name + ' 하나 환불"' + (k ? '' : ' disabled') + '>−</button>' +
      '<button type="button" data-id="' + u.id + '" data-d="1" aria-label="' + u.name + ' 구매 ' + (u.cost[k] || 0) + 'G"' + (why ? ' disabled' : '') + '>+</button></div>';
  }).join('');
  $('actors').innerHTML =
    '<div class="actor" id="aHero" style="left:' + HERO.left + 'px;bottom:' + FLOOR + 'px;width:' + HERO.size + 'px;height:' + HERO.size + 'px"><img src="sprite-hero.png" alt=""></div>' +
    stage.foes.map((f, i) => '<div class="actor" id="aFoe' + i + '" style="left:' + foeLeft(i) + 'px;bottom:' + FLOOR + 'px;width:' + f.size + 'px;height:' + f.size + 'px;z-index:' + (9 - i) + '">' +
      '<div class="mini"><i></i></div><img src="' + f.img + '" alt=""></div>').join('') + '<div id="pops"></div>';
  // 같은 순간 같은 대상에게 들어간 피해는 숫자 하나로 합쳐 띄운다
  pops = [];
  sim.hits.forEach(h => {
    const p = pops.find(x => x.t === h.t && x.to === h.to);
    if (p) p.d += h.d; else pops.push({ t: h.t, to: h.to, d: h.d });
  });
  let s = '';
  if (slamOf()) for (let k = 60; k <= stage.limit; k += 60) {
    const x = k / stage.limit * 1000;
    s += '<line x1="' + x + '" x2="' + x + '" y1="0" y2="120" stroke="#8a7a6a" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"/>';
  }
  $('slams').innerHTML = s;
  document.querySelectorAll('[data-stage]').forEach(b => b.setAttribute('aria-pressed', STAGES[b.dataset.stage] === stage));
}

function drawSeen() {
  const upto = Math.floor(seen), total = foeTotal();
  const pts = v => sim.frames.slice(0, upto + 1).map((f, i) => (i / stage.limit * 1000).toFixed(1) + ',' + (116 - v(f) * 112).toFixed(1)).join(' ');
  $('lineMe').setAttribute('points', pts(f => f.hero / sim.heroMax));
  $('lineIt').setAttribute('points', pts(f => sum(f.foes) / total));
  $('marks').innerHTML = sim.events.filter(e => e.t <= upto).map(e =>
    '<rect x="' + (e.t / stage.limit * 1000 - 3) + '" y="2" width="6" height="8" fill="' + MARK[e.kind] + '"/>').join('');
  $('fog').style.left = (seen >= sim.endTick ? 100 : seen / stage.limit * 100) + '%';
  $('verdict').innerHTML = seen >= sim.endTick ? '이 조합의 결과<br>' + verdictText() : '결과는 아직 모른다<br><b>재생해서 확인하세요</b>';
}

// 모든 동작은 시각 tt의 함수다. 그래서 되감아도 같은 자세가 나온다.
function drawActors(tt, f, done) {
  const every = n('glove') ? 5 : 10;
  const lunge = (period, w) => {
    if (done) return 0;
    const a = tt < period ? 99 : tt % period, b = period - tt % period;
    return Math.max(0, 1 - Math.min(a, b) / w);
  };
  const flash = who => !done && sim.hits.some(h => h.to === who && tt >= h.t && tt - h.t < 2);
  const hero = $('aHero').firstChild;
  hero.style.transform = f.hero <= 0 ? 'rotate(-85deg)' : 'translateX(' + 44 * lunge(every, 2) + 'px)';
  hero.style.opacity = f.hero <= 0 ? 0.5 : 1;
  hero.style.filter = (flash('hero') ? 'brightness(2.4) ' : '') + (f.rage ? 'drop-shadow(0 0 8px #ff3b1f)' : '');
  stage.foes.forEach((foe, i) => {
    const el = $('aFoe' + i), img = el.lastChild, dead = f.foes[i] <= 0;
    let dx = 0, dy = 0, rot = 0;
    const m = tt % 60, nb = Math.round(tt / 20) * 20;
    if (dead) rot = 85;
    else if (done) dx = 0;
    else if (foe.slam && m >= 50) { dy = -22 * (m - 50) / 10; rot = 12 * (m - 50) / 10; }
    else if (foe.slam && tt >= 60 && m < 3) dx = -110 * (1 - m / 3);
    else if (nb > 0 && !(foe.slam && nb % 60 === 0)) dx = -38 * lunge(20, 2);
    img.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + rot + 'deg)';
    img.style.opacity = dead ? 0.35 : 1;
    img.style.filter = flash(i) ? 'brightness(2.4)' : '';
    el.firstChild.style.visibility = dead ? 'hidden' : 'visible';
    el.firstChild.firstChild.style.width = (f.foes[i] / foe.hp * 100) + '%';
  });
  $('pops').innerHTML = pops.filter(p => tt >= p.t && tt - p.t < 8).map(p => {
    const hero = p.to === 'hero', size = hero ? HERO.size : stage.foes[p.to].size;
    const x = (hero ? HERO.left : foeLeft(p.to)) + size / 2, y = 400 - FLOOR - size - 4 - (tt - p.t) * 5;
    return '<span class="' + (hero ? 'me' : 'it') + '" style="left:' + x + 'px;top:' + y + 'px;opacity:' + (1 - (tt - p.t) / 8) + '">-' + p.d + '</span>';
  }).join('');
}

function drawTime() {
  seen = Math.max(seen, t);
  drawSeen();
  const i = Math.min(Math.floor(t), sim.frames.length - 1);
  const f = sim.frames[i];
  const done = i >= sim.endTick;
  const alive = f.foes.filter(h => h > 0).length;
  const slam = slamOf();
  $('hpMe').style.width = (f.hero / sim.heroMax * 100) + '%';
  $('hpIt').style.width = (sum(f.foes) / foeTotal() * 100) + '%';
  $('hpMeN').textContent = f.hero + ' / ' + sim.heroMax;
  $('hpItN').textContent = sum(f.foes) + ' / ' + foeTotal();
  const cell = (label, value, changed) => '<div><small>' + label + '</small><b' + (changed ? ' class="up"' : '') + '>' + value + '</b></div>';
  $('stMe').innerHTML = cell('최대 체력', sim.heroMax, n('vital')) +
    cell('공격력', (10 + 5 * n('whet')) * (f.rage ? 2 : 1) + (f.rage ? ' (2배 중)' : '') + (n('sweep') ? ' · 전체' : ''), n('whet') || f.rage || n('sweep')) +
    cell('공격 속도', (n('glove') ? 2 : 1) + '회/s', n('glove')) +
    cell('회복', n('leech') ? '+' + 5 * n('leech') + '/회' : '없음', n('leech'));
  const hit = stage.foes[0].hit;
  $('stIt').innerHTML =
    (stage.foes.length > 1 ? cell('남은 적', alive + ' / ' + stage.foes.length, alive < stage.foes.length) + cell('공격력', hit + ' × ' + alive + ' = ' + hit * alive, alive < stage.foes.length)
      : cell('최대 체력', foeTotal()) + cell('공격력', hit)) +
    cell('공격 속도', '0.5회/s') +
    cell('강타 · 6초마다', slam ? (n('shield') ? slam / 2 + ' (막음)' : slam) : '없음', slam && n('shield'));
  $('clock').textContent = sec(i);
  $('head').style.left = (t / stage.limit * 100) + '%';
  $('scrub').value = i;
  $('warn').classList.toggle('on', slam > 0 && !done && i % 60 >= 50);
  const ev = sim.events.filter(e => e.t <= i).pop();
  $('log').textContent = ev ? sec(ev.t) + ' · ' + ev.text : '아직 사건 없음';
  $('end').classList.toggle('on', done);
  if (done) {
    const k = stars();
    $('end').innerHTML = sim.result === 'win'
      ? '클리어 · ' + sec(sim.endTick) + ' · 남은 돈 ' + (stage.budget - spent()) + 'G<span class="stars">' + '★'.repeat(k) + '☆'.repeat(3 - k) + '</span>'
      : sim.result === 'lose' ? '패배 · ' + sec(sim.endTick) + '에 쓰러짐 · 적 체력 ' + sim.foeHp + ' 남음'
      : '시간 초과 · 적 체력 ' + sim.foeHp + ' 남음';
  }
  $('play').textContent = playing ? '멈춤' : '재생';
  drawActors(Math.min(t, sim.endTick), f, done);
}

function setBuild(next) {
  lv = next; sim = simulate(stage, lv); t = 0; seen = 0; playing = false;
  drawBuild(); drawTime();
}

function step(ts) {
  if (!playing) return;
  // 첫 프레임의 ts는 버튼을 누른 순간보다 이를 수 있어, 그 프레임은 시간을 흘리지 않는다
  if (last !== null) t = Math.min(sim.endTick, t + (ts - last) / 100 * speed);
  last = ts;
  if (t >= sim.endTick) playing = false;
  drawTime();
  if (playing) requestAnimationFrame(step);
}

$('shop').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const next = Object.assign({}, lv);
  next[b.dataset.id] = (next[b.dataset.id] || 0) + Number(b.dataset.d);
  UPG.forEach(u => { if (u.need && !next[u.need]) next[u.id] = 0; });
  setBuild(next);
});
document.querySelectorAll('[data-stage]').forEach(b =>
  b.addEventListener('click', () => { stage = STAGES[b.dataset.stage]; setBuild({}); }));
$('answer').addEventListener('click', () => setBuild(Object.assign({}, stage.answer)));
document.querySelectorAll('[data-speed]').forEach(b => b.addEventListener('click', () => {
  speed = Number(b.dataset.speed);
  document.querySelectorAll('[data-speed]').forEach(x => x.setAttribute('aria-pressed', x === b));
}));
$('play').addEventListener('click', () => {
  playing = !playing;
  if (playing) { if (t >= sim.endTick) t = 0; last = null; requestAnimationFrame(step); }
  drawTime();
});
$('scrub').addEventListener('input', e => { playing = false; t = Math.min(Number(e.target.value), seen); drawTime(); });

const fit = $('fit'), frame = $('frame');
function scale() {
  const k = Math.min(1, fit.clientWidth / 1280);
  frame.style.transform = 'scale(' + k + ')';
  fit.style.height = (720 * k) + 'px';
}
new ResizeObserver(scale).observe(fit);
scale();
setBuild({});
