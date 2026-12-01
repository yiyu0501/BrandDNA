// Content helpers (rule-based fallbacks used when the LLM is unavailable).
import { upcomingStalls as sharedUpcomingStalls, stallDay } from "../../../pages/static/truck/outing-timing.mjs";
import { L, TOPICS, clean, daysSince, find, inferTopicKey, isSoldOut, record, taipeiDate, uuid, type Post, type Stall, type Trend, type TruckState } from "./core";
export function missionPresent(state: TruckState): boolean {
  return state.sources.some(row => row.status === "analyzed" && /培訓身心障礙者餐飲技能/.test(row.content));
}
/** Stalls that have not ended yet, soonest first (shared with the merchant page's schedule check). */
export function upcomingStalls(state: TruckState, now: string): Stall[] { return sharedUpcomingStalls(state.stalls, now); }
export function nextStall(state: TruckState, now: string): Stall | undefined { return upcomingStalls(state, now)[0]; }
export function ruleCaption(state: TruckState, platform: "instagram" | "facebook", topic: string, topicKey: string, now: string): string {
  const missionNote = missionPresent(state) ? "車上的夥伴都在這裡學餐飲技能、累積工作經驗，歡迎來給他們鼓勵。\n" : "";
  const dishes = state.menu.filter(item => item.available && !isSoldOut(item, now)).slice(0, 3).map(item => item.name);
  const menuNote = dishes.length ? `這次有${dishes.join("、")}，都是現點現做。\n` : "";
  const stall = nextStall(state, now);
  const stallNote = topicKey === "stall" && stall ? `📍 ${stallDay(stall)} ${stall.start}–${stall.end}｜${stall.location}\n` : "";
  // The default outing topic is an instruction ("…：時間、地點與預訂方式"), not a headline: never print it as the first line.
  const headline = topicKey === "stall" && topic === TOPICS[0]!.topic ? (stall ? `${stall.location}見！` : "出車預告") : topic;
  const angle: Record<string, string> = {
    signature: "這道是很多熟客每次必點的餐，份量實在、趁熱吃最好吃。\n",
    team: "從備料、炒鍋到出餐，每個步驟都是夥伴一點一點練起來的。\n",
    thanks: "謝謝每一位來吃、來打招呼的你，你們的回饋我們都有看到。\n",
    offer: "加入會員就能收到專屬優惠，點餐時輸入折扣碼就能使用。\n",
    behind: "食材每天早上準備，蔬菜和蝦仁都在出車前處理好。\n",
    story: "開這台餐車，是想讓更多人吃到用心做的餐，也讓夥伴有穩定的舞台。\n",
    seasonal: "天氣變了，換季的時候來一份熱騰騰的餐最剛好。\n"
  };
  const tag = state.brand.shortName.replace(/[^\p{L}\p{N}]/gu, "");
  if (platform === "instagram") {
    return `${headline}\n\n${stallNote}${angle[topicKey] || ""}${menuNote}${missionNote}出車時間和地點以最新公告為準。想少排一點隊，可以先線上預訂，到了報名字取餐。\n\n#${tag} #行動餐車 #餐車美食`;
  }
  return `${headline}\n\n${stallNote}${angle[topicKey] || ""}${menuNote}${missionNote}${menuNote || missionNote ? "\n" : ""}可以先在線上點餐，餐車接單後手機上會顯示製作進度，好了再過來拿就好。實際出車時間與品項以${state.brand.shortName}最新公告為準。`;
}

