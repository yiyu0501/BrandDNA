// Seed data.
import { ARCHETYPES, DEFAULT_SETTINGS, L, STATE_VERSION, activity, couponCode, isoOffset, phone, taipeiDate, text, uuid, type AssistantState, type AudienceEntry, type Demographics, type Member, type MenuItem, type Order, type TruckState } from "./core";
import { advantages, audienceText, buildComparison, type Judgement } from "./comparison";
export const FLAGSHIP_MENU: MenuItem[] = [
  { id: "demo-menu-main", name: "海陸炒泡麵", price: 100, category: "炒泡麵", description: "鮮蝦、蛋和蔬菜一起大火快炒。", image: "", available: true, soldOutOn: null, nameEn: "Surf & Turf Stir-fried Noodles", descriptionEn: "Instant noodles wok-fried with shrimp, egg and vegetables.", categoryEn: "Stir-fried Noodles" },
  { id: "demo-menu-pasta", name: "番茄肉醬義大利麵", price: 120, category: "義大利麵", description: "番茄肉醬配花椰菜。", image: "", available: true, soldOutOn: null, nameEn: "Tomato Meat Sauce Spaghetti", descriptionEn: "Spaghetti with tomato meat sauce and broccoli.", categoryEn: "Pasta" },
  { id: "demo-menu-udon", name: "日式炒烏龍麵", price: 110, category: "烏龍麵", description: "蝦仁和蔬菜一起快炒的烏龍麵。", image: "", available: true, soldOutOn: null, nameEn: "Japanese Stir-fried Udon", descriptionEn: "Udon stir-fried with shrimp and vegetables.", categoryEn: "Udon" }
];
export type SeedMember = [id: string, name: string, phone: string, joinedDaysAgo: number, demographics: Demographics | null];
export const FLAGSHIP_MEMBERS: SeedMember[] = [
  ["demo-member-001", "林小姐", "0911111111", 40, { gender: "女", birthYear: 1993, city: "台北市", district: "內湖區", occupation: "上班族", income: "4–6 萬", household: "單身", diet: ["不吃辣"], channel: "Instagram" }],
  ["demo-member-002", "陳先生", "0922222222", 30, { gender: "男", birthYear: 1988, city: "台北市", district: "中山區", occupation: "上班族", income: "6–8 萬", household: "有小孩", diet: [], channel: "朋友推薦" }],
  ["demo-member-003", "吳同學", "0933333333", 9, null],
  ["demo-member-004", "張媽媽", "0944444444", 95, { gender: "女", birthYear: 1971, city: "新北市", district: "板橋區", occupation: "家管", income: "不透露", household: "有小孩", diet: ["少油少鹽"], channel: "市集／活動" }],
  ["demo-member-005", "王先生", "0955555555", 65, null],
  ["demo-member-006", "李小姐", "0966666666", 35, { gender: "女", birthYear: 1998, city: "台北市", district: "大安區", occupation: "服務業", income: "2–4 萬", household: "與家人同住", diet: [], channel: "Instagram" }],
  ["demo-member-007", "黃同學", "0977777777", 4, null],
  ["demo-member-008", "周先生", "0988888888", 2, null],
  ["demo-member-009", "許小姐", "0912000111", 90, { gender: "女", birthYear: 1985, city: "台北市", district: "松山區", occupation: "軍公教", income: "4–6 萬", household: "情侶／已婚無子女", diet: [], channel: "Facebook" }],
  ["demo-member-010", "鄭先生", "0912000222", 28, { gender: "男", birthYear: 1990, city: "新北市", district: "汐止區", occupation: "自營／老闆", income: "8–10 萬", household: "有小孩", diet: ["不吃牛"], channel: "路過看到" }]
];
/** [member index or null for a guest, days ago, items as [menu index, quantity]] */
export const FLAGSHIP_HISTORY: [number | null, number, [number, number][]][] = [
  [0, 2, [[0, 1], [2, 1]]], [0, 9, [[0, 1]]], [0, 16, [[1, 1]]], [0, 24, [[0, 2]]],
  [1, 5, [[1, 2]]], [1, 20, [[2, 1]]],
  [2, 6, [[0, 2], [1, 1], [2, 1]]],
  [3, 70, [[2, 2]]], [3, 85, [[0, 1]]],
  [4, 60, [[1, 1]]],
  [5, 1, [[2, 1]]], [5, 6, [[0, 1]]], [5, 12, [[1, 1]]], [5, 19, [[0, 1], [1, 1]]], [5, 27, [[2, 1]]],
  [6, 3, [[0, 1]]],
  [8, 50, [[0, 1]]], [8, 63, [[1, 2]]], [8, 78, [[2, 1]]],
  [9, 4, [[1, 1]]], [9, 11, [[0, 1], [2, 1]]], [9, 25, [[0, 1]]],
  [null, 2, [[1, 1]]], [null, 8, [[0, 3]]]
];

