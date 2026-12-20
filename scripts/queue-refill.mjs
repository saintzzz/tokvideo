#!/usr/bin/env node
// Queue refill: keeps the unpublished long-form backlog above MIN_QUEUE
// episodes by writing a brand-new 5-episode folk-horror arc when the
// queue runs low. Owner directive 2026-11-06: "hàng đợi còn dưới 5 video
// thì tự viết kịch bản, đừng để tao phải đụng tay".
//
// Writer backends, tried in order:
//   --agent gemini-web|freehand|claude|codex
//                          local subscription/browser writer (best quality; used by the
//                          mac crontab so new arcs get committed audio
//                          generated locally)
//   GEMINI_API_KEY         Gemini generateContent
//   OPENAI_API_KEY         OpenAI chat completions
//   ANTHROPIC_API_KEY      Anthropic messages
//   (none)                 text.pollinations.ai anonymous - free,
//                          works from GitHub Actions with no secret
//
// After writing the arc it registers the slugs in
// src/suckhoe/long-form/index.ts and runs validate-episodes.mjs.
// Committing is left to the caller (CI job step or local wrapper).
//
// Usage:
//   node scripts/queue-refill.mjs              # check-only report
//   node scripts/queue-refill.mjs --write      # write an arc if queue<5
//   node scripts/queue-refill.mjs --write --agent claude
//   MIN_QUEUE=5 ARC_SIZE=5 node scripts/queue-refill.mjs --write

import { execFileSync, execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isTeaserKey } from "./lib/teaser-keys.mjs";
import { loadQuarantine, isBlocked } from "./lib/quarantine.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const LONG_DIR = path.join(ROOT, "src/suckhoe/long-form");
const INDEX_TS = path.join(LONG_DIR, "index.ts");
const LEDGER = path.join(ROOT, "src/suckhoe/published-long.json");
const MIN_QUEUE = Number(process.env.MIN_QUEUE || 10);
const ARC_SIZE = Number(process.env.ARC_SIZE || 5);
// Cap per invocation so a single chain run can't burn an hour of agent
// sessions; the monitor refires until pending >= MIN_QUEUE anyway.
const MAX_ARCS_PER_RUN = Number(process.env.MAX_ARCS_PER_RUN || 2);
const WRITE = process.argv.includes("--write");
const agentIdx = process.argv.indexOf("--agent");
const AGENT = agentIdx > -1 ? process.argv[agentIdx + 1] : process.env.LOCAL_AGENT || "";
const AI_MODEL = process.env.AI_MODEL || "";
let pollinationsNextAt = 0;

