// 商家首頁：自己的餐車是主角，在一張示意路線圖上顯示目前位置與下一站，下面是今天的數字與待辦。
// 出攤資料只有地點名稱、沒有座標，所以地圖是「示意」：固定的街道樣板，依行程順序把各站放上去，不代表實際地理位置。
import { getState, esc, money, icon } from './client.mjs';
import { dateLabel, btn, orderPath, taipeiToday, TOPICS, daysAgo } from './merchant-ui.mjs';
import { upcomingStalls, stallStartMs, stallDay } from './outing-timing.mjs';

// Street templates. `route` is the path the truck drives; `stops` are indexes into it (0 = the truck).
const MAPS = {
  wide: {
    w: 1000, h: 420, align: 'xMinYMid',
    river: 'M660 -20 C635 90 715 170 683 250 S633 380 690 440',
    parks: [[290, 140, 190, 80], [870, 280, 140, 110], [20, 30, 180, 150]],
    roads: [[-20, 250, 1020, 250], [250, -20, 250, 440], [520, 110, 520, 440], [250, 110, 1020, 110], [840, -20, 840, 440], [-20, 360, 520, 360]],
    route: [[120, 250], [250, 250], [250, 110], [520, 110], [520, 250], [840, 250], [840, 110], [950, 110]],
    stops: [0, 4, 5, 7],
  },
  tall: {
    w: 420, h: 440, align: 'xMidYMid',
    river: 'M360 -20 C330 110 410 190 372 290 S350 400 390 460',
    parks: [[150, 170, 130, 90], [-10, 20, 90, 90]],
    roads: [[-20, 310, 440, 310], [110, -20, 110, 460], [110, 140, 440, 140], [300, 140, 300, 460], [-20, 400, 300, 400]],
    route: [[58, 310], [110, 310], [110, 140], [300, 140], [300, 310], [400, 310]],
    stops: [0, 4, 5],
  },
};

// Small seeded generator so the houses stay put between renders of the same truck.
function seeded(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}
function nearRoad(x, y, size, roads, gap = 22) {
  return roads.some(([x1, y1, x2, y2]) => {
    const inX = x + size > Math.min(x1, x2) - gap && x < Math.max(x1, x2) + gap;
    const inY = y + size > Math.min(y1, y2) - gap && y < Math.max(y1, y2) + gap;
    return inX && inY;
  });
}
function houses(map, seed) {
  const rand = seeded(seed), out = [], tones = ['h1', 'h2', 'h3', 'h4'];
  for (let i = 0; i < (map.w > 600 ? 150 : 60); i++) {
    const size = 12 + Math.round(rand() * 6), x = Math.round(rand() * (map.w - size)), y = Math.round(rand() * (map.h - size));
    if (nearRoad(x, y, size, map.roads)) continue;
    if (map.parks.some(([px, py, pw, ph]) => x + size > px - 6 && x < px + pw + 6 && y + size > py - 6 && y < py + ph + 6)) continue;
    if (out.some(o => Math.abs(o.x - x) < 24 && Math.abs(o.y - y) < 24)) continue;
    out.push({ x, y, size, tone: tones[Math.floor(rand() * tones.length)] });
  }
  return out.map(o => `<rect class="${o.tone}" x="${o.x}" y="${o.y}" width="${o.size}" height="${o.size}" rx="3"/>`).join('');
}
const pathOf = points => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');

