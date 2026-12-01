// Customer projection.
import { QUEUE_STATUSES, clean, couponCode, find, phone, profileComplete, record, taipeiDate, type Coupon, type Customer, type Demographics, type Member, type MenuItem, type Order, type OrderItem, type OrderingSettings, type Stall, type TruckState } from "./core";
import { evaluateCoupon, priceItems, type CouponCheck } from "./coupons";
export interface PublicSubscription { order?: string | null | undefined; member?: string | null | undefined }
/** The signed-in member's own record (only ever sent to the device holding that membership). */
export interface PublicMember { id: string; name: string; phone: string; profileComplete: boolean; createdAt: string; demographics: Demographics | null; optIn: boolean }
export interface PublicOffer { code: string; label: string; kind: Coupon["kind"]; value: number; itemId: string | null; minSpend: number; expiresAt: string | null }
export interface PublicMessage { id: string; title: string; message: string; sentAt: string; code: string | null }
export interface PublicMenuItem extends MenuItem { soldOut: boolean }
/** The visitor's own order, with how many orders are still ahead of it in the kitchen. */
export interface PublicOrder extends Order { ahead: number }
export interface PublicView {
  /** `myOrders`: only the orders this page follows (never the merchant's `orders` collection). */
  brand: TruckState["brand"]; menu: PublicMenuItem[]; stalls: Stall[]; order: PublicOrder | null; myOrders: PublicOrder[]; member: PublicMember | null;
  offers: PublicOffer[]; inbox: PublicMessage[]; rewards: { profileReward: number }; ordering: OrderingSettings; revision: number;
}
/** A customer page follows up to five of its own orders (comma-separated ids). */
export const MAX_TRACKED_ORDERS = 5;
export function trackedOrderIds(value: string | null | undefined): string[] {
  return [...new Set(String(value || "").split(",").map(id => id.trim()).filter(id => RECORD_ID.test(id)))].slice(0, MAX_TRACKED_ORDERS);
}
export function publicOrder(state: TruckState, order: Order): PublicOrder {
  // Orders are stored newest first, so a later index breaks a same-millisecond tie as "earlier".
  const position = state.orders.indexOf(order);
  const ahead = QUEUE_STATUSES.includes(order.status)
    ? state.orders.filter((row, index) => row.id !== order.id && QUEUE_STATUSES.includes(row.status) && (row.createdAt < order.createdAt || (row.createdAt === order.createdAt && index > position))).length
    : 0;
  return { ...order, ahead };
}
export function maskPhone(value: string): string { return value.length >= 7 ? `${value.slice(0, 4)}***${value.slice(-3)}` : value; }
export function memberView(_state: TruckState, member: Member): PublicMember {
  return { id: member.id, name: member.name, phone: maskPhone(member.phone), profileComplete: profileComplete(member.demographics), createdAt: member.createdAt, demographics: member.demographics ? structuredClone(member.demographics) : null, optIn: member.optIn };
}
export function offerView(coupon: Coupon): PublicOffer {
  return { code: coupon.code, label: coupon.label, kind: coupon.kind, value: coupon.value, itemId: coupon.itemId, minSpend: coupon.minSpend, expiresAt: coupon.expiresAt };
}
/** Customer-facing projection: menu, schedule and only the caller's own order/member — never other customers' details. */
export function publicView(state: TruckState, ids: PublicSubscription = {}, now = new Date().toISOString()): PublicView {
  const member = ids.member ? state.members.find(row => row.id === ids.member) ?? null : null;
  const today = taipeiDate(now);
  const myOrders = trackedOrderIds(ids.order).map(id => state.orders.find(row => row.id === id)).filter((row): row is Order => Boolean(row)).map(row => publicOrder(state, row));
  return {
    brand: state.brand,
    menu: state.menu.filter(item => item.available).map(item => ({ ...item, soldOut: item.soldOutOn === today })),
    stalls: state.stalls.filter(stall => stall.date >= taipeiDate(now, -1)).slice(0, 20),
    order: myOrders[0] ?? null,
    myOrders,
    ordering: state.settings.ordering,
    member: member ? memberView(state, member) : null,
    offers: member ? state.coupons.filter(coupon => coupon.active && coupon.memberIds?.includes(member.id) && !coupon.usedBy.includes(member.id) && (!coupon.expiresAt || coupon.expiresAt > now) && (coupon.maxUses === null || coupon.uses < coupon.maxUses)).map(offerView) : [],
    inbox: member ? state.campaigns.filter(campaign => campaign.recipients.includes(member.id)).slice(0, 20).map(campaign => ({ id: campaign.id, title: campaign.title, message: campaign.message, sentAt: campaign.sentAt, code: campaign.couponCode })) : [],
    rewards: { profileReward: state.settings.profileReward },
    revision: state.revision
  };
}
export const RECORD_ID = /^[A-Za-z0-9-]{1,100}$/;
export function subscriptionFrom(url: URL): PublicSubscription {
  const clean = (value: string | null) => value && RECORD_ID.test(value) ? value : null;
  const orders = trackedOrderIds(url.searchParams.get("order"));
  return { order: orders.length ? orders.join(",") : null, member: clean(url.searchParams.get("member")) };
}
/** Read-only customer check of a discount code against the current menu prices. */
export function checkCoupon(state: TruckState, rawPayload: unknown, now = new Date().toISOString()): CouponCheck {
  const payload = record(rawPayload);
  const member = typeof payload.memberId === "string" ? state.members.find(row => row.id === payload.memberId) ?? null : null;
  let items: OrderItem[];
  try { items = priceItems(state, payload.items, now, false); } catch (error) { return { ok: false, code: String(payload.code || ""), amount: 0, label: "", error: error instanceof Error ? error.message : "請先選擇餐點。" }; }
  const supplied = typeof payload.phone === "string" ? payload.phone.replace(/[\s()-]/g, "") : "";
  return evaluateCoupon(state, payload.code, items, { memberId: member?.id || null, phone: member?.phone || supplied }, now);
}