export interface AiPost { title: string; caption: string; cardTitle: string }
export function aiPost(value: unknown): AiPost | null {
  const input = record(value);
  const caption = clean(input.caption, L.postCaption);
  if (!caption) return null;
  return { title: clean(input.title, 50), caption, cardTitle: clean(input.cardTitle, L.cardTitle) };
}
export function buildPost(state: TruckState, platform: "instagram" | "facebook", topic: string, topicKey: string, now: string, ai: AiPost | null, image?: string): Post {
  // An outing preview is named after the outing it announces, not after the instruction-like default topic.
  const stall = topicKey === "stall" && !ai?.title ? nextStall(state, now) : undefined;
  return {
    id: uuid("post"), platform, title: (ai?.title || (stall ? `${stall.location}｜${stallDay(stall)} 出車預告` : topic)).slice(0, 50), topic, topicKey, caption: ai?.caption || ruleCaption(state, platform, topic, topicKey, now),
    image: image ?? (state.brand.coverImage || "/static/truck/brand/truck-official.webp"), cardTitle: ai?.cardTitle || "", status: "draft", createdAt: now,
    scheduledAt: null, publishedAt: null, metrics: null, mode: "demo", engine: ai ? "ai" : "rules"
  };
}

/** Least recently used topic, preferring an outing preview when the truck is out within three days. */
export function pickTopic(state: TruckState, now: string): { key: string; label: string; topic: string; lastUsedDays: number } {
  const stall = nextStall(state, now);
  const lastUsed = (key: string) => {
    const dates = state.posts.filter(post => (post.topicKey || inferTopicKey(post.topic || post.title)) === key).map(post => post.publishedAt || post.scheduledAt || post.createdAt);
    return dates.length ? dates.sort().at(-1)! : null;
  };
  const stallTopic = TOPICS[0]!;
  if (stall && stall.date <= taipeiDate(now, 3) && daysSince(lastUsed("stall"), now) >= 2) {
    return { key: "stall", label: stallTopic.label, topic: `${stall.date.slice(5).replace("-", "/")} ${stall.location} 出車預告`, lastUsedDays: daysSince(lastUsed("stall"), now) };
  }
  const ranked = TOPICS.map(entry => ({ entry, used: lastUsed(entry.key) })).sort((a, b) => (a.used || "").localeCompare(b.used || ""));
  const choice = ranked[0]!;
  return { key: choice.entry.key, label: choice.entry.label, topic: choice.entry.topic, lastUsedDays: daysSince(choice.used, now) };
}

/** Whether the idle-post assistant should prepare a draft now. Pure, so the Durable Object can decide before calling the LLM. */
export function assistantPlan(state: TruckState, now: string, force = false): { suggest: false; reason: string } | { suggest: true; idleDays: number; topic: ReturnType<typeof pickTopic> } {
  if (!force && state.assistant.lastCheckAt && taipeiDate(state.assistant.lastCheckAt) === taipeiDate(now)) return { suggest: false, reason: "checked-today" };
  const pending = state.posts.find(post => post.id === state.assistant.suggestionPostId && post.status === "draft");
  if (pending && !force) return { suggest: false, reason: "pending-suggestion" };
  const future = state.posts.some(post => post.status === "scheduled" && post.scheduledAt && post.scheduledAt > now);
  const lastPublished = state.posts.map(post => post.publishedAt).filter((value): value is string => Boolean(value)).sort().at(-1) || null;
  const idleDays = Math.min(daysSince(lastPublished || state.workspace.createdAt, now), 365);
  if (!force && (future || idleDays < 3)) return { suggest: false, reason: future ? "scheduled" : "recent" };
  return { suggest: true, idleDays: Number.isFinite(idleDays) ? idleDays : 0, topic: pickTopic(state, now) };
}

