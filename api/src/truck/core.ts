// Types, limits and shared helpers of the food-truck workspace.
import { Env, HttpError } from "../schema";
import { advantages } from "./comparison";
export interface TruckSource { id: string; title: string; type: string; content: string; status: "ready" | "analyzed"; createdAt: string; updatedAt?: string; mode?: "meta" }
export interface Archetype { id: string; label: string; score: number; description: string }
/** A content pillar with ready-to-use post topics (quick start in 貼文工作區 starts from these). */
export interface Pillar { title: string; detail: string; topics: string[] }
/** A core audience from the audience library, with this truck's buying situation. */
export interface AudienceEntry { label: string; situation: string }
export type Verdict = "advantage" | "similar" | "weaker" | "unknown";
/** One line of 「與一般餐車比較」: the baseline (團隊整理的參考基準) next to what this truck does. */
export interface ComparisonRow { id: string; label: string; typical: string; store: string; verdict: Verdict; basis: "data" | "ai" | "rules" }
export interface Diagnosis {
  /** `tone` holds tone-library labels; `audience` is the display text of `audiences`; `differentiation` lists the comparison's advantages. */
  status: "ready" | "empty"; generatedAt: string; positioning: string; tone: string[]; toneNote: string; audience: string[]; audiences: AudienceEntry[];
  differentiation: string[]; comparison: ComparisonRow[]; pillars: Pillar[]; summary: string; feedbackAt: string | null; engine: "ai" | "rules";
}
export interface Metrics {
  reach: number | null; likes: number | null; comments: number | null; saves: number | null; clicks: number | null;
  views?: number | null; shares?: number | null; fetchedAt?: string; period?: "lifetime"; reason?: string; manual?: boolean;
}
export interface Post {
  id: string; platform: "instagram" | "facebook"; title: string; topic: string; caption: string; image: string; cardTitle: string;
  status: "draft" | "approved" | "scheduled" | "published"; createdAt: string; scheduledAt: string | null;
  publishedAt: string | null; metrics: Metrics | null; mode: "demo" | "meta";
  topicKey?: string; suggested?: boolean; engine?: "ai" | "rules";
  /** Written from today's hot topic: the owner sees the sources and the risk warning while editing. */
  trend?: PostTrend;
  /** Calendar colour label id (built-in "post" when absent). */
  label?: string;
  meta?: {
    accountId: string; accountName: string; status: "approved" | "queued" | "publishing" | "published" | "failed" | "unknown" | "cancelled";
    image?: string; thumbnail?: string; version?: string; attempt?: string; remoteId?: string;
    kind?: "photo" | "text" | "link"; link?: string; permalink?: string | null; error?: string; imported?: boolean;
    containerId?: string; attemptedAt?: string;
    insightsCheckedAt?: string; insightsError?: string | null;
  };
}
export interface Stall { id: string; title: string; date: string; start: string; end: string; location: string; notes: string; label?: string }
/** A colour label on the calendar. Built-in: 出攤 (green) and 貼文 (orange); the merchant can add their own. */
export interface CalendarLabel { id: string; name: string; color: string }
export const LABEL_COLORS = ["green", "orange", "blue", "purple", "pink", "red", "teal", "yellow"];
export const BUILTIN_LABELS: CalendarLabel[] = [{ id: "stall", name: "出攤", color: "green" }, { id: "post", name: "貼文", color: "orange" }];
export const MAX_CUSTOM_LABELS = 12;
export interface TrendSource { title: string; url: string; source: string }
/** A 時事 offer that goes with a joke hook (`value`: NT$ off, or percent off for "percent"). */
export interface TrendOffer { label: string; kind: "amount" | "percent"; value: number; code: string }
/** One joke angle for a hot topic, e.g. 「買輝達賠錢，只好來吃炒麵療傷」, with its matching offer. */
export interface TrendHook { id: string; title: string; angle: string; topic: string; offer: TrendOffer | null }
export interface PostTrend {
  title: string; angle: string; riskLevel: "low" | "medium" | "high"; riskNote: string; sources: TrendSource[];
  summary?: string; hook?: { title: string; angle: string; offer: TrendOffer | null }; couponCode?: string;
}
export interface MenuItem {
  id: string; name: string; price: number; category: string; description: string; image: string;
  /** Listed on the customer menu. `soldOutOn` marks the Taipei date the item sold out; it is available again the next day. */
  available: boolean; soldOutOn: string | null; nameEn: string; descriptionEn: string; categoryEn: string;
}
export interface Demographics {
  gender: string; birthYear: number | null; city: string; district: string; occupation: string; income: string;
  household: string; diet: string[]; channel: string;
}
export interface Customer { name: string; phone: string; lineBound: boolean }
export interface OrderItem { menuId: string; name: string; price: number; quantity: number }
export type OrderStatus = "new" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
export interface OrderDiscount { code: string; label: string; amount: number; couponId: string }
export interface Order {
  id: string; number: string; customer: Customer; items: OrderItem[]; subtotal: number; discount: OrderDiscount | null; total: number;
  status: OrderStatus; createdAt: string; note: string; memberId: string | null;
  /** Last status change (elapsed time on the merchant board). */
  updatedAt?: string; cancelReason?: string;
}
/** One-time sign-in code a merchant hands to a member in person (new phone, cleared browser). */
export interface MemberLoginCode { code: string; expiresAt: string; attempts: number }
export interface Member extends Customer {
  id: string; createdAt: string; demographics: Demographics | null; profileAt: string | null; consentAt: string | null; optIn: boolean;
  loginCode?: MemberLoginCode | null;
}
export interface Coupon {
  id: string; code: string; label: string; kind: "amount" | "percent" | "bogo"; value: number; itemId: string | null; minSpend: number;
  memberIds: string[] | null; maxUses: number | null; uses: number; usedBy: string[]; expiresAt: string | null;
  source: "campaign" | "profile" | "manual"; campaignId: string | null; active: boolean; createdAt: string;
}
export interface Campaign {
  id: string; segment: string; segmentLabel: string; kind: "activity" | "coupon" | "profile"; title: string; message: string;
  couponId: string | null; couponCode: string | null; recipients: string[]; sentAt: string;
}
export interface Trend {
  id: string; title: string; why: string; topic: string; hashtags: string[]; kind: "holiday" | "season" | "insight" | "ai" | "hot"; date: string | null;
  /** Hot topics only: what happened, how much it is talked about (1–5), news links, risk, and joke hooks with offers. */
  traffic?: string; sources?: TrendSource[]; riskLevel?: "low" | "medium" | "high"; riskNote?: string;
  summary?: string; buzz?: number; hooks?: TrendHook[];
}
/** `items`: the three hottest topics a truck can play with; `avoid`: hot but high-risk topics (shown, not suggested); `seasonal`: holidays and the season. */
export interface TrendState { generatedAt: string; date: string; items: Trend[]; avoid: Trend[]; seasonal: Trend[]; engine: "ai" | "rules"; error?: string }
export interface AssistantState { lastCheckAt: string | null; suggestionPostId: string | null; topicKey: string | null; idleDays: number; reason: string }
export interface RfmSettings { loyalOrders: number; activeDays: number; churnDays: number; bigOrder: number }
/** Whether the customer page accepts new orders right now. */
export interface OrderingSettings { paused: boolean; message: string }
/** `labelRules`: post topic category → the label last chosen for it (pre-selected the next time). */
export interface TruckSettings { profileReward: number; profileRewardDays: number; rfm: RfmSettings; ordering: OrderingSettings; calendarLabels: CalendarLabel[]; labelRules: Record<string, string> }
export interface TruckBrand {
  name: string; shortName: string; category: string; description: string; location: string; tagline: string; since: string;
  nameEn: string; descriptionEn: string; coverImage: string; instagram: string; website: string;
}
export interface Activity { id: string; text: string; date: string; type: string }
export interface TruckState {
  brand: TruckBrand; sources: TruckSource[]; archetypes: Archetype[]; diagnosis: Diagnosis; posts: Post[]; stalls: Stall[];
  menu: MenuItem[]; orders: Order[]; members: Member[]; coupons: Coupon[]; campaigns: Campaign[]; activity: Activity[];
  trends: TrendState | null; assistant: AssistantState; settings: TruckSettings; workspace: { version: number; createdAt: string };
  revision: number;
}
export type Payload = Record<string, unknown>;
export type ActionResult = { state: TruckState; result: Record<string, unknown>; noop?: boolean };
/** Results prepared outside the pure reducer (LLM output, fetched pages, OCR text). Never taken from the client payload. */
export interface ActionExtras { ai?: unknown; prepared?: unknown; aiError?: string }
export type TruckEnv = Pick<Env, "DB"> & Partial<Pick<Env, "BUCKET">>;
export const ORDER_STEPS: OrderStatus[] = ["new", "accepted", "preparing", "ready", "completed"];
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = { new: "新訂單", accepted: "已接單", preparing: "製作中", ready: "可取餐", completed: "已完成", cancelled: "已取消" };
/** Orders still in the kitchen queue (counted for "前面還有幾單"). */
export const QUEUE_STATUSES: OrderStatus[] = ["new", "accepted", "preparing"];
export const LOGIN_CODE_MINUTES = 10;
export const LOGIN_CODE_ATTEMPTS = 5;
export const MAX_PHOTO = 5 * 1024 * 1024;
// At most 40 chunks + metadata per upload, under D1 Free's 50-query limit.
export const PHOTO_CHUNK_BYTES = 128 * 1024;
/** Chunks fetched per D1 query when streaming a stored photo (5 queries for a 5 MB image instead of 40). */
export const PHOTO_CHUNKS_PER_QUERY = 8;
export const MEDIA_CACHE = "public, max-age=31536000, immutable";
export const STATE_VERSION = 2;
/** Bounded collections keep every stored row and every write small. */
export const TRUCK_LIMITS = { sources: 100, posts: 200, stalls: 200, menu: 100, orders: 300, members: 300, coupons: 200, campaigns: 100, activity: 100 } as const;
/** Field limits shared with the merchant/customer forms (tests assert the forms never allow more). */
export const TRUCK_FIELD_LIMITS = {
  sourceTitle: 100, sourceContent: 20000, postTitle: 100, postCaption: 10000, postTopic: 500, cardTitle: 60,
  stallTitle: 100, stallLocation: 200, stallNotes: 2000, menuName: 100, menuCategory: 40, menuDescription: 1000,
  menuPriceMax: 100000, customerName: 40, orderNote: 1000, couponCode: 20, couponLabel: 60, campaignTitle: 60, campaignMessage: 500,
  brandName: 60, brandDescription: 1000, district: 20
} as const;
/** Actions a customer page may perform; everything else is merchant-only. */
export const CUSTOMER_ACTIONS = new Set(["order.create", "member.join", "member.profile", "coupon.check"]);
/** Actions answered from the current state without writing anything. */
export const READ_ONLY_ACTIONS = new Set(["coupon.check"]);
export const ARCHETYPES: [string, string, number, string][] = [
  ["caregiver", "照顧者", 92, "在意顧客和夥伴，服務細心、讓人放心。"],
  ["everyman", "凡人", 86, "像巷口熟悉的小吃攤，沒有距離感。"],
  ["explorer", "探險家", 78, "每次出車換個地點，認識不同的客人。"],
  ["creator", "創造者", 67, "願意嘗試新菜色和新的呈現方式。"],
  ["innocent", "天真者", 64, "說話簡單直接，不誇張。"],
  ["hero", "英雄", 60, "強調克服困難、把事情做好。"],
  ["jester", "小丑", 55, "語氣輕鬆，偶爾開點玩笑。"],
  ["lover", "愛人", 51, "重視吃東西時的感受和氣氛。"],
  ["sage", "智者", 47, "把餐點、份量和流程講清楚。"],
  ["magician", "魔法師", 43, "強調驚喜和轉變。"],
  ["ruler", "統治者", 36, "重視標準、品質一致和秩序。"],
  ["outlaw", "叛逆者", 30, "不照常規走，有自己的態度。"]
];
export const ARCHETYPE_IDS = ARCHETYPES.map(([id]) => id);

