// Food-truck workspace. The implementation lives in ../truck/ (one module per concern); this facade keeps the
// import path stable and exposes only the names that were public before the split.
export { LABEL_COLORS, BUILTIN_LABELS, STATE_VERSION, TRUCK_LIMITS, TRUCK_FIELD_LIMITS, CUSTOMER_ACTIONS, READ_ONLY_ACTIONS, ARCHETYPE_IDS, TOPICS, GENDERS, INCOMES, OCCUPATIONS, HOUSEHOLDS, CHANNELS, DIETS, CITIES, taipeiDate, isSoldOut, profileComplete, inferTopicKey, EXTRA_TOPIC_KEYS, type TruckSource, type Archetype, type Pillar, type AudienceEntry, type Verdict, type ComparisonRow, type Diagnosis, type Metrics, type Post, type Stall, type CalendarLabel, type TrendSource, type TrendOffer, type TrendHook, type PostTrend, type MenuItem, type Demographics, type OrderDiscount, type Order, type MemberLoginCode, type Member, type Coupon, type Campaign, type Trend, type TrendState, type AssistantState, type RfmSettings, type OrderingSettings, type TruckSettings, type TruckBrand, type TruckState, type ActionResult, type ActionExtras } from "../truck/core";
export { TONE_IDS, AUDIENCE_IDS, AI_BASELINE_IDS, audienceText, dataComparison } from "../truck/comparison";
export { seedTruckState, blankTruckState } from "../truck/seed";
export { upcomingStalls, ruleCaption, pickTopic, assistantPlan, calendarTrends, type AiPost } from "../truck/content";
export { evaluateCoupon, type CouponCheck } from "../truck/coupons";
export { applyTruckAction, trimTruckPosts, normalizeTruckState } from "../truck/reducer";
export { trackedOrderIds, publicView, subscriptionFrom, checkCoupon, type PublicSubscription, type PublicMember, type PublicOffer, type PublicMessage, type PublicMenuItem, type PublicOrder, type PublicView } from "../truck/public-view";
export { readTruckState, mutateTruckState, d1TruckStore, serveTruckApi, bodyBytes, readTruckMedia, handleTruckMedia, handleTruckRequest, referencedMediaKeys, cleanupTruckMedia, type TruckStore } from "../truck/storage";
