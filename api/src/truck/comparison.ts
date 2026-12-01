// Brand DNA libraries (tone, audience) and the 一般餐車 baseline.
import { TONES, AUDIENCES, BASELINE } from "../../../pages/static/truck/brand-libraries.mjs";
import { clean, taipeiDate, type AudienceEntry, type ComparisonRow, type Coupon, type Payload, type Post, type TrendOffer, type TruckState, type Verdict } from "./core";
export const TONE_IDS = TONES.map(tone => tone.id);
export const AUDIENCE_IDS = AUDIENCES.map(audience => audience.id);
export const AI_BASELINE_IDS = BASELINE.filter(row => row.method === "ai").map(row => row.id);
export type Judgement = { store: string; verdict: Verdict };
export const NO_DATA = "資料不足，補充品牌資料後重新診斷。";
export const audienceText = (entries: AudienceEntry[]): string[] => entries.map(entry => entry.situation ? `${entry.label}：${entry.situation}` : entry.label);
/** Baseline lines judged from the truck's own records (menu, members, posts, stalls). */
export function dataComparison(state: TruckState, now: string): Map<string, Judgement> {
  const rows = new Map<string, Judgement>();
  const listed = state.menu.filter(item => item.available);
  rows.set("ordering", listed.length
    ? { store: "可以線上先點、到場取餐；顧客手機看得到前面還有幾單，餐好了會震動通知。", verdict: "advantage" }
    : { store: "還沒有上架餐點，顧客暫時無法線上點餐。", verdict: "unknown" });
  const members = state.members.length;
  const offers = state.coupons.some(coupon => coupon.active) || state.campaigns.length > 0;
  rows.set("membership", members
    ? { store: `已有 ${members} 位會員${offers ? "，提供專屬折扣碼與推播優惠" : "，還沒有推出回訪優惠"}。`, verdict: offers ? "advantage" : "similar" }
    : { store: "點餐頁已開放加入會員，目前還沒有會員。", verdict: "similar" });
  const since = Date.parse(now) - 30 * 86400000;
  const recent = state.posts.filter(post => post.status === "published" && Date.parse(post.publishedAt || "") >= since).length;
  rows.set("social", recent >= 6 ? { store: `近 30 天發了 ${recent} 篇，更新比一般餐車頻繁。`, verdict: "advantage" }
    : recent >= 2 ? { store: `近 30 天發了 ${recent} 篇，和一般餐車差不多。`, verdict: "similar" }
      : { store: `近 30 天只發了 ${recent} 篇，可以用貼文工作區固定發文。`, verdict: "weaker" });
  const today = taipeiDate(now);
  const soon = state.stalls.filter(stall => stall.date >= today && stall.date <= taipeiDate(now, 14)).length;
  rows.set("schedule", soon ? { store: `未來兩週已排定 ${soon} 場出攤，顧客在點餐頁就看得到時間地點。`, verdict: "advantage" }
    : { store: "未來兩週還沒有排定出攤，顧客不知道去哪裡找你。", verdict: "weaker" });
  const english = listed.filter(item => item.nameEn.trim()).length;
  rows.set("language", listed.length && english * 2 >= listed.length ? { store: `${english}/${listed.length} 道餐點有英文菜單，顧客可以切換 English 點餐。`, verdict: "advantage" }
    : { store: english ? `只有 ${english}/${listed.length} 道餐點有英文。` : "還沒有英文菜單。", verdict: "similar" });
  return rows;
}
/** Keyword estimate of the AI-judged lines, used when the LLM is unavailable. */
export function ruleJudgements(state: TruckState, evidence: string): Map<string, Judgement> {
  const rows = new Map<string, Judgement>();
  const listed = state.menu.filter(item => item.available);
  if (listed.length) {
    rows.set("signature", { store: `主打${listed.slice(0, 3).map(item => item.name).join("、")}。`, verdict: "similar" });
    const average = Math.round(listed.reduce((sum, item) => sum + item.price, 0) / listed.length);
    rows.set("price", { store: `菜單平均 NT$${average}。`, verdict: "similar" });
  }
  if (/現點現做|現炒|現做|當天|新鮮|在地|產地/.test(evidence)) rows.set("ingredients", { store: "資料中強調現點現做、當天備料。", verdict: "advantage" });
  if (/故事|理念|使命|初衷|培訓|公益|友善就業/.test(evidence)) rows.set("story", { store: "有對外說明的品牌故事與理念。", verdict: "advantage" });
  if (/市集|活動|校園|園區|演唱會|廟會/.test(evidence)) rows.set("venue", { store: "常出現在市集、校園或活動現場，接觸不同客群。", verdict: "advantage" });
  return rows;
}
/** The full 一般餐車 comparison in baseline order; the advantages become the differentiation. */
export function buildComparison(state: TruckState, now: string, judged: Map<string, Judgement>, basis: "ai" | "rules"): ComparisonRow[] {
  const measured = dataComparison(state, now);
  return BASELINE.map(base => {
    const row = base.method === "data" ? measured.get(base.id) : judged.get(base.id);
    return { id: base.id, label: base.label, typical: base.typical, store: row?.store || NO_DATA, verdict: row?.verdict || "unknown", basis: base.method === "data" ? "data" : basis };
  });
}
export const advantages = (rows: ComparisonRow[]): string[] => rows.filter(row => row.verdict === "advantage").map(row => `${row.label}：${row.store}`);
/** The 時事 offer the model suggested for a hook, kept within sane bounds (NT$5–100 off, or 5–50% off; code A–Z/0–9). */
export function trendOffer(raw: Payload, today: string): TrendOffer | null {
  const kind = raw.offerKind === "percent" ? "percent" : raw.offerKind === "amount" ? "amount" : null;
  const value = Math.round(Number(raw.offerValue));
  if (!kind || !Number.isFinite(value) || value <= 0) return null;
  const bounded = kind === "percent" ? Math.max(5, Math.min(50, value)) : Math.max(5, Math.min(100, value));
  const code = String(raw.offerCode || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  const fallback = kind === "percent" ? `全單 ${100 - bounded} 折` : `結帳折 NT$${bounded}`;
  return { label: clean(raw.offerLabel, 40) || `時事限定：${fallback}`, kind, value: bounded, code: code.length >= 3 ? code : `HOT${today.slice(5).replace("-", "")}` };
}
/** Makes sure a post that goes with a discount code tells customers the code, what it gives and until when. */
export function withCouponLine(caption: string, coupon: Coupon): string {
  if (caption.includes(coupon.code)) return caption;
  const until = coupon.expiresAt ? `（${taipeiDate(coupon.expiresAt).slice(5).replace("-", "/")} 前有效）` : "";
  const line = `🎟 結帳輸入折扣碼 ${coupon.code}：${coupon.label}${until}`;
  const tags = /\n\n(#[^\n]+)$/.exec(caption);
  return tags ? `${caption.slice(0, tags.index)}\n\n${line}${tags[0]}` : `${caption}\n\n${line}`;
}
/** Post topics for a pillar the model (or an older diagnosis) left without any. */
export function pillarTopics(title: string, detail: string): string[] {
  return [`${title}：這週想跟大家分享的事`, detail ? detail.replace(/[。！]$/, "").slice(0, 30) : `${title}的幕後故事`];
}