// ---------------------------------------------------------------- pool ---
// Rotating Vietnamese folk-horror settings. The picker prefers a motif
// that does not yet exist as an arc; order reflects what has performed
// (enclosed cursed places/objects, water + night travel).
const MOTIF_POOL = [
  { arc: "ngo-mo-co", title: "NGÔI MỘ CỔ", hook: "ngôi mộ cổ không bia giữa nghĩa địa bỏ hoang, đêm rằm có người ngồi trên nấm mộ" },
  { arc: "chuong-chua", title: "CHUÔNG CHÙA ĐÊM", hook: "tiếng chuông chùa đổi tự vang lúc nửa đêm dù chùa đã bỏ hoang mấy chục năm" },
  { arc: "ghe-mua-lu", title: "GHE MÙA LŨ", hook: "chiếc ghe chở đò khuya mùa nước lũ, khách lên ghe rồi không bao giờ xuống bến" },
  { arc: "ong-tho-duc", title: "ÔNG THỢ ĐÚC", hook: "ông thợ đúc đồng nhận đúc tượng thần cho miếu, đêm hoàn thiện tượng tự quay đầu" },
  { arc: "buc-vai-do", title: "BỨC VẢI ĐỎ", hook: "bức vải đỏ quấn quanh cây gạo đầu làng, ai gỡ xuống là gặp chuyện" },
  { arc: "can-nha-rong", title: "CĂN NHÀ RỖNG", hook: "căn nhà bỏ trống giữa làng, đêm nào cũng có tiếng quét nhà nhưng vào thì không có ai" },
  { arc: "dan-oc-den", title: "ĐÀN ỐC ĐEN", hook: "bầy ốc đen kéo về đồng sau trận mưa lạ, bà con bảo là đoàn quân đi mượn đường" },
  { arc: "hom-go-so", title: "HÒM GỖ SỒI", hook: "chiếc hòm gỗ sồi trôi về bãi sông, mở ra thấy đầy tóc người bện thành bím" },
  { arc: "xac-song", title: "XÁC SÔNG", hook: "xác chết trôi về bãi sông, đêm tới nhà nạn nhân nghe tiếng gõ cửa ướt sũng" },
  { arc: "tieng-khan-phat", title: "TIẾNG KHẤN PHẬT", hook: "tiếng khấn Phật vọng ra từ căn nhà đã niêm phong mười năm" },
  { arc: "dam-cuoi-do", title: "ĐÁM CƯỚI ĐỎ", hook: "đám cưới rước dâu ban đêm trên đường làng, khách mời toàn mặt trắng bệch" },
  { arc: "ao-sen", title: "AO SEN", hook: "ao sen sát mộ phần, đêm hè đom đóm bay thành vòng trên mặt nước đứng" },
  { arc: "ben-do-cu", title: "BẾN ĐÒ CŨ", hook: "bến đò cũ bỏ trống ba năm, đêm mưa vẫn có tiếng mái chèo khua nước" },
  { arc: "cai-guong-tho", title: "CÁI GƯƠNG THỜ", hook: "cái gương thờ trên ban ông bà, đêm nào cũng phản chiếu người lạ đứng sau lưng" },
  { arc: "thap-tram-nam", title: "THẠP TRĂM NĂM", hook: "thạp cổ trăm năm giữa đồng, khai quật tìm vàng chỉ thấy tóc rối quấn quanh xương" },
  { arc: "khuc-song-trang", title: "KHÚC SÔNG TRẮNG", hook: "khúc sông cát trắng nổi cồn, ban đêm có tiếng chèo ghe mà không thấy ghe" },
  { arc: "ong-dat-cop", title: "ÔNG ĐẤT CỌP", hook: "tượng ông đất cọp trước cổng nhà quan, đêm nửa đầu tượng tự quay vào trong sân" },
  { arc: "ban-tay-in", title: "BÀN TAY IN", hook: "bàn tay in trên tường nhà mới xây, trát lại xong sáng nào cũng thêm một cái" },
  { arc: "xom-bo-hoang", title: "XÓM BỎ HOANG", hook: "xóm ven rừng bỏ hoang sau dịch tả năm xưa, đám cưới đi ngang phải thắp hương xin lối" },
  { arc: "cai-chu-sau", title: "CÁI CHÙ SÂU", hook: "cái chù sâu bàn cổ trong tủ phòng thờ, ai chạm vào tối đó liệt nửa người" },
  { arc: "den-long-do", title: "ĐÈN LỒNG ĐỎ", hook: "đèn lồng đỏ treo đầu hẻm mỗi đêm rằm, nhà treo lên thì đứa nhỏ ngủ không tỉnh" },
  { arc: "cai-ao-mo-co", title: "CÁI AO MỘ CÔ", hook: "cái ao cạnh mộ cô hồn, rằm tháng bảy mặt nước dâng đen ngòm" },
  { arc: "ngoi-am-tren-nui", title: "NGÔI AM TRÊN NÚI", hook: "ngôi am trên núi khóa cửa cả chục năm, đêm mưa đèn sáng lên có tiếng tụng kinh" },
  { arc: "chiec-phao-ngo", title: "CHIẾC PHÁO NGÕ", hook: "chiếc pháo ngõ cổ trong rương gỗ mẹ để lại, đêm trước giỗ có tiếng kéo khóa" },
  { arc: "con-duong-co-ho", title: "CON ĐƯỜNG CỎ HỒ", hook: "con đường đất qua bãi cát ven sông, đi đêm phải đếm đủ mười hai cột mốc" },
  { arc: "giuong-go-cu", title: "GIƯỜNG GỖ CŨ", hook: "chiếc giường gỗ lim cũ đem từ nhà bác về, đêm nào cũng có vết nước loang ở đầu giường" },
  { arc: "doi-giay-cu", title: "ĐÔI GIÀY CŨ", hook: "đôi giày vải cũ xếp ngay ngắn trước cửa phòng trọ, chủ trọ bảo đừng động vào" },
  { arc: "nha-nan-tren-nui", title: "NHÀ NÀN TRÊN NÚI", hook: "nhà nàn thợ rừng bỏ lại sau mùa khai thác, đêm có khói bếp mà không ai" },
  { arc: "con-suoi-lat", title: "CON SUỐI LẶT", hook: "con suối lặt sau chùa, người ta bảo đứng bên suối lúc hoàng hôn sẽ thấy mặt mình già đi" },
  { arc: "cai-gio-trau", title: "CÁI GIỎ TRẦU", hook: "cái giỏ trầu cau để trên bàn thờ gia tiên, trầu tươi đêm nào cũng khô héo" },
  { arc: "bui-chuoi-thieu", title: "BỤI CHUỐI THIÊU", hook: "bụi chuối thiêu đốt từ đợt dọn đất, tàn cháy đêm vẫn đỏ lòm mấy chục năm" },
  { arc: "co-gai-ban-bun", title: "CÔ GÁI BÁN BÚN", hook: "cô gái bán bún đậu đầu chợ sớm, khách mua về mở túi ra toàn sâu bọ" },
  { arc: "can-phong-cuoi", title: "CĂN PHÒNG CUỐI", hook: "căn phòng cuối dãy trọ luôn đóng cửa, ban đêm bóng đèn tự sáng tự tắt" },
  { arc: "buc-hoa-dia-nguc", title: "BỨC HỌA ĐỊA NGỤC", hook: "bức họa địa ngục treo trong chánh điện chùa cổ, đêm nào mắt quỷ trong tranh cũng đổi hướng" },
  { arc: "lang-hoa-trang", title: "LÀNG HOA TRẮNG", hook: "vườn hoa trắng nở cả làng đúng đêm rằm, hoa hái về cắm bên giường thì đứa nhỏ mê sảng" },
  { arc: "nguoi-ban-ve-so", title: "NGƯỜI BÁN VÉ SỐ", hook: "người bán vé số quen mặt qua xóm mỗi chiều, hóa ra mất từ đợt lũ năm trước" },
  { arc: "ong-gia-om-goi", title: "ÔNG GIÀ ÔM GỐI", hook: "ông già ôm gối ngủ ngoài hiên mấy đêm liền, sáng dậy mới biết gối vắt đầy tóc" },
];