/** Content rotation used by quick start, the idle-post assistant and topic inference. */
export const TOPICS: { key: string; label: string; topic: string; keywords: RegExp }[] = [
  { key: "stall", label: "出車預告", topic: "本週出車預告：時間、地點與預訂方式", keywords: /出車|出攤|預告|市集|地點|擺攤/ },
  { key: "signature", label: "招牌菜推薦", topic: "推薦一道招牌菜", keywords: /招牌|推薦|必吃|人氣/ },
  { key: "team", label: "夥伴日常", topic: "夥伴備餐的日常", keywords: /夥伴|團隊|日常|員工|備餐/ },
  { key: "thanks", label: "顧客感謝", topic: "謝謝來吃的大家", keywords: /謝謝|感謝|捧場|回饋/ },
  { key: "offer", label: "會員優惠", topic: "會員專屬優惠活動", keywords: /優惠|折扣|會員|買一送一|活動|折價/ },
  { key: "behind", label: "食材與備料", topic: "今天的食材與備料", keywords: /食材|備料|新鮮|產地|料理/ },
  { key: "story", label: "品牌故事", topic: "我們為什麼開這台餐車", keywords: /故事|理念|初衷|使命|為什麼/ },
  { key: "seasonal", label: "季節限定", topic: "季節限定的暖心餐點", keywords: /季節|限定|冬|夏|秋|春|節日|節慶/ }
];
export const GENDERS = ["女", "男", "其他", "不透露"];
export const INCOMES = ["2 萬以下", "2–4 萬", "4–6 萬", "6–8 萬", "8–10 萬", "10 萬以上", "不透露"];
export const OCCUPATIONS = ["學生", "上班族", "服務業", "自由工作者", "軍公教", "自營／老闆", "家管", "退休", "其他"];
export const HOUSEHOLDS = ["單身", "情侶／已婚無子女", "有小孩", "與家人同住", "其他"];
export const CHANNELS = ["Instagram", "Facebook", "路過看到", "朋友推薦", "市集／活動", "其他"];
export const DIETS = ["素食", "不吃辣", "不吃牛", "海鮮過敏", "少油少鹽"];
export const CITIES = ["台北市", "新北市", "基隆市", "桃園市", "新竹市", "新竹縣", "苗栗縣", "台中市", "彰化縣", "南投縣", "雲林縣", "嘉義市", "嘉義縣", "台南市", "高雄市", "屏東縣", "宜蘭縣", "花蓮縣", "台東縣", "澎湖縣", "金門縣", "連江縣"];
export const DEFAULT_SETTINGS: TruckSettings = { profileReward: 30, profileRewardDays: 30, rfm: { loyalOrders: 3, activeDays: 30, churnDays: 45, bigOrder: 250 }, ordering: { paused: false, message: "" }, calendarLabels: [], labelRules: {} };
/** A label id the calendar knows (built-in or the merchant's own); empty means the default for that kind of event. */
export function labelId(state: TruckState, value: unknown, fallback: "post" | "stall"): string {
  if (value === undefined || value === null || value === "") return fallback;
  const id = text(value, "標籤", 100);
  if (![...BUILTIN_LABELS, ...state.settings.calendarLabels].some(label => label.id === id)) throw new HttpError("找不到這個標籤，請重新選擇。", 400);
  return id;
}

