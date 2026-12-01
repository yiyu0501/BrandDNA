export interface StallLike { date: string; start: string; end: string; location: string }
export function taipeiParts(instant: string): { date: string; clock: string };
export function stallStartMs(stall: StallLike): number;
export function upcomingStalls<T extends StallLike>(stalls: T[], now: string): T[];
export function stallDay(stall: StallLike): string;
export function previewTiming<T extends StallLike>(post: { topicKey?: string } | null | undefined, stalls: T[], scheduledAt: string, now: string): { stall: T; message: string } | null;