function loadJson(p) { return JSON.parse(readFileSync(p, "utf8")); }

function unpublishedSlugs() {
  const ledger = existsSync(LEDGER) ? loadJson(LEDGER) : {};
  const published = new Set(Object.keys(ledger));
  const quarantine = loadQuarantine();
  const src = readFileSync(INDEX_TS, "utf8");
  const slugs = [...src.matchAll(/from "\.\/([a-z0-9-]+)\.json"/g)].map(m => m[1]);
  return slugs.filter(s => {
    if (published.has(s) || isTeaserKey(s)) return false;
    // Quarantined episodes are not inventory either (black-gated like
    // quan-tai-troi-tap-03 — counting them inflates pending and delays
    // the refill the same way the dead stubs did).
    const fp = path.join(LONG_DIR, `${s}.json`);
    if (isBlocked(quarantine, s, fp)) return false;
    // Unpickable episodes are not inventory (same gates as
    // next-long-form-slug.mjs): legacy dialogue format and dead stubs
    // without scenePrompts/sceneImages. ba-ngay-truoc-dam-cuoi +
    // 3-days-before-the-wedding inflated the count to 7 for two weeks
    // and suppressed the refill while the real queue was empty.
    try {
      const ep = loadJson(path.join(LONG_DIR, `${s}.json`));
      if (!ep.beats?.every((b) => b.speaker === "narrator")) return false;
      return !!(ep.scenePrompts || ep.sceneImages);
    } catch { return false; }
  });
}

