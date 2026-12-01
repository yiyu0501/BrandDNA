// Reducer.
import { HttpError } from "../schema";
import { TONES, AUDIENCES } from "../../../pages/static/truck/brand-libraries.mjs";
import { ARCHETYPES, BUILTIN_LABELS, DEFAULT_SETTINGS, EXTRA_TOPIC_KEYS, L, LABEL_COLORS, LOGIN_CODE_ATTEMPTS, LOGIN_CODE_MINUTES, MAX_CUSTOM_LABELS, ORDER_STATUS_LABELS, ORDER_STEPS, STATE_VERSION, TOPICS, TRUCK_LIMITS, activity, clean, cleanList, couponCode, find, imageUrl, inferTopicKey, integer, isoOffset, labelId, phone, profileComplete, record, taipeiDate, text, uuid, type ActionExtras, type ActionResult, type Activity, type AudienceEntry, type Campaign, type ComparisonRow, type Coupon, type Member, type MenuItem, type Order, type OrderDiscount, type OrderStatus, type Stall, type Trend, type TrendHook, type TrendSource, type TruckBrand, type TruckSettings, type TruckSource, type TruckState, type Verdict } from "./core";
import { AI_BASELINE_IDS, advantages, audienceText, buildComparison, pillarTopics, ruleJudgements, trendOffer, withCouponLine, type Judgement } from "./comparison";
import { FLAGSHIP_MENU, SEED_JUDGEMENTS, blankTruckState, defaultAssistant, seedTruckState } from "./seed";
import { aiPost, assistantPlan, buildPost, calendarTrends } from "./content";
import { applyProfile, couponFromOffer, evaluateCoupon, priceItems, releaseCoupon } from "./coupons";
import { memberView, offerView } from "./public-view";
/** Pure domain transition. Returned state is detached from the caller's state. */
export function applyTruckAction(input: TruckState, type: string, rawPayload: unknown = {}, now = new Date().toISOString(), extras: ActionExtras = {}): ActionResult {
  const state = structuredClone(input);
  const payload = record(rawPayload);
  const result: Record<string, unknown> = {};
  if (extras.aiError) result.aiNotice = extras.aiError;
  switch (type) {
    case "source.add": {
      const source: TruckSource = { id: uuid("source"), title: text(payload.title, "來源名稱", L.sourceTitle), type: text(payload.type || "note", "來源類型", 40), content: text(payload.content, "來源內容", L.sourceContent), status: "ready", createdAt: now };
      if (state.sources.length >= TRUCK_LIMITS.sources) throw new HttpError(`工作台最多可保存 ${TRUCK_LIMITS.sources} 筆來源，請先刪除不需要的資料。`, 400);
      state.sources.unshift(source); result.source = source;
      activity(state, `新增品牌資料：${source.title}`, "source", now); break;
    }
    case "source.update": {
      const source = find(state.sources, payload.id, "資料來源");
      if (payload.title !== undefined) source.title = text(payload.title, "來源名稱", L.sourceTitle);
      if (payload.type !== undefined) source.type = text(payload.type, "來源類型", 40);
      source.content = text(payload.content, "來源內容", L.sourceContent); source.status = "ready"; source.updatedAt = now;
      result.source = source; activity(state, `更新品牌資料：${source.title}`, "source", now); break;
    }
    case "source.delete": {
      const source = find(state.sources, payload.id, "資料來源");
      state.sources = state.sources.filter(row => row.id !== source.id); result.id = source.id;
      activity(state, `刪除品牌資料：${source.title}`, "source", now); break;
    }
    case "source.import": {
      const prepared = record(extras.prepared);
      const rawItems = Array.isArray(prepared.items) ? prepared.items : payload.kind === "batch" && Array.isArray(payload.items) ? payload.items : [];
      const items = rawItems.slice(0, 20).map(raw => {
        const item = record(raw);
        return { title: clean(item.title, L.sourceTitle) || "匯入資料", type: clean(item.type, 40) || "manual", content: clean(item.content, L.sourceContent) };
      }).filter(item => item.content);
      if (!items.length) throw new HttpError("沒有可匯入的內容，請確認檔案或圖片內容。", 400);
      if (state.sources.length + items.length > TRUCK_LIMITS.sources) throw new HttpError(`工作台最多可保存 ${TRUCK_LIMITS.sources} 筆來源，請先刪除不需要的資料。`, 400);
      const added = items.map(item => ({ id: uuid("source"), ...item, status: "ready" as const, createdAt: now }));
      state.sources.unshift(...added); result.sources = added; result.imported = added.length;
      activity(state, `匯入 ${added.length} 筆品牌資料`, "source", now); break;
    }
    case "source.analyze": {
      const sources = payload.id ? [find(state.sources, payload.id, "資料來源")] : state.sources;
      for (const source of sources) source.status = "analyzed";
      result.analyzed = sources.length; activity(state, `已分析 ${sources.length} 筆來源`, "diagnosis", now); break;
    }
    case "diagnosis.run": {
      if (!state.sources.length && !state.posts.some(post => post.meta?.imported)) throw new HttpError("請先新增品牌資料來源。", 400);
      const imported = state.posts.filter(post => post.meta?.imported);
      const feedback = state.sources.filter(source => source.mode === "meta" && source.type === "performance");
      const sources = imported.length || feedback.length ? state.sources.filter(source => source.type !== "performance" || source.mode === "meta") : state.sources;
      for (const source of sources) source.status = "analyzed";
      const ai = record(extras.ai);
      // The model may only pick from the libraries; anything else is dropped.
      const aiTones = [...new Set(cleanList(ai.tone, 8, 30))].map(id => TONES.find(tone => tone.id === id)?.label).filter((label): label is string => Boolean(label)).slice(0, 5);
      const aiReady = clean(ai.positioning, 400) && aiTones.length;
      if (aiReady) {
        const scores = new Map((Array.isArray(ai.archetypes) ? ai.archetypes : []).map(row => [clean(record(row).id, 20), Number(record(row).score)]));
        state.archetypes = ARCHETYPES.map(([id, label, base, description]) => {
          const score = scores.get(id);
          return { id, label, score: typeof score === "number" && Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : base, description };
        });
        const audiences = (Array.isArray(ai.audiences) ? ai.audiences : []).map(raw => {
          const row = record(raw); const entry = AUDIENCES.find(audience => audience.id === clean(row.id, 40));
          return entry ? { label: entry.label, situation: clean(row.situation, 80) } : null;
        }).filter((row, index, list): row is AudienceEntry => Boolean(row) && list.findIndex(other => other?.label === row!.label) === index).slice(0, 3);
        const judged = new Map<string, Judgement>();
        for (const raw of Array.isArray(ai.comparison) ? ai.comparison : []) {
          const row = record(raw); const id = clean(row.id, 40); const store = clean(row.store, 120);
          if (AI_BASELINE_IDS.includes(id) && store) judged.set(id, { store, verdict: row.verdict === "advantage" || row.verdict === "similar" ? row.verdict : "unknown" });
        }
        const comparison = buildComparison(state, now, judged, "ai");
        state.diagnosis = {
          status: "ready", generatedAt: now, positioning: clean(ai.positioning, 400), tone: aiTones, toneNote: clean(ai.toneNote, 300),
          audience: audienceText(audiences), audiences, differentiation: advantages(comparison), comparison,
          pillars: (Array.isArray(ai.pillars) ? ai.pillars : []).map(raw => {
            const row = record(raw); const title = clean(row.title, 30); const detail = clean(row.detail, 160);
            const topics = cleanList(row.topics, 3, 60);
            return { title, detail, topics: topics.length ? topics : pillarTopics(title, detail) };
          }).filter(row => row.title).slice(0, 5),
          summary: clean(ai.summary, 800), feedbackAt: state.diagnosis.feedbackAt, engine: "ai"
        };
      } else {
        const evidence = [...sources.map(source => source.content), ...imported.map(post => post.caption)].join("\n");
        const hasWarmth = /溫暖|照顧|友善|陪伴|支持/.test(evidence);
        const hasTravel = /出攤|餐車|街角|移動|市集/.test(evidence);
        const hasMission = /培訓身心障礙者餐飲技能/.test(evidence);
        const hasPreorder = /預訂|預約|線上|取餐/.test(evidence);
        const dishes = state.menu.filter(item => item.available).slice(0, 2).map(item => item.name);
        state.archetypes = ARCHETYPES.map(([id, label, base, description]) => ({ id, label, score: Math.min(98, base + (id === "caregiver" && hasWarmth ? 3 : 0) + (id === "explorer" && hasTravel ? 5 : 0)), description }));
        // Keyword estimate, still limited to the libraries.
        const toneIds = ["warm", hasMission ? "inclusive" : /幽默|好笑|有趣|俏皮/.test(evidence) ? "playful" : "honest", "clear", ...(/職人|手作|堅持|現做|現炒/.test(evidence) ? ["craft"] : [])];
        const audienceIds = [/學生|校園/.test(evidence) ? "students" : "office-lunch", hasTravel ? "market-goers" : "regulars", hasMission || /理念|公益|環保/.test(evidence) ? "social-good" : "commuters"];
        const audiences = audienceIds.map(id => AUDIENCES.find(entry => entry.id === id)!).map(entry => ({ label: entry.label, situation: entry.definition }));
        const comparison = buildComparison(state, now, ruleJudgements(state, evidence), "rules");
        const pillars = [{ title: "出車資訊", detail: "時間、地點、預訂方式寫清楚，前一天發預告。", topics: ["本週出車時間與地點總整理", hasPreorder ? "線上先點、到場取餐怎麼用" : "第一次來怎麼找到我們"] }, { title: "招牌餐點", detail: dishes.length ? `${dishes.join("、")}的特寫與份量。` : "主力餐點的特寫與份量。", topics: dishes.length ? [`${dishes[0]}從下鍋到上桌`, `一份${dishes[0]}的份量開箱`] : ["招牌餐點從下鍋到上桌", "一份餐的份量開箱"] }, hasMission ? { title: "夥伴的日常", detail: "備料與出餐的過程，用平常口吻記錄成長。", topics: ["夥伴第一次獨立掌煎台的那天", "早上七點的備料現場"] } : { title: "品牌故事", detail: "為什麼開這台餐車、堅持什麼。", topics: ["我們為什麼開這台餐車", "一件我們一直堅持的小事"] }, { title: "顧客與會員", detail: "感謝熟客、分享會員優惠，邀請大家再來。", topics: ["謝謝熟客留給我們的一句話", "會員專屬折扣碼怎麼用"] }];
        state.diagnosis = {
          status: "ready", generatedAt: now,
          positioning: hasMission ? `${state.brand.shortName}：培訓身心障礙夥伴的餐飲技能，透過穩定的餐車工作支持自立生活。` : `${state.brand.shortName}：在不同地點出車的行動餐車，可以線上預訂、現場取餐。`,
          tone: [...new Set(toneIds)].map(id => TONES.find(tone => tone.id === id)!.label), toneNote: "用平常講話的口氣，多寫餐點和現場的實際狀況，少喊口號。",
          audience: audienceText(audiences), audiences, differentiation: advantages(comparison), comparison,
          pillars,
          summary: `參考 ${sources.length} 筆來源${imported.length ? `與 ${imported.length} 則匯入貼文` : ""}。${feedback.length ? `其中 ${feedback.length} 筆為 Meta 實際成效回饋。` : ""}主要人格是照顧者，其次是凡人${hasTravel ? "和探險家" : ""}。${hasMission ? "提到夥伴時用平常的口吻，不刻意煽情；" : ""}貼文要寫清楚出車時間、地點和預訂方式。`,
          feedbackAt: state.diagnosis.feedbackAt, engine: "rules"
        };
      }
      result.diagnosis = state.diagnosis; result.engine = state.diagnosis.engine; activity(state, "已重新建立 Brand DNA", "diagnosis", now); break;
    }
    case "post.generate": {
      const platform = payload.platform || "instagram";
      if (platform !== "instagram" && platform !== "facebook") throw new HttpError("請選擇 Instagram 或 Facebook。", 400);
      const topic = text(payload.topic, "貼文主題", L.postTopic);
      const trend = typeof payload.trendId === "string" ? state.trends?.items.find(item => item.id === payload.trendId && item.kind === "hot") : undefined;
      const hook = trend && typeof payload.hookId === "string" ? trend.hooks?.find(item => item.id === payload.hookId) : undefined;
      // A 時事 discount code created for this post (any active code of this truck can be mentioned).
      const wanted = typeof payload.couponCode === "string" ? payload.couponCode.trim().toUpperCase() : "";
      const coupon = wanted ? state.coupons.find(row => row.code === wanted && row.active) : undefined;
      if (wanted && !coupon) throw new HttpError(`找不到可以使用的折扣碼 ${wanted}，請到會員管理確認。`, 400);
      const known = (key: unknown) => typeof key === "string" && (TOPICS.some(entry => entry.key === key) || (EXTRA_TOPIC_KEYS as readonly string[]).includes(key));
      const topicKey = trend ? "trend" : known(payload.topicKey) ? payload.topicKey as string : inferTopicKey(topic);
      if (state.posts.filter(item => item.mode === "meta").length >= TRUCK_LIMITS.posts) throw new HttpError("工作台的貼文已達儲存上限。", 409);
      const post = buildPost(state, platform, topic, topicKey, now, aiPost(extras.ai), payload.image === undefined ? undefined : imageUrl(payload.image));
      // A post written from a hot topic keeps the sources and the risk warning for the owner (never published in the caption).
      if (trend) {
        post.trend = { title: trend.title, angle: hook?.angle || trend.why, riskLevel: trend.riskLevel || "medium", riskNote: trend.riskNote || "", sources: trend.sources || [], ...(trend.summary ? { summary: trend.summary } : {}), ...(hook ? { hook: { title: hook.title, angle: hook.angle, offer: hook.offer } } : {}), ...(coupon ? { couponCode: coupon.code } : {}) };
        if (hook && post.engine === "rules") post.caption = `${hook.title}！\n\n${post.caption}`;
      }
      if (coupon) post.caption = withCouponLine(post.caption, coupon);
      state.posts.unshift(post); result.post = post; result.engine = post.engine;
      activity(state, `已產生 ${platform === "instagram" ? "Instagram" : "Facebook"} 草稿：${post.title}`, "content", now); break;
    }
    case "assistant.check": {
      const plan = assistantPlan(state, now, payload.force === true);
      if (!plan.suggest) {
        if (plan.reason === "checked-today" || plan.reason === "pending-suggestion") return { state: input, result: { skipped: plan.reason }, noop: true };
        state.assistant = { ...state.assistant, lastCheckAt: now, reason: plan.reason };
        result.skipped = plan.reason; break;
      }
      const previous = state.posts.find(post => post.id === state.assistant.suggestionPostId && post.status === "draft" && post.suggested);
      if (previous) state.posts = state.posts.filter(post => post.id !== previous.id);
      const platform = payload.platform === "facebook" ? "facebook" : "instagram";
      const post = { ...buildPost(state, platform, plan.topic.topic, plan.topic.key, now, aiPost(extras.ai)), suggested: true };
      state.posts.unshift(post);
      state.assistant = { lastCheckAt: now, suggestionPostId: post.id, topicKey: plan.topic.key, idleDays: plan.idleDays, reason: "idle" };
      result.post = post; result.engine = post.engine;
      activity(state, `已 ${plan.idleDays} 天沒有發文，系統準備了「${plan.topic.label}」草稿`, "assistant", now); break;
    }
    case "assistant.dismiss": {
      const post = state.posts.find(row => row.id === state.assistant.suggestionPostId);
      if (post && post.status === "draft" && post.suggested && payload.discard === true) state.posts = state.posts.filter(row => row.id !== post.id);
      else if (post) delete post.suggested;
      state.assistant = { ...state.assistant, suggestionPostId: null };
      result.dismissed = true; break;
    }
    case "trends.refresh": {
      // Hot topics come only from the server-side fetch (extras.prepared), never from the client payload.
      const today = taipeiDate(now);
      const prepared = record(extras.prepared);
      const signals = record(prepared.signals);
      // Reference links come only from the fetched feeds (by the id the model cites), never from the model's text.
      const linkOf = (raw: unknown): TrendSource | null => {
        const row = record(raw); const url = clean(row.url, 2048);
        return /^https?:\/\//i.test(url) ? { title: clean(row.title, 160) || url, url, source: clean(row.source, 60) } : null;
      };
      const refs = new Map<string, TrendSource[]>();
      for (const raw of Array.isArray(signals.headlines) ? signals.headlines : []) { const row = record(raw); const link = linkOf(row); if (link && typeof row.id === "string") refs.set(row.id, [link]); }
      const searches = (Array.isArray(signals.searches) ? signals.searches : []).map(record);
      for (const row of searches) if (typeof row.id === "string") refs.set(row.id, (Array.isArray(row.sources) ? row.sources : []).map(linkOf).filter((link): link is TrendSource => Boolean(link)).slice(0, 2));
      const newsSearch = (name: string): TrendSource => ({ title: `Google 新聞：${name}`, url: `https://news.google.com/search?q=${encodeURIComponent(name)}&hl=zh-TW&gl=TW&ceid=TW:zh-Hant`, source: "Google 新聞" });
      const levels = ["low", "medium", "high"] as const;
      const genericRisk = "還沒有 AI 協助判斷這個話題，請先點開來源新聞確認事件內容，再決定要不要搭。";
      const aiTopics = (Array.isArray(record(extras.ai).topics) ? record(extras.ai).topics as unknown[] : []).map(record);
      let topics: Trend[] = aiTopics.map((row, index) => {
        const name = clean(row.name, 30);
        const id = `hot-${today}-${index + 1}`;
        const riskLevel = levels.find(level => level === row.riskLevel) ?? "medium";
        const sources = [...new Map(cleanList(row.refs, 10, 10).flatMap(ref => refs.get(ref) || []).map(link => [link.url, link])).values()].slice(0, 3);
        const hooks: TrendHook[] = riskLevel === "high" ? [] : (Array.isArray(row.hooks) ? row.hooks : []).map(record).map((hook, n) => ({
          id: `${id}-k${n + 1}`, title: clean(hook.title, 40), angle: clean(hook.angle, 160), topic: clean(hook.topic, L.postTopic) || clean(hook.title, 40), offer: trendOffer(hook, today)
        })).filter(hook => hook.title).slice(0, 3);
        return {
          id, title: name, kind: "hot" as const, date: today, summary: clean(row.summary, 160), buzz: Math.max(1, Math.min(5, Math.round(Number(row.buzz) || 1))),
          riskLevel, riskNote: clean(row.riskNote, 240) || genericRisk, sources: sources.length ? sources : [newsSearch(name)], hooks,
          why: hooks[0]?.angle || clean(row.summary, 160), topic: hooks[0]?.topic || `今天大家都在聊「${name}」`,
          hashtags: riskLevel === "high" ? [] : cleanList(row.hashtags, 3, 30).map(tag => tag.replace(/^#/, ""))
        };
      }).filter(topic => topic.title);
      const fromModel = topics.length > 0;
      if (!fromModel) {
        // Without the model: the top search spikes, each with one plain hook and a small offer to start from.
        topics = searches.slice(0, 3).map((row, index) => {
          const name = clean(row.title, 30);
          const id = `hot-${today}-${index + 1}`;
          const hook: TrendHook = { id: `${id}-k1`, title: `大家都在聊「${name}」`, angle: "輕鬆帶到這個話題，再推薦一道招牌餐點。", topic: `今天大家都在聊「${name}」`, offer: { label: "時事限定：結帳折 NT$10", kind: "amount", value: 10, code: `HOT${today.slice(5).replace("-", "")}` } };
          const links = refs.get(String(row.id)) || [];
          return { id, title: name, kind: "hot" as const, date: today, traffic: clean(row.traffic, 20), buzz: 3 - index, riskLevel: "medium" as const, riskNote: genericRisk, sources: links.length ? links : [newsSearch(name)], hooks: [hook], why: hook.angle, topic: hook.topic, hashtags: [] };
        }).filter(topic => topic.title);
      }
      // 最熱又最好玩的前三; high-risk topics are listed separately (with sources) but never suggested.
      const byBuzz = (a: Trend, b: Trend) => (b.buzz || 0) - (a.buzz || 0);
      const fresh = topics.filter(topic => topic.riskLevel !== "high").sort(byBuzz).slice(0, 3);
      const avoid = topics.filter(topic => topic.riskLevel === "high").sort(byBuzz).slice(0, 3);
      const sameDay = state.trends?.date === today;
      const items = fresh.length ? fresh : sameDay ? state.trends!.items : [];
      const seasonal = calendarTrends(state, now).filter(item => item.kind === "holiday" || item.kind === "season");
      const error = items.length ? "" : clean(prepared.error, 200) || "今天的熱門話題暫時抓不到，稍後再按「更新」。";
      state.trends = { generatedAt: now, date: today, items, avoid: fresh.length || avoid.length ? avoid : sameDay ? state.trends!.avoid : [], seasonal, engine: fresh.length && fromModel ? "ai" : "rules", ...(error ? { error } : {}) };
      result.trends = state.trends; result.engine = state.trends.engine; break;
    }
    case "label.save": {
      const name = text(payload.name, "標籤名稱", 8);
      if (typeof payload.color !== "string" || !LABEL_COLORS.includes(payload.color)) throw new HttpError("請從色票選擇一個顏色。", 400);
      const labels = state.settings.calendarLabels;
      const existing = payload.id ? find(labels, payload.id, "標籤") : null;
      if ([...BUILTIN_LABELS, ...labels].some(label => label.name === name && label.id !== existing?.id)) throw new HttpError(`已經有「${name}」這個標籤了。`, 409);
      if (!existing && labels.length >= MAX_CUSTOM_LABELS) throw new HttpError(`最多可以建立 ${MAX_CUSTOM_LABELS} 個自訂標籤，請先刪除用不到的。`, 400);
      const label = existing ? Object.assign(existing, { name, color: payload.color }) : { id: uuid("label"), name, color: payload.color };
      if (!existing) labels.push(label);
      result.label = label; activity(state, `${existing ? "已更新" : "已新增"}行事曆標籤：${name}`, "settings", now); break;
    }
    case "label.delete": {
      const label = find(state.settings.calendarLabels, payload.id, "標籤");
      state.settings.calendarLabels = state.settings.calendarLabels.filter(row => row.id !== label.id);
      // Events that used it go back to the default colour for their kind.
      for (const post of state.posts) if (post.label === label.id) delete post.label;
      for (const stall of state.stalls) if (stall.label === label.id) delete stall.label;
      for (const [key, value] of Object.entries(state.settings.labelRules)) if (value === label.id) delete state.settings.labelRules[key];
      result.id = label.id; activity(state, `已刪除行事曆標籤：${label.name}`, "settings", now); break;
    }
    case "post.update": {
      let post = find(state.posts, payload.id, "貼文");
      if (post.meta?.status === "unknown" || post.meta?.status === "publishing" || post.meta?.status === "queued") {
        throw new HttpError("請先取消排程或確認 Meta 發文結果，再修改內容。", 409);
      }
      if (post.mode === "meta" && post.status === "published") {
        if (state.posts.filter(item => item.mode === "meta").length >= TRUCK_LIMITS.posts) throw new HttpError("工作台的貼文已達儲存上限。", 409);
        post = { ...post, id: uuid("post"), createdAt: now };
        state.posts.unshift(post);
      }
      if (post.mode === "meta") {
        post.mode = "demo";
        delete post.meta;
      }
      if (payload.title !== undefined) post.title = text(payload.title, "貼文標題", L.postTitle);
      if (payload.caption !== undefined) post.caption = text(payload.caption, "貼文文案", L.postCaption);
      if (payload.image !== undefined) post.image = imageUrl(payload.image);
      if (payload.cardTitle !== undefined) post.cardTitle = text(payload.cardTitle, "圖片標題卡", L.cardTitle, false);
      post.status = "draft"; post.scheduledAt = null; post.publishedAt = null; post.metrics = null;
      result.post = post; activity(state, `已修改草稿（需重新確認）：${post.title}`, "content", now); break;
    }
    case "post.delete": {
      const post = find(state.posts, payload.id, "貼文");
      if (post.mode === "meta" && post.meta && ["queued", "publishing", "unknown"].includes(post.meta.status)) throw new HttpError("請先取消 Meta 排程或確認發文結果，再刪除。", 409);
      state.posts = state.posts.filter(row => row.id !== post.id);
      if (state.assistant.suggestionPostId === post.id) state.assistant = { ...state.assistant, suggestionPostId: null };
      result.id = post.id; activity(state, `已刪除貼文：${post.title}`, "content", now); break;
    }
    case "post.approve": {
      const post = find(state.posts, payload.id, "貼文");
      if (post.status !== "draft") throw new HttpError("只有草稿可以進行審核。", 409);
      post.status = "approved"; delete post.suggested;
      if (state.assistant.suggestionPostId === post.id) state.assistant = { ...state.assistant, suggestionPostId: null };
      result.post = post; activity(state, `已確認貼文：${post.title}`, "approval", now); break;
    }
    case "post.schedule": {
      const post = find(state.posts, payload.id, "貼文");
      if (post.mode === "meta") throw new HttpError("請使用 Meta 排程。", 409);
      if (post.status !== "approved" && post.status !== "scheduled") throw new HttpError("請先完成貼文審核，再設定排程。", 409);
      const raw = text(payload.scheduledAt, "排程時間", 80);
      const zoned = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(raw) ? `${raw}+08:00` : raw;
      const time = Date.parse(zoned);
      if (!Number.isFinite(time) || time <= Date.parse(now)) throw new HttpError("請選擇未來的排程時間。", 400);
      post.status = "scheduled"; post.scheduledAt = new Date(time).toISOString();
      if (payload.label !== undefined) {
        const label = labelId(state, payload.label, "post");
        if (label === "post") delete post.label; else post.label = label;
        // Remember the choice for this kind of post: the next one of the same category starts with this label.
        if (post.topicKey) { if (label === "post") delete state.settings.labelRules[post.topicKey]; else state.settings.labelRules[post.topicKey] = label; }
      }
      result.post = post;
      activity(state, `已排程：${post.title}`, "schedule", now); break;
    }
    case "post.label": {
      // Calendar colour of a post (also for Meta-scheduled posts, whose schedule goes through the Meta queue).
      const post = find(state.posts, payload.id, "貼文");
      const label = labelId(state, payload.label, "post");
      if (label === "post") delete post.label; else post.label = label;
      if (post.topicKey) { if (label === "post") delete state.settings.labelRules[post.topicKey]; else state.settings.labelRules[post.topicKey] = label; }
      result.post = post; break;
    }
    case "post.publish": {
      const post = find(state.posts, payload.id, "貼文");
      if (post.mode === "meta") throw new HttpError("請使用 Meta 發布。", 409);
      if (post.status !== "approved" && post.status !== "scheduled") throw new HttpError("請先完成貼文審核，再標記為已發布。", 409);
      post.status = "published"; post.publishedAt = now; post.metrics = null;
      result.post = post; activity(state, `已發布：${post.title}`, "publish", now); break;
    }
    case "post.metrics": {
      const post = find(state.posts, payload.id, "貼文");
      if (post.mode === "meta") throw new HttpError("Meta 貼文的成效會自動同步。", 409);
      if (post.status !== "published") throw new HttpError("貼文發布後才能填寫成效。", 409);
      const metric = (key: string, label: string) => integer(payload[key] ?? 0, label, 0, 100000000);
      post.metrics = { reach: metric("reach", "觸及"), likes: metric("likes", "按讚"), comments: metric("comments", "留言"), saves: metric("saves", "收藏"), clicks: metric("clicks", "連結點擊"), manual: true, fetchedAt: now };
      result.post = post; activity(state, `已更新貼文成效：${post.title}`, "analytics", now); break;
    }
    case "stall.save": {
      const date = text(payload.date, "出攤日期", 10);
      const start = text(payload.start, "開始時間", 5); const end = text(payload.end, "結束時間", 5);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00+08:00`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) throw new HttpError("出攤日期格式不正確。", 400);
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end) || end <= start) throw new HttpError("結束時間必須晚於開始時間。", 400);
      const previous = payload.id ? find(state.stalls, payload.id, "出攤行程") : null;
      const label = payload.label !== undefined ? labelId(state, payload.label, "stall") : previous?.label || "stall";
      const stall: Stall = { id: previous?.id || uuid("stall"), title: text(payload.title, "出攤名稱", L.stallTitle), date, start, end, location: text(payload.location, "出攤地點", L.stallLocation), notes: text(payload.notes, "備註", L.stallNotes, false), ...(label !== "stall" ? { label } : {}) };
      if (previous && label === "stall") delete previous.label;
      if (!previous && state.stalls.length >= TRUCK_LIMITS.stalls) throw new HttpError(`工作台最多可保存 ${TRUCK_LIMITS.stalls} 筆出攤行程。`, 400);
      if (previous) Object.assign(previous, stall); else state.stalls.push(stall);
      state.stalls.sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)); result.stall = stall;
      activity(state, `已儲存出攤行程：${stall.title}`, "stall", now); break;
    }
    case "stall.delete": {
      const stall = find(state.stalls, payload.id, "出攤行程");
      state.stalls = state.stalls.filter(row => row.id !== stall.id); result.id = stall.id;
      activity(state, `已刪除出攤行程：${stall.title}`, "stall", now); break;
    }
    case "member.save":
    case "member.join": {
      const name = text(payload.name, "取餐稱呼", L.customerName);
      const number = phone(payload.phone, true);
      let member = state.members.find(row => row.phone === number);
      // From the customer page, an existing phone only signs in on the device that already holds this membership
      // or with the one-time code the truck hands over in person; otherwise anyone could read and use the member's offers.
      if (member && type === "member.join" && payload.memberId !== member.id) {
        const entered = typeof payload.loginCode === "string" ? payload.loginCode.replace(/\s/g, "") : "";
        const issued = member.loginCode;
        if (!entered) throw new HttpError("這支手機已經是會員。為了保護會員資料，請向餐車人員索取 6 位數登入碼；也可以先用訪客身分點餐，訂單一樣會累積到會員紀錄。", 409);
        if (!issued || issued.expiresAt < now || issued.attempts >= LOGIN_CODE_ATTEMPTS) throw new HttpError("登入碼已失效，請向餐車人員重新索取。", 409);
        if (issued.code !== entered) {
          // The failed attempt is stored (five tries per code), so the reducer reports it instead of throwing.
          issued.attempts += 1;
          result.error = issued.attempts >= LOGIN_CODE_ATTEMPTS ? "登入碼錯誤次數過多，請向餐車人員重新索取。" : "登入碼不正確，請再確認一次。";
          result.loginRequired = true;
          break;
        }
        member.loginCode = null;
      }
      if (member) { member.name = name; member.lineBound = true; }
      else {
        member = { id: uuid("member"), name, phone: number, lineBound: true, createdAt: now, demographics: null, profileAt: null, consentAt: null, optIn: payload.optIn !== false };
        state.members.unshift(member);
      }
      if (payload.optIn !== undefined) member.optIn = payload.optIn === true;
      const reward = payload.demographics ? applyProfile(state, member, payload.demographics, payload.consent === true, now) : null;
      result.member = memberView(state, member); if (reward) result.reward = offerView(reward);
      activity(state, `${member.name} 加入會員${reward ? "並完成會員資料" : ""}`, "member", now); break;
    }
    case "member.profile": {
      const member = find(state.members, payload.memberId, "會員");
      // The member's own profile page sends the whole form, so answers they removed are cleared too.
      if (payload.name !== undefined) member.name = text(payload.name, "取餐稱呼", L.customerName);
      if (payload.optIn !== undefined) member.optIn = payload.optIn === true;
      const reward = applyProfile(state, member, payload.demographics, payload.consent === true, now, true);
      if (!profileComplete(member.demographics)) throw new HttpError("請填寫性別、出生年、居住縣市、職業與月收入，就能領取折扣碼。", 400);
      result.member = memberView(state, member); if (reward) result.reward = offerView(reward);
      activity(state, `${member.name} 更新了會員資料`, "member", now); break;
    }
    case "member.loginCode": {
      const member = find(state.members, payload.id, "會員");
      const digits = crypto.getRandomValues(new Uint32Array(1))[0]! % 1000000;
      member.loginCode = { code: String(digits).padStart(6, "0"), expiresAt: isoOffset(now, LOGIN_CODE_MINUTES / 60), attempts: 0 };
      result.code = member.loginCode.code; result.expiresAt = member.loginCode.expiresAt;
      activity(state, `已產生 ${member.name} 的會員登入碼`, "member", now); break;
    }
    case "member.delete": {
      const member = find(state.members, payload.id, "會員");
      state.members = state.members.filter(row => row.id !== member.id);
      for (const order of state.orders) if (order.memberId === member.id) order.memberId = null;
      result.id = member.id; activity(state, `已刪除會員：${member.name}`, "member", now); break;
    }
    case "order.create": {
      if (state.settings.ordering.paused) throw new HttpError(state.settings.ordering.message || "餐車目前暫停接單，請稍後再點，或直接到餐車現場點餐。", 409);
      const input = record(payload.customer);
      const member = payload.memberId ? find(state.members, payload.memberId, "會員") : null;
      const name = text(input.name, "取餐稱呼", L.customerName);
      const supplied = phone(input.phone, !member);
      if (member && supplied && member.phone !== supplied) throw new HttpError("會員資料與訂購人手機不一致。", 400);
      const items = priceItems(state, payload.items, now, true);
      const linked = member || state.members.find(row => row.phone === supplied) || null;
      const orderPhone = member?.phone || supplied;
      const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
      let discount: OrderDiscount | null = null;
      if (typeof payload.couponCode === "string" && payload.couponCode.trim()) {
        const check = evaluateCoupon(state, payload.couponCode, items, { memberId: linked?.id || null, phone: orderPhone }, now);
        if (!check.ok || !check.couponId) throw new HttpError(check.error || "折扣碼無法使用。", 400);
        const coupon = state.coupons.find(row => row.id === check.couponId)!;
        coupon.uses += 1; coupon.usedBy.push(linked?.id || orderPhone);
        discount = { code: check.code, label: check.label, amount: check.amount, couponId: coupon.id };
      }
      // Next number = highest number already issued today + 1, so trimming old orders can never reuse a number.
      const prefix = `H${taipeiDate(now).replace(/-/g, "").slice(4)}-`;
      const issued = state.orders.filter(row => row.number.startsWith(prefix)).map(row => Number(row.number.slice(prefix.length)) || 0);
      const number = `${prefix}${String(Math.max(0, ...issued) + 1).padStart(3, "0")}`;
      const order: Order = {
        id: uuid("order"), number, customer: { name, phone: orderPhone, lineBound: Boolean(linked) }, items, subtotal, discount, total: subtotal - (discount?.amount || 0),
        status: "new", createdAt: now, updatedAt: now, note: text(payload.note, "訂單備註", L.orderNote, false), memberId: linked?.id || null
      };
      state.orders.unshift(order); result.order = order;
      activity(state, `新訂單 #${number}，NT$${order.total}${discount ? `（折扣碼 ${discount.code}）` : ""}`, "order", now); break;
    }
    case "order.status": {
      const order = find(state.orders, payload.id, "訂單");
      if (order.status === "cancelled") throw new HttpError("這筆訂單已取消，無法再更新狀態。", 409);
      const from = ORDER_STEPS.indexOf(order.status);
      const to = ORDER_STEPS.indexOf(payload.status as OrderStatus);
      // Forward one step (a new order may go straight to 製作中); back to an earlier step to undo a mis-tap
      // (a completed order only back to 可取餐).
      const forward = to === from + 1 || (order.status === "new" && payload.status === "preparing");
      const back = to >= 0 && to < from && (order.status !== "completed" || payload.status === "ready");
      if (!forward && !back) throw new HttpError("請依順序更新訂單：新訂單 → 已接單 → 製作中 → 可取餐 → 已完成。", 409);
      const next = ORDER_STEPS[to]!;
      order.status = next; order.updatedAt = now; result.order = order;
      activity(state, `訂單 #${order.number} ${back ? "已退回" : "已更新"}為${ORDER_STATUS_LABELS[next]}`, "order", now); break;
    }
    case "order.cancel": {
      const order = find(state.orders, payload.id, "訂單");
      if (order.status === "completed" || order.status === "cancelled") throw new HttpError("已完成或已取消的訂單無法取消。", 409);
      order.status = "cancelled"; order.updatedAt = now; order.cancelReason = text(payload.reason, "取消原因", 100, false);
      releaseCoupon(state, order);
      result.order = order;
      activity(state, `訂單 #${order.number} 已取消${order.cancelReason ? `（${order.cancelReason}）` : ""}${order.discount ? `，折扣碼 ${order.discount.code} 已退回` : ""}`, "order", now); break;
    }
    case "order.completeReady": {
      const ready = state.orders.filter(order => order.status === "ready");
      for (const order of ready) { order.status = "completed"; order.updatedAt = now; }
      result.completed = ready.length;
      if (!ready.length) return { state: input, result, noop: true };
      activity(state, `${ready.length} 筆可取餐訂單已全部完成`, "order", now); break;
    }
    case "menu.save": {
      const previous = payload.id ? find(state.menu, payload.id, "餐點") : null;
      const price = payload.price;
      if (typeof price !== "number" || !Number.isInteger(price) || price < 0 || price > L.menuPriceMax) throw new HttpError(`餐點價格須為 0 至 ${L.menuPriceMax} 的整數。`, 400);
      const menu: MenuItem = {
        id: previous?.id || uuid("menu"), name: text(payload.name, "餐點名稱", L.menuName), price, category: text(payload.category || "其他", "餐點分類", L.menuCategory),
        description: text(payload.description, "餐點介紹", L.menuDescription, false), image: imageUrl(payload.image),
        available: payload.available === undefined ? previous?.available ?? true : payload.available === true,
        soldOutOn: payload.soldOut === undefined ? previous?.soldOutOn ?? null : payload.soldOut === true ? taipeiDate(now) : null,
        nameEn: payload.nameEn === undefined ? previous?.nameEn ?? "" : text(payload.nameEn, "英文名稱", L.menuName, false),
        descriptionEn: payload.descriptionEn === undefined ? previous?.descriptionEn ?? "" : text(payload.descriptionEn, "英文介紹", L.menuDescription, false),
        categoryEn: payload.categoryEn === undefined ? previous?.categoryEn ?? "" : text(payload.categoryEn, "英文分類", L.menuCategory, false)
      };
      if (!previous && state.menu.length >= TRUCK_LIMITS.menu) throw new HttpError(`工作台最多可保存 ${TRUCK_LIMITS.menu} 道餐點。`, 400);
      if (previous) Object.assign(previous, menu); else state.menu.push(menu); result.menu = menu;
      activity(state, `已儲存菜單：${menu.name}`, "menu", now); break;
    }
    case "menu.soldout": {
      const item = find(state.menu, payload.id, "餐點");
      item.soldOutOn = payload.soldOut === false ? null : taipeiDate(now);
      result.menu = item; activity(state, `${item.name} ${item.soldOutOn ? "今日售完" : "恢復供應"}`, "menu", now); break;
    }
    case "menu.restock": {
      let count = 0;
      for (const item of state.menu) if (item.soldOutOn) { item.soldOutOn = null; count++; }
      result.restocked = count; activity(state, `${count} 道餐點恢復供應`, "menu", now); break;
    }
    case "menu.listing": {
      const item = find(state.menu, payload.id, "餐點");
      item.available = payload.available === true;
      result.menu = item; activity(state, `${item.name} ${item.available ? "已上架" : "已下架"}`, "menu", now); break;
    }
    case "menu.delete": {
      const item = find(state.menu, payload.id, "餐點");
      state.menu = state.menu.filter(row => row.id !== item.id);
      result.id = item.id; activity(state, `已刪除餐點：${item.name}`, "menu", now); break;
    }
    case "menu.move": {
      const item = find(state.menu, payload.id, "餐點");
      const index = state.menu.indexOf(item);
      const target = index + (payload.direction === "up" ? -1 : 1);
      if (target < 0 || target >= state.menu.length) return { state: input, result: { moved: false }, noop: true };
      state.menu.splice(index, 1); state.menu.splice(target, 0, item);
      result.moved = true; break;
    }
    case "menu.translate": {
      const rows = Array.isArray(record(extras.ai).items) ? record(extras.ai).items as unknown[] : [];
      if (!rows.length) throw new HttpError(extras.aiError || "目前無法自動翻譯，請在餐點中手動填寫英文。", 503);
      let translated = 0;
      for (const raw of rows) {
        const row = record(raw); const item = state.menu.find(entry => entry.id === row.id);
        if (!item) continue;
        const nameEn = clean(row.nameEn, L.menuName);
        if (!nameEn) continue;
        item.nameEn = nameEn; item.descriptionEn = clean(row.descriptionEn, L.menuDescription); item.categoryEn = clean(row.categoryEn, L.menuCategory); translated++;
      }
      const brand = record(record(extras.ai).brand);
      if (clean(brand.nameEn, L.brandName)) { state.brand.nameEn = clean(brand.nameEn, L.brandName); state.brand.descriptionEn = clean(brand.descriptionEn, L.brandDescription); }
      result.translated = translated; activity(state, `已翻譯 ${translated} 道餐點的英文菜單`, "menu", now); break;
    }
    case "coupon.create": {
      const coupon = couponFromOffer(state, payload, { label: clean(payload.label, L.couponLabel) || "", memberIds: null, source: "manual", campaignId: null, now, days: payload.days === undefined ? 30 : integer(payload.days, "有效天數", 0, 365), code: typeof payload.code === "string" && payload.code.trim() ? payload.code : "" });
      if (payload.maxUses !== undefined && payload.maxUses !== "" && payload.maxUses !== null) coupon.maxUses = integer(payload.maxUses, "可使用次數", 1, 100000);
      state.coupons.unshift(coupon); result.coupon = coupon;
      activity(state, `建立折扣碼 ${coupon.code}`, "coupon", now); break;
    }
    case "coupon.toggle": {
      const coupon = find(state.coupons, payload.id, "折扣碼");
      coupon.active = payload.active === true; result.coupon = coupon;
      activity(state, `折扣碼 ${coupon.code} 已${coupon.active ? "啟用" : "停用"}`, "coupon", now); break;
    }
    case "campaign.send": {
      const segment = text(payload.segment, "推播對象", 20);
      const segmentLabel = text(payload.segmentLabel, "推播對象", 20);
      const recipients = [...new Set((Array.isArray(payload.recipients) ? payload.recipients : []).filter((id): id is string => typeof id === "string"))]
        .filter(id => state.members.some(member => member.id === id && member.optIn !== false));
      if (!recipients.length) throw new HttpError("這個分群目前沒有可推播的會員。", 400);
      const kind = payload.kind === "activity" ? "activity" : payload.kind === "profile" ? "profile" : "coupon";
      const title = text(payload.title, "推播標題", L.campaignTitle);
      let message = text(payload.message, "推播內容", L.campaignMessage);
      const id = uuid("campaign");
      let coupon: Coupon | null = null;
      if (kind !== "profile") {
        coupon = couponFromOffer(state, payload.offer, { memberIds: recipients, source: "campaign", campaignId: id, now, days: payload.days === undefined ? 14 : integer(payload.days, "有效天數", 1, 365) });
        state.coupons.unshift(coupon);
        if (!message.includes(coupon.code)) message = `${message}\n折扣碼：${coupon.code}（${coupon.label}）`.slice(0, L.campaignMessage + 60);
      }
      if (state.campaigns.length >= TRUCK_LIMITS.campaigns) state.campaigns = state.campaigns.slice(0, TRUCK_LIMITS.campaigns - 1);
      const campaign: Campaign = { id, segment, segmentLabel, kind, title, message, couponId: coupon?.id ?? null, couponCode: coupon?.code ?? null, recipients, sentAt: now };
      state.campaigns.unshift(campaign); result.campaign = campaign; if (coupon) result.coupon = coupon;
      activity(state, `已推播「${title}」給 ${recipients.length} 位${segmentLabel}`, "campaign", now); break;
    }
    case "brand.update": {
      const brand = state.brand;
      if (payload.name !== undefined) brand.name = text(payload.name, "店名", L.brandName);
      if (payload.shortName !== undefined) brand.shortName = text(payload.shortName, "簡稱", 12);
      if (payload.category !== undefined) brand.category = text(payload.category, "類型", 30, false) || "行動餐車";
      if (payload.description !== undefined) brand.description = text(payload.description, "品牌介紹", L.brandDescription, false);
      if (payload.tagline !== undefined) brand.tagline = text(payload.tagline, "標語", 40, false);
      if (payload.location !== undefined) brand.location = text(payload.location, "主要地區", 60, false);
      if (payload.nameEn !== undefined) brand.nameEn = text(payload.nameEn, "英文店名", L.brandName, false);
      if (payload.descriptionEn !== undefined) brand.descriptionEn = text(payload.descriptionEn, "英文介紹", L.brandDescription, false);
      if (payload.coverImage !== undefined) brand.coverImage = imageUrl(payload.coverImage);
      if (payload.instagram !== undefined) brand.instagram = text(payload.instagram, "Instagram 網址", 300, false);
      if (payload.website !== undefined) brand.website = text(payload.website, "官網網址", 300, false);
      result.brand = brand; activity(state, "已更新品牌資料", "settings", now); break;
    }
    case "settings.update": {
      if (payload.profileReward !== undefined) state.settings.profileReward = integer(payload.profileReward, "會員資料完成禮金額", 0, 1000);
      const rfm = record(payload.rfm);
      if (rfm.loyalOrders !== undefined) state.settings.rfm.loyalOrders = integer(rfm.loyalOrders, "常來客消費次數", 2, 50);
      if (rfm.activeDays !== undefined) state.settings.rfm.activeDays = integer(rfm.activeDays, "活躍天數", 7, 180);
      if (rfm.churnDays !== undefined) state.settings.rfm.churnDays = integer(rfm.churnDays, "流失天數", 14, 365);
      if (rfm.bigOrder !== undefined) state.settings.rfm.bigOrder = integer(rfm.bigOrder, "大筆消費門檻", 1, 100000);
      if (state.settings.rfm.churnDays <= state.settings.rfm.activeDays) throw new HttpError("流失天數必須大於活躍天數。", 400);
      const ordering = record(payload.ordering);
      const orderingChanged = ordering.paused !== undefined || ordering.message !== undefined;
      if (ordering.paused !== undefined) state.settings.ordering.paused = ordering.paused === true;
      if (ordering.message !== undefined) state.settings.ordering.message = text(ordering.message, "暫停接單說明", 80, false);
      result.settings = state.settings;
      activity(state, orderingChanged && Object.keys(payload).length === 1 ? (state.settings.ordering.paused ? "已暫停線上接單" : "已恢復線上接單") : "已更新會員設定", "settings", now); break;
    }
    case "analytics.feedback": {
      // One feedback source per kind: later feedback replaces the earlier summary instead of piling up copies.
      const save = (source: TruckSource): TruckSource => {
        const previous = state.sources.find(row => row.type === "performance" && row.title === source.title && (row.mode === "meta") === (source.mode === "meta"));
        if (!previous && state.sources.length >= TRUCK_LIMITS.sources) throw new HttpError("工作台的品牌來源已達儲存上限。", 409);
        const saved = previous ? { ...previous, content: source.content, status: "ready" as const, updatedAt: now } : source;
        state.sources = [saved, ...state.sources.filter(row => row.id !== saved.id)];
        return saved;
      };
      if (payload.mode === "meta") {
        const posts = state.posts.filter(post => post.mode === "meta" && post.meta?.remoteId && post.metrics?.fetchedAt
          && [post.metrics.reach, post.metrics.likes, post.metrics.comments, post.metrics.saves, post.metrics.views, post.metrics.shares].some(value => value != null));
        if (!posts.length) throw new HttpError("請先同步有可用指標的 Meta 貼文成效。", 409);
        const dates = posts.map(post => post.publishedAt || post.createdAt).sort();
        const snapshots = posts.map(post => post.metrics!.fetchedAt!).sort();
        const content = [
          "Meta 實際貼文成效，樣本 " + posts.length + " 則。",
          "貼文發佈期間 " + dates[0] + " 至 " + dates.at(-1) + "。指標為各篇累計。",
          "讀取期間 " + snapshots[0] + " 至 " + snapshots.at(-1) + "。空值表示未取得或不適用。",
          ...posts.map(post => post.platform + " " + post.meta!.accountId + " 貼文 " + post.meta!.remoteId
            + "｜觸及 " + (post.metrics!.reach ?? "—") + "｜讚 " + (post.metrics!.likes ?? "—")
            + "｜留言 " + (post.metrics!.comments ?? "—") + "｜收藏 " + (post.metrics!.saves ?? "—")
            + "｜瀏覽 " + (post.metrics!.views ?? "—") + "｜分享 " + (post.metrics!.shares ?? "—")),
        ].join("\n");
        const source = save({ id: uuid("source"), title: "Meta 貼文成效回饋", type: "performance", content, status: "ready", createdAt: now, mode: "meta" });
        state.diagnosis.feedbackAt = now; result.source = source;
        activity(state, "已把 Meta 貼文成效加入品牌資料", "analytics", now); break;
      }
      const posts = state.posts.filter(post => post.mode !== "meta" && post.status === "published" && post.metrics);
      if (!posts.length) throw new HttpError("請先為已發布的貼文填寫成效，再回饋到資料中心。", 400);
      const totals = posts.reduce((acc, post) => ({ reach: acc.reach + (post.metrics?.reach || 0), likes: acc.likes + (post.metrics?.likes || 0), clicks: acc.clicks + (post.metrics?.clicks || 0) }), { reach: 0, likes: 0, clicks: 0 });
      const best = [...posts].sort((a, b) => Number(b.metrics?.likes || 0) - Number(a.metrics?.likes || 0))[0]!;
      const source = save({ id: uuid("source"), title: "貼文成效回饋", type: "performance", content: `已發布 ${posts.length} 則貼文，累計觸及 ${totals.reach}、按讚 ${totals.likes}、點擊 ${totals.clicks}。按讚最多的是「${best.title}」。下一篇可以試著把出車時間和預訂連結放在前兩行，看點擊會不會變多。`, status: "ready", createdAt: now });
      state.diagnosis.feedbackAt = now; result.source = source;
      activity(state, "已把貼文成效加入資料中心", "analytics", now); break;
    }
    case "workspace.reset":
    case "demo.reset": {
      const reset = extras.prepared === "blank" ? blankTruckState(input.brand.name, now) : seedTruckState(now);
      reset.revision = input.revision + 1;
      reset.posts.unshift(...input.posts.filter(post => post.mode === "meta"));
      reset.sources.unshift(...input.sources.filter(source => source.mode === "meta"));
      trimCollections(reset);
      return { state: reset, result: { reset: true } };
    }
    default: throw new HttpError("不支援的工作台操作。", 400);
  }
  trimCollections(state);
  state.revision = input.revision + 1;
  return { state, result };
}

/** Newest-first collections drop their oldest rows once they exceed the limits. */
export function trimCollections(state: TruckState): void {
  if (state.orders.length > TRUCK_LIMITS.orders) state.orders = state.orders.slice(0, TRUCK_LIMITS.orders);
  if (state.members.length > TRUCK_LIMITS.members) state.members = state.members.slice(0, TRUCK_LIMITS.members);
  if (state.coupons.length > TRUCK_LIMITS.coupons) state.coupons = state.coupons.slice(0, TRUCK_LIMITS.coupons);
  if (state.campaigns.length > TRUCK_LIMITS.campaigns) state.campaigns = state.campaigns.slice(0, TRUCK_LIMITS.campaigns);
  trimTruckPosts(state);
  if (state.sources.length > TRUCK_LIMITS.sources) state.sources = state.sources.slice(0, TRUCK_LIMITS.sources);
  if (state.activity.length > TRUCK_LIMITS.activity) state.activity = state.activity.slice(0, TRUCK_LIMITS.activity);
}

export function trimTruckPosts(state: TruckState): void {
  const liveCount = state.posts.filter(post => post.mode === "meta").length;
  let demoSlots = TRUCK_LIMITS.posts - liveCount;
  if (state.posts.length > TRUCK_LIMITS.posts) state.posts = state.posts.filter(post => post.mode === "meta" || demoSlots-- > 0);
}

export const LEGACY_MARKERS = /\n*〔[^〕]*(?:示範|模擬|課程)[^〕]*〕/g;
/** Fills fields added after a workspace was stored and upgrades version-1 workspaces in place. Idempotent. */
export function normalizeTruckState(state: TruckState, now = new Date().toISOString()): TruckState {
  const raw = state as Partial<TruckState> & Record<string, unknown>;
  const version = Number(record(raw.workspace).version) || 1;
  const blankBrand = blankTruckState(String(record(raw.brand).name || "我的餐車"), now).brand;
  state.brand = { ...blankBrand, ...record(raw.brand) } as TruckBrand;
  for (const key of ["sources", "posts", "stalls", "menu", "orders", "members", "coupons", "campaigns", "activity"] as const) {
    if (!Array.isArray(raw[key])) (state as unknown as Record<string, unknown>)[key] = [];
  }
  if (!Array.isArray(raw.archetypes) || !raw.archetypes.length) state.archetypes = ARCHETYPES.map(([id, label, score, description]) => ({ id, label, score, description }));
  const diagnosis = record(raw.diagnosis);
  const audienceLines = cleanList(diagnosis.audience, 5, 120);
  // Diagnoses made before the libraries keep their free-text audience lines (shown without library help) until rebuilt.
  const audiences: AudienceEntry[] = Array.isArray(diagnosis.audiences)
    ? diagnosis.audiences.map(raw => ({ label: clean(record(raw).label, 30), situation: clean(record(raw).situation, 120) })).filter(row => row.label)
    : audienceLines.map(line => ({ label: line, situation: "" }));
  const verdicts: Verdict[] = ["advantage", "similar", "weaker", "unknown"];
  state.diagnosis = {
    status: diagnosis.status === "empty" ? "empty" : "ready", generatedAt: String(diagnosis.generatedAt || now), positioning: String(diagnosis.positioning || ""),
    tone: cleanList(diagnosis.tone, 5, 20), toneNote: String(diagnosis.toneNote || "用平常講話的口氣，多寫餐點和現場的實際狀況，少喊口號。"),
    audience: audienceLines.length ? audienceLines : audienceText(audiences), audiences, differentiation: cleanList(diagnosis.differentiation, 10, 160),
    comparison: Array.isArray(diagnosis.comparison) ? diagnosis.comparison.map(raw => {
      const row = record(raw);
      return { id: clean(row.id, 40), label: clean(row.label, 30), typical: clean(row.typical, 160), store: clean(row.store, 160), verdict: verdicts.includes(row.verdict as Verdict) ? row.verdict as Verdict : "unknown", basis: row.basis === "data" || row.basis === "ai" ? row.basis : "rules" } as ComparisonRow;
    }).filter(row => row.id && row.label) : [],
    pillars: (Array.isArray(diagnosis.pillars) ? diagnosis.pillars : []).map(raw => {
      const row = record(raw); const title = clean(row.title, 30); const detail = clean(row.detail, 160); const topics = cleanList(row.topics, 3, 60);
      return { title, detail, topics: topics.length ? topics : pillarTopics(title, detail) };
    }).filter(row => row.title),
    summary: String(diagnosis.summary || ""),
    feedbackAt: typeof diagnosis.feedbackAt === "string" ? diagnosis.feedbackAt : null, engine: diagnosis.engine === "ai" ? "ai" : "rules"
  };
  for (const post of state.posts) {
    if (typeof post.cardTitle !== "string") post.cardTitle = "";
    post.caption = String(post.caption || "").replace(LEGACY_MARKERS, "").trimEnd();
  }
  for (const item of state.menu) {
    const row = item as Partial<MenuItem> & MenuItem;
    const seeded = FLAGSHIP_MENU.find(entry => entry.id === row.id);
    if (seeded && /示範|測試|課程/.test(`${row.description} ${row.category}`)) { row.description = seeded.description; row.category = seeded.category; }
    if (row.soldOutOn === undefined) row.soldOutOn = null;
    if (typeof row.nameEn !== "string") row.nameEn = "";
    if (typeof row.descriptionEn !== "string") row.descriptionEn = "";
    if (typeof row.categoryEn !== "string") row.categoryEn = "";
    if (typeof row.available !== "boolean") row.available = true;
  }
  for (const member of state.members) {
    const row = member as Partial<Member> & Member;
    if (row.demographics === undefined) row.demographics = null;
    if (row.profileAt === undefined) row.profileAt = null;
    if (row.consentAt === undefined) row.consentAt = null;
    if (typeof row.optIn !== "boolean") row.optIn = true;
  }
  for (const order of state.orders) {
    const row = order as Partial<Order> & Order;
    if (typeof row.subtotal !== "number") row.subtotal = Number(row.total || 0);
    if (row.discount === undefined) row.discount = null;
  }
  // Activity written by the first version described sample data; the product never writes these words.
  state.activity = state.activity.filter(row => !/示範|模擬|課程/.test(String(row.text || "")));
  // System-written labels of the first version.
  for (const source of state.sources) {
    if (source.title === "社群模擬成效回饋") source.title = "貼文成效回饋";
    source.content = source.content.replace(/（模擬數據）/g, "");
  }
  for (const stall of state.stalls) if (stall.notes === "示範場次，非實際出車公告") stall.notes = "";
  if (!raw.assistant) state.assistant = defaultAssistant();
  // Trends saved before the daily hot topics (no date / seasonal list) are refreshed on the next visit.
  const trends = record(raw.trends);
  if (raw.trends === undefined || (raw.trends && (typeof trends.date !== "string" || !Array.isArray(trends.seasonal) || !Array.isArray(trends.avoid)))) state.trends = null;
  const settings = record(raw.settings);
  const calendarLabels = (Array.isArray(settings.calendarLabels) ? settings.calendarLabels : []).map(record)
    .map(label => ({ id: clean(label.id, 100), name: clean(label.name, 8), color: LABEL_COLORS.includes(String(label.color)) ? String(label.color) : "blue" }))
    .filter(label => label.id && label.name).slice(0, MAX_CUSTOM_LABELS);
  const labelRules = Object.fromEntries(Object.entries(record(settings.labelRules)).filter(([, value]) => typeof value === "string" && calendarLabels.some(label => label.id === value))) as Record<string, string>;
  state.settings = { ...structuredClone(DEFAULT_SETTINGS), ...settings, rfm: { ...DEFAULT_SETTINGS.rfm, ...record(settings.rfm) }, ordering: { ...DEFAULT_SETTINGS.ordering, ...record(settings.ordering) }, calendarLabels, labelRules } as TruckSettings;
  if (version < 2) {
    const seed = seedTruckState(now);
    const isFlagship = state.sources.some(source => source.id.startsWith("demo-source")) || state.menu.some(item => item.id.startsWith("demo-menu"));
    if (isFlagship) {
      // Version 1 shipped labelled sample records; replace them with the product seed and keep everything the team created.
      const merge = <T extends { id: string }>(current: T[], seeded: T[]): T[] => {
        const seededIds = new Set(seeded.map(row => row.id));
        return [...seeded, ...current.filter(row => !seededIds.has(row.id))];
      };
      state.brand = { ...seed.brand, name: state.brand.name || seed.brand.name, shortName: state.brand.shortName || seed.brand.shortName };
      state.sources = merge(state.sources, seed.sources);
      state.posts = merge(state.posts, seed.posts);
      state.stalls = merge(state.stalls, seed.stalls);
      state.menu = state.menu.map(item => {
        const seeded = seed.menu.find(row => row.id === item.id);
        return seeded ? { ...item, nameEn: item.nameEn || seeded.nameEn, descriptionEn: item.descriptionEn || seeded.descriptionEn, categoryEn: item.categoryEn || seeded.categoryEn, soldOutOn: item.available === false ? taipeiDate(now) : item.soldOutOn, available: true } : item;
      });
      state.members = merge(state.members, seed.members);
      state.orders = merge(state.orders, seed.orders).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      state.coupons = merge(state.coupons, seed.coupons);
      state.campaigns = merge(state.campaigns, seed.campaigns);
      state.diagnosis = { ...seed.diagnosis, generatedAt: state.diagnosis.generatedAt, feedbackAt: state.diagnosis.feedbackAt };
      state.activity = state.activity.filter(row => row.id !== "demo-activity-start");
      state.workspace = { version: STATE_VERSION, createdAt: seed.workspace.createdAt };
    } else {
      state.workspace = { version: STATE_VERSION, createdAt: String(record(raw.workspace).createdAt || now) };
    }
  }
  if (!state.workspace || typeof state.workspace.createdAt !== "string") state.workspace = { version: STATE_VERSION, createdAt: now };
  // The flagship's sample diagnosis from before the libraries: show library tones and the 一般餐車 comparison without a rebuild.
  if (!state.diagnosis.comparison.length && state.diagnosis.status === "ready" && state.diagnosis.tone.join("|") === "親切|尊重夥伴|資訊清楚") {
    const seed = seedTruckState(now).diagnosis;
    const comparison = buildComparison(state, now, new Map(Object.entries(SEED_JUDGEMENTS)), "rules");
    state.diagnosis = { ...seed, comparison, differentiation: advantages(comparison), generatedAt: state.diagnosis.generatedAt, feedbackAt: state.diagnosis.feedbackAt };
  }
  trimCollections(state);
  return state;
}
