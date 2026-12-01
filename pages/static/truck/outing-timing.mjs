// 出攤時間判斷：哪一場是「下一場」、出車預告排得太晚。
// Worker（產文、AI 提示）和商家頁（排程提醒）共用這一份，兩邊對「下一場」的認定不會不一樣。

const TAIPEI_MS = 8 * 3600000;
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/** Taipei date (YYYY-MM-DD) and wall-clock time (HH:MM) of an ISO instant. */
export function taipeiParts(instant) {
  const iso = new Date(Date.parse(instant) + TAIPEI_MS).toISOString();
  return { date: iso.slice(0, 10), clock: iso.slice(11, 16) };
}

/** The instant a stall starts (its date and start time are Taipei wall-clock). */
export const stallStartMs = stall => Date.parse(`${stall.date}T${stall.start}:00+08:00`);

/** Stalls that have not ended yet, soonest first (one earlier today that is already over is left out). */
export function upcomingStalls(stalls, now) {
  const { date: today, clock } = taipeiParts(now);
  return [...(stalls || [])]
    .filter(stall => stall.date > today || (stall.date === today && (stall.end || stall.start) > clock))
    .sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
}

/** "11/19（四）" */
export const stallDay = stall => `${stall.date.slice(5).replace('-', '/')}（${WEEKDAYS[new Date(`${stall.date}T12:00:00Z`).getUTCDay()]}）`;

/**
 * An outing preview (topicKey "stall") scheduled at or after the start of the next stall reaches people too late.
 * Returns the stall and a message for the merchant, or null when the timing is fine or the post is not a preview.
 */
export function previewTiming(post, stalls, scheduledAt, now) {
  if (!post || post.topicKey !== 'stall') return null;
  const at = Date.parse(scheduledAt);
  if (!Number.isFinite(at)) return null;
  const stall = upcomingStalls(stalls, now)[0];
  if (!stall || at < stallStartMs(stall)) return null;
  return { stall, message: `這則出車預告會在 ${stallDay(stall)} ${stall.start} ${stall.location}開始後才發出，客人可能來不及看到。建議改到出攤前。` };
}