function existingArcs() {
  const arcs = new Set();
  for (const f of readdirSync(LONG_DIR)) {
    const m = f.match(/^([a-z0-9-]+)-tap-\d+\.json$/);
    if (m) arcs.add(m[1]);
  }
  return arcs;
}

// Weekly review (scripts/channel-review-weekly.mjs) writes
// strategy-directives.json ranking which story territory actually gets
// views - steer the pick toward related motifs and away from dead ones.
function loadDirectives() {
  const p = path.join(ROOT, "src", "suckhoe", "strategy-directives.json");
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; }
}

function pickMotif() {
  const used = existingArcs();
  const dirs = loadDirectives();
  const avoid = new Set(dirs?.avoidMotifs ?? []);
  const fresh = MOTIF_POOL.filter(m => !used.has(m.arc) && !avoid.has(m.arc));
  if (fresh.length) return fresh[0];
  const unused = MOTIF_POOL.find(m => !used.has(m.arc));
  if (unused) return unused;
  // 2026-12-02: the old fallback returned a random USED motif and the
  // writer then overwrite an existing <arc>-tap-0N.json in place — new
  // beats on an old slug desyncs every committed asset. Fail loudly.
  throw new Error(
    `motif pool exhausted (${MOTIF_POOL.length} motifs all used) — add new motifs to MOTIF_POOL`,
  );
}