export function defaultAssistant(): AssistantState { return { lastCheckAt: null, suggestionPostId: null, topicKey: null, idleDays: 0, reason: "" }; }
export function emptyDemographics(): Demographics { return { gender: "", birthYear: null, city: "", district: "", occupation: "", income: "", household: "", diet: [], channel: "" }; }
export function orderNumber(day: string, sequence: number): string { return `H${day.replace(/-/g, "").slice(4)}-${String(sequence).padStart(3, "0")}`; }

export function seedTruckState(now = new Date().toISOString()): TruckState {
  const today = taipeiDate(now);
  const tomorrow = taipeiDate(now, 1);
  const menu = structuredClone(FLAGSHIP_MENU);
  const members: Member[] = FLAGSHIP_MEMBERS.map(([id, name, phoneNumber, joined, demographics]) => ({
    id, name, phone: phoneNumber, lineBound: true, createdAt: isoOffset(now, -24 * joined - 3), demographics: demographics ? { ...emptyDemographics(), ...demographics } : null,
    profileAt: demographics ? isoOffset(now, -24 * joined) : null, consentAt: demographics ? isoOffset(now, -24 * joined) : null, optIn: true
  }));
  const perDay = new Map<string, number>();
  const history: Order[] = FLAGSHIP_HISTORY.map(([memberIndex, daysAgo, lines], index) => {
    const createdAt = isoOffset(now, -24 * daysAgo - 2 - (index % 5));
    const day = taipeiDate(createdAt);
    const sequence = (perDay.get(day) || 0) + 1; perDay.set(day, sequence);
    const items = lines.map(([menuIndex, quantity]) => { const item = menu[menuIndex]!; return { menuId: item.id, name: item.name, price: item.price, quantity }; });
    const member = memberIndex === null ? null : members[memberIndex]!;
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    return {
      id: `demo-hist-${String(index + 1).padStart(3, "0")}`, number: orderNumber(day, sequence),
      customer: member ? { name: member.name, phone: member.phone, lineBound: true } : { name: index % 2 ? "Amy" : "小宇", phone: index % 2 ? "0923456789" : "0934567890", lineBound: false },
      items, subtotal, discount: null, total: subtotal, status: "completed", createdAt, note: "", memberId: member?.id ?? null
    };
  });
  const current: Order[] = [
    { id: "demo-order-001", number: "D001", customer: { name: "林小姐", phone: "0911111111", lineBound: true }, items: [{ menuId: "demo-menu-main", name: "海陸炒泡麵", price: 100, quantity: 1 }], subtotal: 100, discount: null, total: 100, status: "new", createdAt: isoOffset(now, -0.15), note: "少辣", memberId: "demo-member-001" },
    { id: "demo-order-002", number: "D002", customer: { name: "Amy", phone: "0923456789", lineBound: false }, items: [{ menuId: "demo-menu-pasta", name: "番茄肉醬義大利麵", price: 120, quantity: 2 }], subtotal: 240, discount: null, total: 240, status: "preparing", createdAt: isoOffset(now, -0.3), note: "", memberId: null },
    { id: "demo-order-003", number: "D003", customer: { name: "吳同學", phone: "0933333333", lineBound: true }, items: [{ menuId: "demo-menu-udon", name: "日式炒烏龍麵", price: 110, quantity: 2 }], subtotal: 220, discount: null, total: 220, status: "completed", createdAt: isoOffset(now, -1), note: "", memberId: "demo-member-003" }
  ];
  const churned = ["demo-member-004", "demo-member-005", "demo-member-009"];
  const seeded: TruckState = {
    brand: {
      name: "海海人生行動餐車", shortName: "海海人生", category: "行動餐車", description: "新巨輪透過行動餐車培訓身心障礙者餐飲技能，創造穩定、友善的工作環境，支持自立生活。", location: "台灣",
      tagline: "新巨輪 · 共融就業餐車", since: "2020", nameEn: "Hai Hai Life Food Truck",
      descriptionEn: "Run by Hsin Chu Lun, our food truck trains people with disabilities in culinary skills and creates stable, friendly jobs that support independent living.",
      coverImage: "/static/truck/brand/truck-official.webp", instagram: "https://www.instagram.com/hsinchulun_foodtruck/", website: "https://www.hsinchulun.org/新巨輪-海海人生行動餐車介紹/"
    },
    sources: [
      { id: "demo-source-brand", title: "新巨輪官方｜餐車介紹", type: "brand", content: "海海人生行動餐車由新巨輪推動，培訓身心障礙者餐飲技能，創造穩定、友善且有尊嚴的工作機會，支持自立生活。官方使命來源（2020 開幕）：https://www.hsinchulun.org/新巨輪首創無礙餐車正式開幕！讓障礙者重拾尊嚴/ 。餐點介紹（2021）：https://www.hsinchulun.org/新巨輪-海海人生行動餐車介紹/ 。", status: "analyzed", createdAt: now },
      { id: "demo-source-social", title: "Instagram 品牌入口", type: "instagram", content: "品牌 Instagram：https://www.instagram.com/hsinchulun_foodtruck/。可連結 Meta 帳號後匯入既有貼文，讓品牌診斷參考實際文案。", status: "ready", createdAt: now },
      { id: "demo-source-voice", title: "品牌語氣設定", type: "note", content: "語氣親切、不煽情，像跟熟客聊天。貼文要寫清楚出車時間、地點和取餐方式。", status: "analyzed", createdAt: now }
    ],
    archetypes: ARCHETYPES.map(([id, label, score, description]) => ({ id, label, score, description })),
    diagnosis: {
      status: "ready", generatedAt: now, positioning: "培訓身心障礙夥伴的餐飲技能，透過穩定的餐車工作支持自立生活。", tone: ["溫暖親切", "友善共融", "資訊清楚"],
      toneNote: "用平常講話的口氣，多寫餐點和夥伴的實際狀況，少喊口號。", audience: [], audiences: SEED_AUDIENCES,
      differentiation: [], comparison: [],
      pillars: [
        { title: "出車資訊", detail: "時間、地點、預訂方式寫清楚，前一天發預告。", topics: ["本週出車時間與地點總整理", "下雨天也照常出車：線上先點不用排隊"] },
        { title: "招牌餐點", detail: "海陸炒泡麵、義大利麵等現做餐點的特寫與份量。", topics: ["海陸炒泡麵從下鍋到上桌的 3 分鐘", "一份 NT$100 的份量開箱"] },
        { title: "夥伴的日常", detail: "備料與出餐的過程，用平常口吻記錄成長。", topics: ["夥伴第一次獨立掌煎台的那天", "早上七點的備料現場"] },
        { title: "顧客與會員", detail: "感謝熟客、分享會員優惠，邀請大家再來。", topics: ["謝謝熟客留給夥伴的一句話", "會員專屬折扣碼怎麼用"] }
      ],
      summary: "根據新巨輪官網介紹和語氣設定，主要人格是照顧者，其次是凡人和探險家：對夥伴和顧客都細心，說話像跟熟客聊天，每次出車在不同地點。新增資料後可以重新診斷。", feedbackAt: null, engine: "rules"
    },
    posts: [
      { id: "demo-post-draft", platform: "instagram", title: "這週出車預告", topic: "週末出攤提醒", topicKey: "stall", caption: "這週海海人生要出車囉！\n海陸炒泡麵、番茄肉醬義大利麵都有，現點現做。\n時間地點會在前一天公布，可以先線上預訂，到了直接取餐。\n\n#海海人生 #行動餐車", image: "/static/truck/brand/truck-official.webp", cardTitle: "", status: "draft", createdAt: now, scheduledAt: null, publishedAt: null, metrics: null, mode: "demo" },
      { id: "demo-post-scheduled", platform: "facebook", title: "明天市集見", topic: "出攤公告", topicKey: "stall", caption: "明天下午海海人生在週末市集，14:00 到 18:00。\n想少排一點隊，可以先線上點餐，到了報名字取餐。", image: "/static/truck/brand/truck-official.webp", cardTitle: "", status: "scheduled", createdAt: isoOffset(now, -3), scheduledAt: isoOffset(now, 1), publishedAt: null, metrics: null, mode: "demo" },
      { id: "demo-post-published", platform: "instagram", title: "謝謝今天來吃的大家", topic: "品牌日常", topicKey: "thanks", caption: "今天的日式炒烏龍很快就賣完了，謝謝大家捧場！\n夥伴們從早上備料忙到收攤，辛苦了。下次出車時間會再公告。", image: "/static/truck/brand/truck-official.webp", cardTitle: "", status: "published", createdAt: isoOffset(now, -48), scheduledAt: null, publishedAt: isoOffset(now, -24), metrics: { reach: 2480, likes: 186, comments: 24, saves: 61, clicks: 93, manual: true }, mode: "demo" },
      { id: "demo-post-history", platform: "instagram", title: "夥伴的備料日常", topic: "夥伴備餐的日常", topicKey: "team", caption: "早上七點，夥伴已經在切菜、備料。\n每一份海陸炒泡麵的蝦仁和蔬菜都是當天準備的。", image: "/static/truck/brand/truck-official.webp", cardTitle: "", status: "published", createdAt: isoOffset(now, -24 * 9), scheduledAt: null, publishedAt: isoOffset(now, -24 * 8), metrics: { reach: 1830, likes: 142, comments: 17, saves: 48, clicks: 51, manual: true }, mode: "demo" }
    ],
    stalls: [
      { id: "demo-stall-today", title: "午間出攤", date: today, start: "11:00", end: "14:00", location: "校園廣場", notes: "" },
      { id: "demo-stall-next", title: "午後市集", date: tomorrow, start: "14:00", end: "18:00", location: "週末市集", notes: "" }
    ],
    menu,
    orders: [...current, ...history].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    members,
    coupons: [
      { id: "demo-coupon-back", code: "BACK40", label: "好久不見回流禮 折 NT$40", kind: "amount", value: 40, itemId: null, minSpend: 100, memberIds: churned, maxUses: null, uses: 0, usedBy: [], expiresAt: isoOffset(now, 24 * 20), source: "campaign", campaignId: "demo-campaign-back", active: true, createdAt: isoOffset(now, -24 * 10) },
      { id: "demo-coupon-ig", code: "IG20", label: "IG 粉絲折 NT$20", kind: "amount", value: 20, itemId: null, minSpend: 150, memberIds: null, maxUses: 100, uses: 0, usedBy: [], expiresAt: isoOffset(now, 24 * 30), source: "manual", campaignId: null, active: true, createdAt: isoOffset(now, -24 * 5) }
    ],
    campaigns: [
      { id: "demo-campaign-back", segment: "churned", segmentLabel: "流失客", kind: "coupon", title: "好久不見，回來吃飯吧", message: "最近好嗎？海海人生想念你了！點餐輸入 BACK40 折 NT$40（滿 NT$100），期限內有效。", couponId: "demo-coupon-back", couponCode: "BACK40", recipients: churned, sentAt: isoOffset(now, -24 * 10) }
    ],
    activity: [{ id: "demo-activity-start", text: "工作台已準備完成", date: now, type: "system" }],
    trends: null, assistant: defaultAssistant(), settings: structuredClone(DEFAULT_SETTINGS),
    workspace: { version: STATE_VERSION, createdAt: isoOffset(now, -24 * 120) }, revision: 0
  };
  seeded.diagnosis.audience = audienceText(SEED_AUDIENCES);
  seeded.diagnosis.comparison = buildComparison(seeded, now, new Map(Object.entries(SEED_JUDGEMENTS)), "rules");
  seeded.diagnosis.differentiation = advantages(seeded.diagnosis.comparison);
  return seeded;
}
export const SEED_AUDIENCES: AudienceEntry[] = [
  { label: "上班族午餐", situation: "出攤點附近的上班族，中午想先線上點好、到場直接取餐。" },
  { label: "市集遊客", situation: "週末逛市集時看到餐車，想吃一份現炒熱食。" },
  { label: "理念支持者", situation: "認同友善就業理念，願意特地來用消費支持夥伴。" }
];
export const SEED_JUDGEMENTS: Record<string, Judgement> = {
  signature: { store: "炒泡麵、義大利麵、烏龍麵三種現炒麵食，主打海陸炒泡麵。", verdict: "similar" },
  ingredients: { store: "每一份都由受訓夥伴現點現做，蝦仁和蔬菜當天備料。", verdict: "advantage" },
  price: { store: "單品 NT$100–120，份量實在。", verdict: "similar" },
  story: { store: "由新巨輪推動，培訓身心障礙者餐飲技能、支持自立生活，理念清楚。", verdict: "advantage" },
  venue: { store: "常出現在市集、校園與活動現場，接觸不同客群。", verdict: "advantage" }
};