export const L = TRUCK_FIELD_LIMITS;
export function uuid(prefix: string): string { return `${prefix}-${crypto.randomUUID()}`; }
export function record(value: unknown): Payload { return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Payload : {}; }
export function text(value: unknown, label: string, max = 300, required = true): string {
  if (typeof value !== "string") { if (required) throw new HttpError(`請填寫${label}。`, 400); return ""; }
  const result = value.trim();
  if (required && !result) throw new HttpError(`請填寫${label}。`, 400);
  if (result.length > max) throw new HttpError(`${label}最多 ${max} 個字。`, 400);
  return result;
}
/** Lenient text for model output: trims and truncates instead of rejecting. */
export function clean(value: unknown, max: number): string { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
export function cleanList(value: unknown, max: number, itemMax: number): string[] {
  return Array.isArray(value) ? value.map(item => clean(item, itemMax)).filter(Boolean).slice(0, max) : [];
}
export function phone(value: unknown, required: boolean): string {
  const normalized = text(value, "手機號碼", 30, false).replace(/[\s()-]/g, "").replace(/^\+886/, "0");
  if (!normalized && required) throw new HttpError("請填寫手機號碼。", 400);
  if (normalized && !/^09\d{8}$/.test(normalized)) throw new HttpError("請填寫有效的台灣手機號碼（09 開頭共 10 碼）。", 400);
  return normalized;
}
export function integer(value: unknown, label: string, min: number, max: number): number {
  const number = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof number !== "number" || !Number.isInteger(number) || number < min || number > max) throw new HttpError(`${label}須為 ${min} 至 ${max} 的整數。`, 400);
  return number;
}
export function imageUrl(value: unknown, required = false): string {
  const url = text(value, "圖片網址", 2048, required);
  if (!url) return "";
  if (url.startsWith("/static/") || /^\/api\/truck\/media\/[a-zA-Z0-9_.-]+$/.test(url) || url.startsWith("/artifacts/")) return url;
  try { if (new URL(url).protocol === "https:") return url; } catch { /* report below */ }
  throw new HttpError("圖片網址必須為 HTTPS 或已上傳的圖片。", 400);
}
export function taipeiDate(instant: string, offset = 0): string { return new Date(Date.parse(instant) + (8 + offset * 24) * 3600000).toISOString().slice(0, 10); }
export function isoOffset(instant: string, hours: number): string { return new Date(Date.parse(instant) + hours * 3600000).toISOString(); }
export function daysSince(instant: string | null | undefined, now: string): number {
  const time = Date.parse(String(instant || ""));
  return Number.isFinite(time) ? Math.floor((Date.parse(now) - time) / 86400000) : Number.POSITIVE_INFINITY;
}
export function find<T extends { id: string }>(items: T[], id: unknown, label: string): T {
  const key = text(id, `${label}編號`, 100);
  const item = items.find(row => row.id === key);
  if (!item) throw new HttpError(`找不到${label}。`, 404);
  return item;
}
export function activity(state: TruckState, message: string, type: string, now: string): void {
  state.activity.unshift({ id: uuid("activity"), text: message, date: now, type });
  state.activity = state.activity.slice(0, TRUCK_LIMITS.activity);
}
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function couponCode(prefix: string, taken: Set<string>): string {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    const code = `${prefix}${Array.from(bytes, byte => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("")}`;
    if (!taken.has(code)) return code;
  }
}
export function isSoldOut(item: Pick<MenuItem, "soldOutOn">, now: string): boolean { return item.soldOutOn === taipeiDate(now); }
export function profileComplete(demographics: Demographics | null | undefined): boolean {
  return Boolean(demographics && demographics.gender && demographics.birthYear && demographics.city && demographics.occupation && demographics.income);
}
export function inferTopicKey(topic: string): string {
  return TOPICS.find(entry => entry.keywords.test(topic))?.key || "other";
}
/** Quick-start categories outside the rotation: a content pillar, today's hot topic, a seasonal idea. */
export const EXTRA_TOPIC_KEYS = ["pillar", "trend", "season"] as const;