// ------------------------------------------------------------- prompt ---
const SCHEMA_NOTE = `Mỗi episode là 1 file JSON object với đúng các field sau (KHÔNG thêm field khác):
{
  "id": "<slug>", "arc": "<arc>", "arcTitle": "<ARC TITLE>", "episode": <1-5>,
  "slug": "<slug>",
  "title": "<hook thuần của tập, KHÔNG kèm tên arc hay 'Tập N' - VD 'Đôi Guốc Của Người Mất Tích - Chuông Tự Ngân Giữa Đêm'>",
  "thumbTitle": "<2-5 từ in trên thumbnail, cực ngắn, gây ám ảnh - VD 'QUAN TÀI ĐỨNG DẬY'>",
  "description": "<2-3 câu tóm tắt + #truyenma #kechuyen #truyendangian>",
  "tags": ["truyện ma", "truyện ma dân gian", "kể chuyện", "<arc>"],
  "narrator": "vi-VN-NamMinhNeural",
  "arcThumbAnchor": "<mô tả tiếng Anh hình tượng ma quái rùng mình xuyên suốt arc - giống nhau ở cả 5 tập>",
  "thumbnailSubjects": ["<2-3 mô tả ngắn tiếng Anh cho ảnh thumbnail>"],
  "scenePrompts": { "<scene-key>": "<english photorealistic cinematic prompt>" },
  "beats": [ { "speaker": "narrator", "scene": "<scene-key>", "caption": "<tối đa 45 ký tự>", "text": "<2-4 câu, 250-500 ký tự>" } ]
}
LUẬT BẮT BUỘC:
- 14-18 beats mỗi tập. Mỗi beat: speaker="narrator" luôn; scene phải là 1 trong các scene-key đã khai báo trong scenePrompts; caption là bản rút gọn <45 ký tự của text.
- 8-12 scene-key khác nhau mỗi tập, tái sử dụng scene giữa các beat.
- Kể ngôi thứ nhất, giọng kể chuyện dân gian Bà Tư: mộc mạc, chậm rãi, có chi tiết quê (tên làng, món ăn, phong tục). Không em-dash.
- Audit 2026-11-06: tập 2-5 KHÔNG được mở bằng recap dài - tối đa 1 beat nhắc lại rồi vào thẳng tình tiết/hình ảnh mạnh nhất của tập mới trong 1-3 beat đầu.
- Retention audit 2026-11-11 (funnel 28 ngày: 5/7 video dưới 15% avg view, khán giả bỏ trong 30s đầu): BEAT 1 của mọi tập PHẢI mở bằng một hình ảnh hoặc sự kiện cụ thể, rùng mình - vật bị cấm, xác chết, tiếng động lạ, hoặc khoảnh khắc lời cấm đang bị phá. CẤM mở bằng: giới thiệu nghề/tên/tuổi người kể, "người ta đồn rằng", tả cảnh làng hay thời tiết chung chung.
- Beat 2 nâng ngay thành một câu hỏi hoặc mối nguy cụ thể chưa có lời giải (ai/cái gì/tại sao). Bối cảnh, lai lịch, tên làng chỉ được ghép vào từ beat 3 trở đi.
- 30 giây đầu (beat 1-3): câu NGẮN dưới 15 từ, nhịp dứt khoáy - mỗi câu là một hình ảnh hoặc một nhát dao vào bí mật, không câu ghép mô tả dài.
- thumbnailSubjects: 2-3 gợi ý ảnh RIÊNG của tập này - PHẢI là đối tượng rùng mình cụ thể trong tập (mặt/vật thể của ma, vật bị cấm, xác, món đồ nhuốm máu), KHÔNG phải phong cảnh chung chung (nhà, sông, cây không ai). Không lặp subject giữa các tập.
- arcThumbAnchor: MỘT hình tượng đáng sợ cụ thể của cả arc (mặt ma, bóng người, xác chết gắn với motif) - KHÔNG phải phong cảnh hay đạo cụ trơ trọi. Cùng một mô tả giữ nguyên ở cả 5 tập; gen-thumb-visuals ghép nó với thumbnailSubjects từng tập.
- Tập nào cũng phải có hook mạnh trong 2 beat đầu, leo thang giữa, kết mở dẫn sang tập sau (trừ tập cuối kết trọn, trả nợ minh oan).
- KHÔNG markdown, KHÔNG giải thích - output chỉ là JSON thuần của 1 episode.`;

function arcPrompt(motif) {
  const dirs = loadDirectives();
  const dirNote = dirs?.notes?.length
    ? `\nData tuần trước (weekly review): ${dirs.notes.join("; ")}. Viết cho hợp motif đang thắng, tránh kiểu đã chết.`
    : "";
  return `Bạn là nhà biên kịch truyện ma dân gian Việt Nam cho kênh "Truyện Ma Dài Kỳ".
Viết outline cho 1 arc 5 tập với motif: ${motif.hook} (arc id "${motif.arc}", tên "${motif.title}").
Output JSON thuần (không markdown): { "arcTitle": "${motif.title}", "arcThumbAnchor": "<english description of the arc's recurring frightening figure>", "premises": ["<tóm tắt 1-2 câu tập 1>", ... 5 phần tử] }
Quy tắc: tập 1 mở thẳng vào khoảnh khắc lời cấm sắp/đang bị phá hoặc hậu quả đầu tiên - bối cảnh làng chỉ ghép dần sau, KHÔNG mở bằng giới thiệu dài dòng; tập 2-4 leo thang + mở bí mật (xác chết, món nợ, kẻ gây nghiệp); tập 5 đối chất + trả nợ + minh oan. Nhân vật quê, tên Việt thật. Không em-dash. arcThumbAnchor là MỘT hình/mặt người ma hay xác chết gắn với motif - KHÔNG phải phong cảnh hay đạo cụ.${dirNote}`;
}