function mapSvg(kind, { stops, live, photo, seed, title }) {
  const map = MAPS[kind];
  const shown = Math.min(stops.length, map.stops.length - 1); // how many upcoming stops fit on this template
  const end = shown ? map.stops[shown] : 0;
  const route = map.route.slice(0, end + 1);
  const [tx, ty] = map.route[0];
  const clip = `th-clip-${kind}`;
  const pins = stops.slice(0, shown).map((stop, i) => {
    const [x, y] = map.route[map.stops[i + 1]];
    const next = i === 0;
    return `<g class="pin${next ? ' next' : ''}" transform="translate(${x} ${y})"><circle r="${next ? 17 : 12}"/><text y="${next ? 5.5 : 4.5}">${i + 1}</text>
      <text class="pin-label" y="${next ? -28 : -22}">${esc(stop.date.slice(5).replace('-', '/'))}</text></g>`;
  }).join('');
  return `<svg class="route-map ${kind}" viewBox="0 0 ${map.w} ${map.h}" preserveAspectRatio="${map.align} slice" role="img" aria-label="${esc(title)}">
    <defs><clipPath id="${clip}"><circle cx="${tx}" cy="${ty}" r="32"/></clipPath></defs>
    <rect class="land" width="${map.w}" height="${map.h}"/>
    ${map.parks.map(([x, y, w, h]) => `<rect class="park" x="${x}" y="${y}" width="${w}" height="${h}" rx="22"/>`).join('')}
    <path class="water" d="${map.river}"/>
    <g class="houses">${houses(map, seed)}</g>
    <g class="roads">${map.roads.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`).join('')}</g>
    ${route.length > 1 ? `<path class="route-under" d="${pathOf(route)}"/><path class="route" d="${pathOf(route)}"/>` : ''}
    ${pins}
    <g class="truck${live ? ' live' : ''}">${live ? `<circle class="pulse" cx="${tx}" cy="${ty}" r="36"/>` : ''}<circle class="ring" cx="${tx}" cy="${ty}" r="36"/>
      ${photo ? `<image href="${esc(photo)}" x="${tx - 32}" y="${ty - 32}" width="64" height="64" preserveAspectRatio="${map.align} slice" clip-path="url(#${clip})"/>` : `<circle class="truck-fill" cx="${tx}" cy="${ty}" r="32"/>`}</g>
  </svg>`;
}

function countdown(stall, nowMs) {
  const ms = stallStartMs(stall) - nowMs;
  if (ms <= 0) return '進行中';
  const hours = Math.floor(ms / 3600000), days = Math.floor(hours / 24);
  if (days >= 1) return `${days} 天 ${hours % 24} 小時後出發`;
  if (hours >= 1) return `${hours} 小時 ${Math.floor((ms % 3600000) / 60000)} 分後出發`;
  return `${Math.max(1, Math.round(ms / 60000))} 分後出發`;
}

export function dashboard() {
  const s = getState(), today = taipeiToday(), nowMs = Date.now(), nowIso = new Date(nowMs).toISOString();
  const ordering = s.settings?.ordering || {};
  const live = !ordering.paused;
  const drafts = s.posts.filter(p => p.status === 'draft');
  const taipeiDate = iso => new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(0, 10);
  const todayOrders = s.orders.filter(o => o.status !== 'cancelled' && taipeiDate(o.createdAt) === today);
  const revenue = todayOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
  const newOrders = s.orders.filter(o => o.status === 'new').length;
  const weekMembers = s.members.filter(m => (daysAgo(m.createdAt) ?? 99) < 7).length;
  const onMenu = s.menu.filter(m => m.available && m.soldOutOn !== today).length;
  const upcoming = upcomingStalls(s.stalls, nowIso);
  const current = upcoming[0] && stallStartMs(upcoming[0]) <= nowMs ? upcoming[0] : null;
  const ahead = current ? upcoming.slice(1) : upcoming;
  const past = [...s.stalls].filter(st => !upcoming.includes(st)).sort((a, b) => `${b.date}${b.start}`.localeCompare(`${a.date}${a.start}`))[0];
  const next = ahead[0];
  const previewFor = stall => s.posts.filter(p => p.topicKey === 'stall' && p.status === 'scheduled' && String(p.scheduledAt) > nowIso && Date.parse(p.scheduledAt) < stallStartMs(stall))
    .sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)))[0];
  const nextPreview = next && previewFor(next);
  const clock = iso => new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(11, 16);
  const when = st => (st.date === today ? '今天' : st.date === taipeiToday(1) ? '明天' : stallDay(st));
  const name = s.brand.shortName || s.brand.name;
  const photo = s.brand.coverImage || '';
  const where = current ? `正在 ${current.location} 營業` : past ? `上一站：${past.location}` : '還沒有出攤紀錄';
  const mapTitle = next ? `${name}的示意路線：下一站 ${next.location}` : `${name}的示意路線圖`;
  const mapArgs = { stops: ahead, live, photo, seed: s.brand.name, title: mapTitle };

  const nextCard = next
    ? `<span class="eyebrow">下一站</span><h2>${esc(next.location)}</h2>
       <p class="when">${esc(when(next))} ${esc(next.start)}–${esc(next.end)}<span class="sep" aria-hidden="true">·</span>${countdown(next, nowMs)}</p>
       <div class="preview ${nextPreview ? 'ok' : 'todo'}">${nextPreview
         ? `${icon('check', 14)}<span>出車預告 ${esc(dateLabel(nextPreview.scheduledAt))} ${clock(nextPreview.scheduledAt)} 發布</span>`
         : `${icon('clock', 14)}<span>還沒排出車預告</span>${btn('寫預告', 'post-new', 'small primary', `data-topic="${esc(TOPICS[0].topic)}" data-key="stall"`)}`}</div>`
    : `<span class="eyebrow">下一站</span><h2>還沒排下一場</h2><p class="when">排好時間和地點，顧客點餐頁就會顯示，也能寫出車預告。</p>
       <div class="preview">${btn(`${icon('plus', 14)}新增出攤`, 'stall-new', 'small primary')}</div>`;

  const hero = `<section class="route-hero" aria-label="出車路線">
    <div class="map-frame">${mapSvg('wide', mapArgs)}${mapSvg('tall', mapArgs)}
      <div class="map-truck-tag"><strong>${esc(name)}</strong><small>${esc(where)}</small></div>
      <button type="button" class="live-pill${live ? ' on' : ''}" data-action="ordering-toggle" aria-pressed="${live}" title="${live ? '按一下暫停線上接單' : '按一下恢復線上接單'}"><i aria-hidden="true"></i>${live ? '線上接單中' : '已暫停接單'}</button>
      <span class="map-note">示意路線，非實際地理位置</span>
    </div>
    <div class="next-card">${nextCard}</div>
  </section>`;

  const kpi = (href, label, value, note, hot = false) => `<a class="kpi${hot ? ' hot' : ''}" href="${href}"><span class="kpi-label">${label}</span><b class="kpi-value">${value}</b><span class="kpi-note">${note}</span></a>`;
  const kpis = `<section class="kpi-strip" aria-label="今天的數字">
    ${kpi('/orders', '今天的訂單', `${todayOrders.length}<small> 筆</small>`, newOrders ? `${newOrders} 筆待接單` : '沒有待接的單', newOrders > 0)}
    ${kpi('/orders', '今天的營收', money(revenue), '已扣除取消的訂單')}
    ${kpi('/menu', '上架中的餐點', `${onMenu}<small> 道</small>`, `菜單共 ${s.menu.length} 道`)}
    ${kpi('/members', '會員', `${s.members.length}<small> 位</small>`, `這週新增 ${weekMembers} 位`)}
  </section>`;

  const todo = [];
  if (newOrders) todo.push(['/orders', 'shopping-bag', `${newOrders} 筆新訂單還沒接`, '先接單，顧客才會看到製作進度', 'hot']);
  if (next && !nextPreview) todo.push(['', 'pen', `${next.location} 還沒有出車預告`, `${when(next)} ${next.start} 出發前發布，熟客才知道你在哪`, '', `data-action="post-new" data-topic="${esc(TOPICS[0].topic)}" data-key="stall"`]);
  if (drafts.length) todo.push(['/generate', 'check', `${drafts.length} 則貼文草稿待確認`, esc(drafts[0].title), '']);
  if (!next) todo.push(['', 'calendar', '安排下一場出攤', '排好之後地圖上會出現下一站', '', 'data-action="stall-new"']);
  const todoRow = ([href, i, title, note, cls, attrs]) => {
    const inner = `<span class="ti">${icon(i, 16)}</span><span class="tt"><b>${title}</b><small>${note}</small></span>${icon('chevron', 13)}`;
    return href ? `<a class="todo ${cls}" href="${href}">${inner}</a>` : `<button type="button" class="todo ${cls}" ${attrs}>${inner}</button>`;
  };
  const todoPanel = `<section class="panel home-panel" aria-label="待處理"><div class="panel-head"><h2>待處理</h2><span class="muted">${todo.length ? `${todo.length} 件` : ''}</span></div>
    ${todo.length ? todo.map(todoRow).join('') : `<p class="all-clear">${icon('check', 16)}訂單、預告和草稿都處理完了。</p>`}</section>`;

  const stopRow = (st, i) => {
    const pv = previewFor(st);
    return `<li class="stop"><span class="stop-no${i === 0 ? ' next' : ''}">${i + 1}</span><span class="stop-main"><b>${esc(st.location)}</b><small>${esc(when(st))} ${esc(st.start)}–${esc(st.end)}</small></span><span class="chip ${pv ? 'ok' : 'todo'}">${pv ? '預告已排' : '待排預告'}</span></li>`;
  };
  const tripPanel = `<section class="panel home-panel" aria-label="接下來的行程"><div class="panel-head"><h2>接下來的行程</h2><a class="text-link" href="/calendar">行事曆 ${icon('arrow-right', 13)}</a></div>
    ${current ? `<div class="now-stop">${icon('map-pin', 15)}<span>現在在 <b>${esc(current.location)}</b>，${esc(current.end)} 收攤</span></div>` : ''}
    ${ahead.length ? `<ol class="stops">${ahead.slice(0, 5).map(stopRow).join('')}</ol>` : `<p class="all-clear muted">接下來沒有排出攤。${btn('新增出攤', 'stall-new', 'small')}</p>`}</section>`;

  const actions = `<nav class="quick" aria-label="常用動作">
    ${btn(`${icon('pen', 15)}寫出車預告`, 'post-new', 'primary', `data-topic="${esc(TOPICS[0].topic)}" data-key="stall"`)}
    ${btn(`${icon('calendar', 15)}新增出攤`, 'stall-new')}
    <a class="btn" href="/menu">${icon('menu', 15)}今日菜單</a>
    <a class="btn" href="${esc(orderPath())}" target="_blank" rel="noopener">${icon('qr', 15)}顧客點餐頁</a></nav>`;

  return `${hero}${actions}${kpis}<div class="home-grid">${todoPanel}${tripPanel}</div>`;
}
