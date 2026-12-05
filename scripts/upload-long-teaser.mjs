// Uploads a teaser Short (made by make-long-teaser.mjs) to the vi
// channel, pointing back at the full long-form episode — the Shorts
// feed is the discovery funnel while the channel's browse distribution
// recovers. Same auth pattern as upload-youtube-long.mjs.
//
// Usage: node scripts/upload-long-teaser.mjs <slug> [variant=1]
// Variant 2 uploads the mid-episode "climax cut" (make-long-teaser
// variant 2) under the `${slug}-teaser2` ledger key — a second Short
// per episode with a different beat window + title suffix.
// Privacy: YOUTUBE_TEASER_PRIVACY_STATUS, default "public" — the whole
// point of the teaser is reach, and its content is a slice of an
// already-public video.

import { createReadStream, existsSync, readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { google } from "googleapis";
import playlistMap from "../src/suckhoe/playlist-map.json" with { type: "json" };
import { freshLongLedger } from "./lib/fresh-ledger.mjs";
import { arcDisplayName, videoUrl, playlistUrl } from "./lib/long-metadata.mjs";
import { teaserKeyFor } from "./lib/teaser-keys.mjs";

const slug = process.argv[2];
const variant = Math.max(1, Number(process.argv[3] || 1));
if (!slug) {
  console.error("Usage: node scripts/upload-long-teaser.mjs <episode-slug> [variant=1]");
  process.exit(1);
}

const repoRoot = path.join(import.meta.dirname, "..");
const videoPath = path.join(
  repoRoot,
  "out",
  `teaser${variant > 1 ? variant : ""}-${slug}.mp4`,
);
if (!existsSync(videoPath)) {
  console.error(`Missing teaser file: ${videoPath} — run make-long-teaser.mjs first.`);
  process.exit(1);
}

const episode = (
  await import(pathToFileURL(path.join(repoRoot, "src", "suckhoe", "long-form", `${slug}.json`)), {
    with: { type: "json" },
  })
).default;
if (episode.locale !== "vi") {
  console.error(`Teaser uploads target the vi channel only; "${slug}" is locale=${episode.locale}.`);
  process.exit(1);
}

const ledgerPath = path.join(repoRoot, "src", "suckhoe", "published-long.json");
// Fresh ledger from origin/main — stale checkouts under delayed crons
// double-uploaded once already (2026-11-19 incident).
const ledger = freshLongLedger();
const longVideoId = ledger[slug]?.videoId ?? null;

const teaserKey = teaserKeyFor(slug, variant);
if (ledger[teaserKey]?.videoId) {
  console.log(`Teaser already uploaded for ${slug}: ${ledger[teaserKey].videoId}`);
  process.exit(0);
}

const { CLIENT_ID, CLIENT_SECRET, REFRESH_TOKEN } = {
  CLIENT_ID: process.env.YOUTUBE_CLIENT_ID,
  CLIENT_SECRET: process.env.YOUTUBE_CLIENT_SECRET,
  REFRESH_TOKEN: process.env.YOUTUBE_REFRESH_TOKEN,
};
if (!CLIENT_ID || !CLIENT_SECRET || !REFRESH_TOKEN) {
  console.log("Skipping YouTube upload: credentials not set.");
  process.exit(0);
}
const PRIVACY_STATUS = process.env.YOUTUBE_TEASER_PRIVACY_STATUS || "public";

const epNum = slug.match(/-tap-(\d+)$/)?.[1] ?? "";
const arcName = arcDisplayName(episode, slug);
// Audit 2026-11-06 (vidIQ): premise-first titles beat the generic
// "Truyện Ma | Series - Tập X (xem trước)" template - lead with the
// episode's hook, keep series+ep at the tail for recognition.
const premise = (episode.title || `Tập ${parseInt(epNum, 10) || "?"}`)
  .replace(/\s*[-–—]\s*Tập\s*\d+.*$/i, "")
  .replace(/\s*\|.*$/, "")
  .trim();
// Variant suffix stays in the title — dedupe + fix-teaser-titles derive
// the variant back from it, and "(cao trào)" is honest CTR copy anyway.
// CR-004 lever 3 ("standalone" mode): drop the suffix entirely — the
// parenthetical literally labels the Short as a cut-down trailer of
// another video (derivative-content signal + weak click copy). Only
// correct when variants are off: with variant2/3 live the suffix is
// the dedupe key, so the mode auto-reverts if they come back.
const expCfg = JSON.parse(readFileSync(path.join(repoRoot, "experiment-config.json"), "utf8"));
const standalone =
  expCfg.titleMode === "standalone" && expCfg.teaserVariant2 === false;
const variantTag =
  variant === 3 ? "(hồi kết)" : variant === 2 ? "(cao trào)" : "(xem trước)";
const suffix = standalone
  ? " #Shorts"
  : ` | ${arcName} #${parseInt(epNum, 10) || "?"} ${variantTag} #Shorts`;
const title = (premise.length > 100 - suffix.length ? premise.slice(0, 100 - suffix.length).replace(/\s+\S*$/, "") : premise) + suffix;

// Prefer the arc's own playlist ("xem trọn bộ arc này") over the generic
// long-form one — the arc list is what the sync actually maintains now.
let playlistId;
try {
  const arc = slug.replace(/-tap-\d+$/, "");
  const seriesMap = JSON.parse(readFileSync(new URL("../src/suckhoe/series-playlists.json", import.meta.url), "utf8"));
  playlistId = seriesMap[arc]?.playlistId;
} catch {}
playlistId ??= playlistMap.vi?.["long-form"];
const description = [
  longVideoId ? `Nghe trọn tập: ${videoUrl(longVideoId)}` : null,
  playlistId ? `Nghe trọn bộ: ${playlistUrl(playlistId)}` : null,
  "",
  "#Shorts #truyenma #truyenmacothat #nghetruyen",
]
  .filter((l) => l !== null)
  .join("\n");

const oauth2Client = new google.auth.OAuth2(CLIENT_ID, CLIENT_SECRET);
oauth2Client.setCredentials({ refresh_token: REFRESH_TOKEN });
const youtube = google.youtube({ version: "v3", auth: oauth2Client });

// Quota pool 2 fallback for the 1600-unit videos.insert (weekend boost
// 2026-11-14) - same VI channel account, second GCP project.
const quotaErr = (e) => /quotaExceeded|uploadLimitExceeded/i.test(`${e.message} ${JSON.stringify(e.errors || [])}`);
const insertWithFallback = async (params) => {
  try {
    return await youtube.videos.insert(params);
  } catch (e) {
    const { YOUTUBE_CLIENT_ID_2, YOUTUBE_CLIENT_SECRET_2, YOUTUBE_REFRESH_TOKEN_2 } = process.env;
    if (!quotaErr(e) || !YOUTUBE_CLIENT_ID_2 || !YOUTUBE_CLIENT_SECRET_2 || !YOUTUBE_REFRESH_TOKEN_2) throw e;
    console.warn(`Primary quota pool exhausted - retrying teaser insert on pool 2`);
    const o = new google.auth.OAuth2(YOUTUBE_CLIENT_ID_2, YOUTUBE_CLIENT_SECRET_2);
    o.setCredentials({ refresh_token: YOUTUBE_REFRESH_TOKEN_2 });
    return await google.youtube({ version: "v3", auth: o }).videos.insert(params);
  }
};

// Race-safe dedupe (same fix as upload-youtube-long): a second job can
// pass the ledger check before the first commits - adopt the live
// video with this exact title instead of double-uploading.
const markedDescription = `${description}\n\nep:${teaserKey}`;

try {
  const ch = await youtube.channels.list({ part: ["contentDetails"], mine: true });
  const uploadsId = ch.data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (uploadsId) {
    // Full pagination + ep:<key> description marker — see upload-youtube-long.
    const marker = `ep:${teaserKey}`;
    const items = [];
    let pageToken;
    do {
      const page = await youtube.playlistItems.list({
        part: ["snippet"], playlistId: uploadsId, maxResults: 50, pageToken,
      });
      items.push(...(page.data.items || []));
      pageToken = page.data.nextPageToken;
    } while (pageToken);
    // Whole-line match — same substring hazard as the long uploader
    // (ep:<slug> inside ep:<slug>-teaser).
    const dup = items.find(
      (i) =>
        (i.snippet.title || "").normalize("NFC") === title.normalize("NFC") ||
        (i.snippet.description || "").split(/\r?\n/).some((l) => l.trim() === marker)
    );
    if (dup) {
      const vid = dup.snippet.resourceId.videoId;
      console.log(`Teaser title already live (${vid}) - recording into ledger instead of re-uploading.`);
      ledger[teaserKey] = {
        videoId: vid,
        publishedAt: dup.snippet.publishedAt ?? new Date().toISOString(),
        locale: "vi",
      };
      await writeFile(ledgerPath, JSON.stringify(ledger, null, 2) + "\n");
      process.exit(0);
    }
  }
} catch (e) {
  console.warn(`Channel dedupe pre-check failed (${e.message}) - continuing upload`);
}

console.log(`Uploading ${videoPath} as "${title}" (privacyStatus=${PRIVACY_STATUS})`);
const res = await insertWithFallback({
  part: ["snippet", "status"],
  requestBody: {
    snippet: {
      title,
      description: markedDescription,
      tags: ["truyện ma", "truyện ma có thật", "nghe truyện", "shorts"],
      categoryId: "24",
    },
    status: { privacyStatus: PRIVACY_STATUS, selfDeclaredMadeForKids: false },
  },
  media: { body: createReadStream(videoPath) },
});
console.log(`Uploaded: https://youtube.com/watch?v=${res.data.id}`);

ledger[teaserKey] = {
  videoId: res.data.id,
  publishedAt: new Date().toISOString(),
  locale: "vi",
  privacyStatus: PRIVACY_STATUS,
};

// Pinned comment right at upload - the only clickable bridge from the
// Shorts feed to the full episode (audit funnel 2026-11-06). Failure
// must not fail the job; the watchdog's pin-teaser-comments sweep
// backfills any miss on its next run. For teaser-ahead uploads where
// the long has not landed yet, SKIP pinning: a youtu.be/ link with an
// empty id is a dead link, and leaving pinnedCommentId unset lets the
// sweep pin the correct link once the episode is live.
if (longVideoId) {
  try {
    const cmt = await youtube.commentThreads.insert({
      part: ["snippet"],
      requestBody: {
        snippet: {
          videoId: res.data.id,
          topLevelComment: {
            snippet: {
              textOriginal:
                `Nghe TRỌN TẬP "${arcName} - Tập ${parseInt(epNum, 10) || "?"}" tại đây 👉 https://youtu.be/${longVideoId}\n` +
                `Trọn bộ câu chuyện trong playlist - ghim bình luận này để quay lại nghe tiếp nhé.`,
            },
          },
        },
      },
    });
    ledger[teaserKey].pinnedCommentId = cmt.data.id;
    console.log(`Pinned comment: ${cmt.data.id}`);
  } catch (e) {
    console.warn(`Pinned comment failed (watchdog sweep will retry): ${e.message}`);
  }
} else {
  console.log("No long videoId yet - pin deferred to watchdog sweep once the episode is live.");
}

await writeFile(ledgerPath, JSON.stringify(ledger, null, 2) + "\n");
console.log(`Ledger updated: published-long.json[${teaserKey}] = ${res.data.id}`);