function epPrompt(motif, premises, i) {
  return `Bạn là nhà biên kịch truyện ma dân gian Việt Nam cho kênh "Truyện Ma Dài Kỳ" (Bà Tư kể).
Arc "${motif.title}" (id "${motif.arc}") - motif: ${motif.hook}.
Outline 5 tập: ${premises.map((p, j) => `T${j + 1}: ${p}`).join(" | ")}
Hãy viết TẬP ${i + 1}: ${premises[i]}
Slug tập: "${motif.arc}-tap-0${i + 1}".
${SCHEMA_NOTE}`;
}

// ------------------------------------------------------------ backends ---
function extractJson(text) {
  const s = text.indexOf("{"), e = text.lastIndexOf("}");
  if (s === -1 || e <= s) throw new Error("no JSON object in output");
  return JSON.parse(text.slice(s, e + 1));
}

function callAgent(prompt, agent) {
  if (agent === "gemini-web") {
    return execFileSync(process.execPath, [path.join(ROOT, "scripts/local/gemini-web-writer.mjs")], {
      input: prompt,
      encoding: "utf8",
      maxBuffer: 64 << 20,
      timeout: 450000,
    });
  }
  if (agent === "freehand") {
    return execFileSync("freehand", ["-p", "-"], {
      input: prompt,
      encoding: "utf8",
      maxBuffer: 64 << 20,
      timeout: 600000,
    });
  }
  if (agent === "claude") {
    return execFileSync("claude", ["-p", prompt], { encoding: "utf8", maxBuffer: 64 << 20, timeout: 600000 });
  }
  if (agent === "codex") {
    return execFileSync("codex", ["exec", "--skip-git-repo-check", prompt], {
      encoding: "utf8",
      maxBuffer: 64 << 20,
      timeout: 600000,
      env: { ...process.env, CODEX_INTERNAL_ORIGINATOR_OVERRIDE: "codex_cli_rs" },
    });
  }
  throw new Error(`unknown agent ${agent}`);
}

async function callApi(prompt) {
  const backends = [];
  if (process.env.GEMINI_API_KEY) {
    backends.push(["gemini", async () => {
      const model = AI_MODEL || "gemini-2.0-flash";
      const body = { contents: [{ parts: [{ text: prompt }] }] };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(`gemini ${r.status}`);
      const d = await r.json();
      return d.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "";
    }]);
  }
  if (process.env.OPENAI_API_KEY) {
    backends.push(["openai", async () => {
      const model = AI_MODEL || "gpt-4o-mini";
      const r = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] }),
      });
      if (!r.ok) throw new Error(`openai ${r.status}`);
      return (await r.json()).choices?.[0]?.message?.content || "";
    }]);
  }
  if (process.env.ANTHROPIC_API_KEY) {
    backends.push(["anthropic", async () => {
      const model = AI_MODEL || "claude-haiku-4-5-20251001";
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model, max_tokens: 16000, messages: [{ role: "user", content: prompt }] }),
      });
      if (!r.ok) throw new Error(`anthropic ${r.status}`);
      return (await r.json()).content?.map(c => c.text).join("") || "";
    }]);
  }
  // Pollinations anonymous text endpoint - OpenAI-compatible, no key.
  backends.push(["pollinations", async () => {
    const model = AI_MODEL || "openai-fast";
    let lastErr = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const waitMs = Math.max(0, pollinationsNextAt - Date.now());
      if (waitMs) {
        console.warn(`  pollinations free-tier pacing: waiting ${Math.ceil(waitMs / 1000)}s`);
        await new Promise((r) => setTimeout(r, waitMs));
      }
      pollinationsNextAt = Math.max(pollinationsNextAt, Date.now() + 45_000);
      const r = await fetch("https://text.pollinations.ai/openai", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }] }),
      });
      if (r.status === 402) {
        const text = await r.text();
        const retryAfter = Number(text.match(/Retry after (\d+)/i)?.[1] ?? 45);
        pollinationsNextAt = Date.now() + (retryAfter + 2) * 1000;
        lastErr = new Error(`pollinations-text 402 free-tier pacing`);
        continue;
      }
      if (!r.ok) throw new Error(`pollinations-text ${r.status}`);
      return (await r.json()).choices?.[0]?.message?.content || "";
    }
    throw lastErr ?? new Error("pollinations-text retry exhausted");
  }]);

  let lastErr = null;
  for (const [label, fn] of backends) {
    try { return await fn(); }
    catch (e) {
      lastErr = e;
      console.warn(`  writer backend ${label} failed: ${e.message}`);
    }
  }
  throw lastErr ?? new Error("no writer backend available");
}

