// Coupons.
import { HttpError } from "../schema";
import { TW_DISTRICTS } from "../../../pages/static/truck/tw-districts.mjs";
import { CHANNELS, CITIES, DIETS, GENDERS, HOUSEHOLDS, INCOMES, L, OCCUPATIONS, TRUCK_LIMITS, couponCode, find, integer, isSoldOut, isoOffset, phone, profileComplete, record, taipeiDate, text, uuid, type Coupon, type Demographics, type Member, type Order, type OrderItem, type TruckState } from "./core";
import { emptyDemographics } from "./seed";
export interface CouponCheck { ok: boolean; code: string; amount: number; label: string; error?: string; couponId?: string; minSpend?: number }
export function priceItems(state: TruckState, rawItems: unknown, now: string, strict: boolean): OrderItem[] {
  if (!Array.isArray(rawItems) || !rawItems.length || rawItems.length > 50) throw new HttpError("請選擇 1 至 50 個餐點項目。", 400);
  const quantities = new Map<string, number>();
  for (const raw of rawItems) {
    const item = record(raw); const menu = find(state.menu, item.menuId, "餐點");
    if (strict && (!menu.available || isSoldOut(menu, now))) throw new HttpError(`「${menu.name}」目前已售完。`, 400);
    if (typeof item.quantity !== "number" || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) throw new HttpError("每項餐點數量須為 1 至 99 的整數。", 400);
    const quantity = (quantities.get(menu.id) || 0) + item.quantity;
    if (quantity > 99) throw new HttpError("同一餐點最多可預訂 99 份。", 400);
    quantities.set(menu.id, quantity);
  }
  return [...quantities].map(([id, quantity]) => { const menu = find(state.menu, id, "餐點"); return { menuId: menu.id, name: menu.name, price: menu.price, quantity }; });
}
export function evaluateCoupon(state: TruckState, rawCode: unknown, items: OrderItem[], who: { memberId: string | null; phone: string }, now: string): CouponCheck {
  const code = typeof rawCode === "string" ? rawCode.trim().toUpperCase().slice(0, L.couponCode) : "";
  const fail = (error: string): CouponCheck => ({ ok: false, code, amount: 0, label: "", error });
  if (!code) return fail("請輸入折扣碼。");
  const coupon = state.coupons.find(row => row.code === code);
  if (!coupon || !coupon.active) return fail("找不到這個折扣碼，請確認大小寫與拼字。");
  if (coupon.expiresAt && coupon.expiresAt < now) return fail("這個折扣碼已過期。");
  if (coupon.maxUses !== null && coupon.uses >= coupon.maxUses) return fail("這個折扣碼已被使用完畢。");
  if (coupon.memberIds && (!who.memberId || !coupon.memberIds.includes(who.memberId))) return fail("這是會員專屬折扣碼，請以收到優惠的會員身分點餐。");
  if (coupon.usedBy.includes(who.memberId || "") || (who.phone && coupon.usedBy.includes(who.phone))) return fail("你已經使用過這個折扣碼。");
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  if (subtotal < coupon.minSpend) return fail(`消費滿 NT$${coupon.minSpend} 才能使用這個折扣碼。`);
  let amount = 0;
  if (coupon.kind === "amount") amount = coupon.value;
  else if (coupon.kind === "percent") amount = Math.round(subtotal * coupon.value / 100);
  else {
    const line = items.find(item => item.menuId === coupon.itemId);
    if (!line || line.quantity < 2) {
      const name = state.menu.find(item => item.id === coupon.itemId)?.name || "指定餐點";
      return fail(`買一送一需要點 2 份「${name}」。`);
    }
    amount = line.price * Math.floor(line.quantity / 2);
  }
  amount = Math.max(0, Math.min(subtotal, amount));
  return { ok: true, code, amount, label: coupon.label, couponId: coupon.id, minSpend: coupon.minSpend };
}
/** Gives a discount use back to the customer (cancelled order). */
export function releaseCoupon(state: TruckState, order: Order): void {
  if (!order.discount) return;
  const coupon = state.coupons.find(row => row.id === order.discount!.couponId);
  if (!coupon) return;
  coupon.uses = Math.max(0, coupon.uses - 1);
  const who = order.memberId || order.customer.phone;
  const index = coupon.usedBy.lastIndexOf(who);
  if (index >= 0) coupon.usedBy.splice(index, 1);
}
export function couponFromOffer(state: TruckState, raw: unknown, base: { label?: string; memberIds: string[] | null; source: Coupon["source"]; campaignId: string | null; now: string; days: number; code?: string }): Coupon {
  const offer = record(raw);
  const kind = offer.kind === "percent" || offer.kind === "bogo" ? offer.kind : "amount";
  const value = kind === "bogo" ? 0 : kind === "percent" ? integer(offer.value, "折扣百分比", 1, 90) : integer(offer.value, "折扣金額", 1, 5000);
  const itemId = kind === "bogo" ? find(state.menu, offer.itemId, "買一送一餐點").id : null;
  const minSpend = offer.minSpend === undefined || offer.minSpend === "" ? 0 : integer(offer.minSpend, "最低消費", 0, 100000);
  const itemName = itemId ? state.menu.find(item => item.id === itemId)?.name : "";
  const label = base.label || (kind === "bogo" ? `${itemName} 買一送一` : kind === "percent" ? `全單 ${100 - value} 折` : `折 NT$${value}`) + (minSpend ? `（滿 NT$${minSpend}）` : "");
  const taken = new Set(state.coupons.map(coupon => coupon.code));
  let code = base.code ? text(base.code, "折扣碼", L.couponCode).toUpperCase() : couponCode(kind === "bogo" ? "BOGO" : "VIP", taken);
  if (!/^[A-Z0-9]{3,20}$/.test(code)) throw new HttpError("折扣碼只能使用 3 至 20 個英文字母或數字。", 400);
  if (taken.has(code)) throw new HttpError("這個折扣碼已經存在，請換一個。", 409);
  if (state.coupons.length >= TRUCK_LIMITS.coupons) state.coupons = state.coupons.filter(coupon => coupon.active).slice(0, TRUCK_LIMITS.coupons - 1);
  code = code.toUpperCase();
  return {
    id: uuid("coupon"), code, label: label.slice(0, L.couponLabel), kind, value, itemId, minSpend, memberIds: base.memberIds, maxUses: null, uses: 0, usedBy: [],
    expiresAt: base.days ? isoOffset(base.now, base.days * 24) : null, source: base.source, campaignId: base.campaignId, active: true, createdAt: base.now
  };
}
export function demographicsFrom(raw: unknown, now: string): Demographics | null {
  const input = record(raw);
  if (!Object.keys(input).length) return null;
  const pick = (value: unknown, options: string[], label: string) => {
    if (value === undefined || value === null || value === "") return "";
    if (typeof value !== "string" || !options.includes(value)) throw new HttpError(`請從選項中選擇${label}。`, 400);
    return value;
  };
  const year = Number(taipeiDate(now).slice(0, 4));
  const birthYear = input.birthYear === undefined || input.birthYear === null || input.birthYear === "" ? null : integer(input.birthYear, "出生年", 1920, year - 8);
  const diet = Array.isArray(input.diet) ? [...new Set(input.diet.filter((value): value is string => typeof value === "string" && DIETS.includes(value)))] : [];
  const city = pick(typeof input.city === "string" ? input.city.replace(/臺/g, "台") : input.city, CITIES, "居住縣市");
  // The district must belong to the chosen city (the customer page offers only that city's districts).
  const district = text(input.district, "行政區", L.district, false).replace(/臺/g, "台");
  if (district && !city) throw new HttpError("請先選擇居住縣市，再選擇行政區。", 400);
  if (district && !TW_DISTRICTS[city]?.includes(district)) throw new HttpError(`${city}沒有「${district}」，請重新選擇行政區。`, 400);
  return {
    gender: pick(input.gender, GENDERS, "性別"), birthYear, city, district,
    occupation: pick(input.occupation, OCCUPATIONS, "職業"), income: pick(input.income, INCOMES, "月收入"), household: pick(input.household, HOUSEHOLDS, "家庭狀況"),
    diet, channel: pick(input.channel, CHANNELS, "得知管道")
  };
}
/**
 * Saves demographics and, the first time the core profile is complete, issues the member's reward code.
 * `replace` (the member editing their own profile) also clears optional answers they removed.
 */