export const TW_EVENTS: [string, string, string, string][] = [
  // [MM-DD or YYYY-MM-DD, title, why, topic]
  ["01-01", "元旦新年", "新年第一餐，適合發新年問候與今年出車計畫。", "新年快樂！今年的出車計畫"],
  ["2027-01-23", "尾牙季", "公司聚餐、團購需求增加，可以推團體預訂。", "尾牙季團體預訂"],
  ["2027-02-06", "農曆春節", "春節前後出車時間調整要提早公告。", "春節出車與休假公告"],
  ["02-14", "西洋情人節", "兩人同行、分享餐點的話題好發揮。", "情人節兩人同行優惠"],
  ["04-04", "兒童節", "親子客群出遊多，適合主打家庭份量。", "兒童節親子餐點推薦"],
  ["05-10", "母親節前後", "感謝媽媽的溫暖話題，適合品牌故事。", "母親節：謝謝每一位媽媽"],
  ["2026-06-19", "端午節", "連假出遊人潮，適合公告出車地點。", "端午連假出車資訊"],
  ["08-08", "父親節", "感謝爸爸的話題，可搭配大份量餐點。", "父親節：帶爸爸來吃一份"],
  ["2026-09-25", "中秋節", "烤肉與聚會季，適合外帶與團購。", "中秋聚會外帶推薦"],
  ["09-28", "教師節", "校園客群，可以感謝老師。", "教師節：謝謝老師"],
  ["10-31", "萬聖節", "活動、市集多，造型與限定話題好互動。", "萬聖節限定活動"],
  ["11-11", "雙 11", "優惠話題熱度高，適合會員專屬折扣。", "雙 11 會員專屬折扣"],
  ["12-22", "冬至", "吃熱食、暖身的話題，適合熱湯麵類。", "冬至來一份熱騰騰的餐"],
  ["12-25", "聖誕節", "節慶聚會與交換禮物，適合限定活動。", "聖誕節限定活動"],
  ["12-31", "跨年", "跨年活動與年終感謝。", "謝謝今年來吃的每一位"]
];
/** Calendar, season and own-performance trends (no external data is fabricated). */
export function calendarTrends(state: TruckState, now: string): Trend[] {
  const today = taipeiDate(now);
  const year = Number(today.slice(0, 4));
  const horizon = taipeiDate(now, 45);
  const items: Trend[] = [];
  for (const [when, title, why, topic] of TW_EVENTS) {
    const dates = when.length === 10 ? [when] : [`${year}-${when}`, `${year + 1}-${when}`];
    const date = dates.find(value => value >= today && value <= horizon);
    if (date) items.push({ id: `cal-${date}`, title, why: `${date.slice(5).replace("-", "/")}｜${why}`, topic, hashtags: [title.replace(/\s/g, ""), "行動餐車"], kind: "holiday", date });
  }
  items.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const month = Number(today.slice(5, 7));
  const season = month >= 11 || month <= 2 ? ["秋冬暖食季", "天氣轉涼，熱炒、湯麵和現做熱食的需求上升。", "天冷了，來一份熱騰騰的現炒"]
    : month >= 6 && month <= 8 ? ["夏日消暑", "高溫時段排隊意願低，強調線上預訂、到場即取。", "天氣熱不用排隊：先線上點餐"]
      : month >= 5 && month <= 6 ? ["梅雨季", "下雨天外出意願低，提醒出車資訊與外帶方便性。", "下雨天也有出車：線上點好直接取"]
        : ["春秋出遊季", "戶外活動與市集多，適合公告出攤行程。", "這個週末的市集出車行程"];
  items.push({ id: "season", title: season[0]!, why: season[1]!, topic: season[2]!, hashtags: [season[0]!.replace(/\s/g, ""), "餐車美食"], kind: "season", date: null });
  const ranked = state.posts.filter(post => post.status === "published" && post.metrics)
    .map(post => ({ post, score: Number(post.metrics?.likes || 0) + Number(post.metrics?.comments || 0) * 2 + Number(post.metrics?.saves || 0) * 2 }))
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (best) {
    const label = TOPICS.find(entry => entry.key === (best.post.topicKey || inferTopicKey(best.post.topic)))?.label || "同類主題";
    items.push({ id: "insight-best", title: `本店高互動：${label}`, why: `「${best.post.title}」互動最高，可以延續相同主題與寫法。`, topic: best.post.topic || best.post.title, hashtags: [state.brand.shortName.replace(/[^\p{L}\p{N}]/gu, "")], kind: "insight", date: null });
  }
  const stale = pickTopic(state, now);
  items.push({ id: "insight-stale", title: `久未發布：${stale.label}`, why: Number.isFinite(stale.lastUsedDays) ? `已經 ${stale.lastUsedDays} 天沒有發這類主題。` : "還沒有發過這類主題，可以補上。", topic: stale.topic, hashtags: [], kind: "insight", date: null });
  return items.slice(0, 8);
}