const AGENTS = AGENT.split(",").map((a) => a.trim()).filter(Boolean);
const agentFailures = new Map();
async function generate(prompt) {
  let lastErr = null;
  for (const agent of AGENTS) {
    if ((agentFailures.get(agent) || 0) >= 2) continue;
    try { return callAgent(prompt, agent); }
    catch (e) {
      agentFailures.set(agent, (agentFailures.get(agent) || 0) + 1);
      lastErr = e;
      console.warn(`  writer agent ${agent} failed: ${e.message.split("\n")[0].slice(0, 180)}`);
    }
  }
  if (lastErr) console.warn("  falling back to api/pollinations");
  return callApi(prompt);
}

// ------------------------------------------------------------ validate ---
function normalizeEpisode(raw, motif, i, arcThumbAnchor) {
  const slug = `${motif.arc}-tap-0${i + 1}`;
  const ep = {
    id: slug, arc: motif.arc, arcTitle: motif.title.toUpperCase(), episode: i + 1,
    slug,
    title: String(raw.title || `${motif.title} - Tập ${i + 1}`),
    description: String(raw.description || `${motif.title} tập ${i + 1}. #truyenma #kechuyen #truyendangian`),
    tags: Array.isArray(raw.tags) ? raw.tags : ["truyện ma", "truyện ma dân gian", "kể chuyện", motif.arc],
    narrator: "vi-VN-NamMinhNeural",
    locale: "vi", // required by upload-long-teaser (rejects locale!=vi)
    thumbnailSubjects: Array.isArray(raw.thumbnailSubjects) ? raw.thumbnailSubjects : [],
    // Arc-level thumbnail anchor from the outline — gen-thumb-visuals
    // composes it with per-episode thumbnailSubjects. Without it a new
    // arc ships figure-less thumbs at ~0.5-1% CTR (reach audit
    // 2026-12-13: third week the ARC_SUBJECT table lagged the writer).
    arcThumbAnchor: String(arcThumbAnchor || raw.arcThumbAnchor || "").trim() || undefined,
    // thumbTitle drives the big thumbnail text — must read at feed size
    // (shorts-vs-long CTR audit 2026-11-14: long titles wrap to 4 lines
    // and vanish). Writer provides it; fallback = the hook clause after
    // the last ":", capped at ~5 words.
    thumbTitle: (() => {
      const t = String(raw.thumbTitle ?? "").trim();
      if (t && t.length <= 40) return t;
      const clause = (String(raw.title ?? "").split(":").pop() ?? "").trim();
      const words = clause.split(/\s+/).slice(0, 5).join(" ");
      return words || undefined;
    })(),
    scenePrompts: raw.scenePrompts && typeof raw.scenePrompts === "object" ? raw.scenePrompts : {},
    beats: [],
  };
  for (const b of raw.beats || []) {
    ep.beats.push({
      speaker: b.speaker || "narrator",
      scene: String(b.scene || "default"),
      caption: String(b.caption ?? "").slice(0, 80),
      text: String(b.text || b.caption || ""),
    });
  }
  if (ep.beats.length < 10) throw new Error(`only ${ep.beats.length} beats`);
  for (const b of ep.beats) {
    if (!b.text) throw new Error("empty beat text");
    if (!ep.scenePrompts[b.scene]) ep.scenePrompts[b.scene] = `${b.scene}, dark Vietnamese rural night, photorealistic, cinematic`;
  }
  return ep;
}