export function applyProfile(state: TruckState, member: Member, raw: unknown, consent: boolean, now: string, replace = false): Coupon | null {
  const demographics = demographicsFrom(raw, now);
  if (!demographics) return null;
  if (!consent && !member.consentAt) throw new HttpError("填寫會員資料前，請先勾選同意個人資料使用說明。", 400);
  const wasComplete = profileComplete(member.demographics);
  const answered = Object.fromEntries(Object.entries(demographics).filter(([, value]) => value !== "" && value !== null && !(Array.isArray(value) && !value.length)));
  member.demographics = { ...emptyDemographics(), ...(replace ? {} : member.demographics || {}), ...answered } as Demographics;
  // A district kept from an earlier answer must still belong to the (possibly new) city.
  if (member.demographics.district && !TW_DISTRICTS[member.demographics.city]?.includes(member.demographics.district)) member.demographics.district = "";
  member.consentAt = member.consentAt || now;
  if (!profileComplete(member.demographics)) return null;
  member.profileAt = member.profileAt || now;
  const already = state.coupons.some(coupon => coupon.source === "profile" && coupon.memberIds?.includes(member.id));
  if (wasComplete || already || state.settings.profileReward <= 0) return null;
  const coupon = couponFromOffer(state, { kind: "amount", value: state.settings.profileReward }, { label: `會員資料完成禮 折 NT$${state.settings.profileReward}`, memberIds: [member.id], source: "profile", campaignId: null, now, days: state.settings.profileRewardDays });
  coupon.code = couponCode("HI", new Set(state.coupons.map(row => row.code)));
  coupon.maxUses = 1;
  state.coupons.unshift(coupon);
  return coupon;
}