/** A new merchant account starts with its own empty workspace. */
export function blankTruckState(name: string, now = new Date().toISOString()): TruckState {
  const storeName = name.trim().slice(0, L.brandName) || "我的餐車";
  return {
    brand: { name: storeName, shortName: storeName.replace(/(行動)?餐車$/, "").trim().slice(0, 12) || storeName.slice(0, 12), category: "行動餐車", description: "", location: "", tagline: "", since: "", nameEn: "", descriptionEn: "", coverImage: "", instagram: "", website: "" },
    sources: [], archetypes: ARCHETYPES.map(([id, label, , description]) => ({ id, label, score: 0, description })),
    diagnosis: { status: "empty", generatedAt: now, positioning: "", tone: [], toneNote: "", audience: [], audiences: [], differentiation: [], comparison: [], pillars: [], summary: "", feedbackAt: null, engine: "rules" },
    posts: [], stalls: [], menu: [], orders: [], members: [], coupons: [], campaigns: [],
    activity: [{ id: uuid("activity"), text: `${storeName} 的工作台已建立`, date: now, type: "system" }],
    trends: null, assistant: defaultAssistant(), settings: structuredClone(DEFAULT_SETTINGS), workspace: { version: STATE_VERSION, createdAt: now }, revision: 0
  };
}