function register(slugs) {
  let src = readFileSync(INDEX_TS, "utf8");
  const varName = s => s.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase()).replace(/^[0-9]/, d => `n${d}`);
  const importBlock = slugs.map(s => `import ${varName(s)} from "./${s}.json";`).join("\n") + "\n";
  const lastImport = src.lastIndexOf("import ");
  const eol = src.indexOf("\n", lastImport);
  src = src.slice(0, eol + 1) + importBlock + src.slice(eol + 1);
  src = src.replace(/(\n\]\s+as LongFormEpisode\[\];)/, "\n" + slugs.map(s => `  ${varName(s)},`).join("\n") + "$1");
  writeFileSync(INDEX_TS, src);
}

// ---------------------------------------------------------------- main ---
let pending = unpublishedSlugs();
console.log(`queue-refill: ${pending.length} unpublished episodes (min ${MIN_QUEUE})`);
if (pending.length >= MIN_QUEUE) { console.log("queue OK - nothing to do"); process.exit(0); }
if (!WRITE) { console.log("QUEUE LOW - rerun with --write to generate an arc"); process.exit(2); }

const allWritten = [];
let arcsWritten = 0;
// Keep writing until the queue is back above MIN_QUEUE — one arc per
// call left the buffer at ~5 episodes, thin enough that a single bad
// week of asset generation drained it (CR-003).
while (pending.length < MIN_QUEUE && arcsWritten < MAX_ARCS_PER_RUN) {
  const motif = pickMotif();
  console.log(`writing arc "${motif.title}" (${motif.arc}) via ${AGENT || "api/pollinations"}`);

  let outline = null, outlineErr = null;
  for (let attempt = 0; attempt < 3 && !outline; attempt++) {
    try { outline = extractJson(await generate(arcPrompt(motif))); }
    catch (e) { outlineErr = e; console.warn(`  outline attempt ${attempt + 1}: ${e.message}`); }
  }
  if (!outline) throw new Error(`outline failed: ${outlineErr?.message}`);
  const premises = (outline.premises || []).slice(0, ARC_SIZE);
  if (premises.length !== ARC_SIZE) throw new Error(`outline gave ${premises.length} premises`);

  const written = [];
  for (let i = 0; i < ARC_SIZE; i++) {
    let ep = null, lastErr = null;
    for (let attempt = 0; attempt < 3 && !ep; attempt++) {
      try { ep = normalizeEpisode(extractJson(await generate(epPrompt(motif, premises, i))), motif, i, outline.arcThumbAnchor); }
      catch (e) { lastErr = e; console.warn(`  tap-0${i + 1} attempt ${attempt + 1}: ${e.message}`); }
    }
    if (!ep) throw new Error(`tap-0${i + 1} failed: ${lastErr?.message}`);
    const file = path.join(LONG_DIR, `${ep.slug}.json`);
    // Never overwrite an existing episode — a slug collision here means
    // the motif picker regressed, and rewriting beats under committed
    // audio/captions/images corrupts every downstream asset.
    if (existsSync(file)) {
      throw new Error(`refusing to overwrite existing episode file: ${file}`);
    }
    writeFileSync(file, JSON.stringify(ep, null, 2) + "\n");
    written.push(ep.slug);
    console.log(`  wrote ${ep.slug} (${ep.beats.length} beats)`);
  }

  register(written);
  console.log(`registered in index.ts: ${written.join(", ")}`);
  allWritten.push(...written);
  arcsWritten++;
  pending = unpublishedSlugs();
}

if (allWritten.length) {
  execSync("node scripts/validate-episodes.mjs", { cwd: ROOT, stdio: "inherit" });
  console.log(`QUEUE REFILLED: ${allWritten.join(", ")}`);
}
if (pending.length < MIN_QUEUE) {
  console.log(`still short: ${pending.length} < ${MIN_QUEUE} after ${arcsWritten} arc(s) — next chain run continues`);
  process.exit(3);
}
