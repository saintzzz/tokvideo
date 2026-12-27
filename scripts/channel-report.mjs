import { google } from "googleapis";
import { makeYoutube } from "./lib/youtube-quota.mjs";
import { isTeaserKey } from "./lib/teaser-keys.mjs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// Pulls real channel + per-video performance data so cadence/content
// decisions are evidence-based instead of guesswork. Run via CI (see the
// channel-report job in .github/workflows/render.yml) or locally once you
// have YOUTUBE_* env vars set.
//
// Needs a refresh token issued with the youtube.force-ssl (or plain
// youtube) and yt-analytics.readonly scopes (see
// scripts/youtube-get-refresh-token.mjs) — an upload-only token will fail
// here with a 403.
//
// Usage: node scripts/channel-report.mjs [--locale=vi|en] — defaults to
// "vi". Also writes the report to src/suckhoe/channel-report-<locale>.md
// so scripts/daily-content-writer-prompt.txt can read real performance
// data before deciding what to write next, instead of guessing.

const localeArg = process.argv.find((arg) => arg.startsWith("--locale="));
const locale = localeArg ? localeArg.split("=")[1] : "vi";

const { CLIENT_ID, CLIENT_SECRET, REFRESH_TOKEN } = {
  CLIENT_ID: process.env.YOUTUBE_CLIENT_ID,
  CLIENT_SECRET: process.env.YOUTUBE_CLIENT_SECRET,
  REFRESH_TOKEN: locale === "en" ? process.env.YOUTUBE_EN_REFRESH_TOKEN : process.env.YOUTUBE_REFRESH_TOKEN,
};

if (!CLIENT_ID || !CLIENT_SECRET || !REFRESH_TOKEN) {
  console.log(
    "Skipping channel report: YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET / YOUTUBE_REFRESH_TOKEN not set."
  );
  process.exit(0);
}

const oauth2Client = new google.auth.OAuth2(CLIENT_ID, CLIENT_SECRET);
oauth2Client.setCredentials({ refresh_token: REFRESH_TOKEN });

const youtube = makeYoutube({ en: locale === "en" }) || google.youtube({ version: "v3", auth: oauth2Client });
const youtubeAnalytics = google.youtubeAnalytics({
  version: "v2",
  auth: oauth2Client,
});
const ytReporting = google.youtubereporting({
  version: "v1",
  auth: oauth2Client,
});

function fmtDate(d) {
  return d.toISOString().slice(0, 10);
}

async function main() {
  let channel;
  try {
    const res = await youtube.channels.list({
      part: ["snippet", "statistics"],
      mine: true,
    });
    channel = res.data.items?.[0];
  } catch (err) {
    console.error(
      "Failed to fetch channel stats — likely an insufficient-scope token. Re-run scripts/youtube-get-refresh-token.mjs and update YOUTUBE_REFRESH_TOKEN."
    );
    console.error(err.message ?? err);
    process.exit(1);
  }

  if (!channel) {
    console.error("No channel found for this account.");
    process.exit(1);
  }

  const stats = channel.statistics;
  const lines = [];
  lines.push(`# Channel report — ${fmtDate(new Date())}`);
  lines.push("");
  lines.push(`Channel: ${channel.snippet.title}`);
  lines.push(`Subscribers: ${stats.subscriberCount}`);
  lines.push(`Total views: ${stats.viewCount}`);
  lines.push(`Total videos: ${stats.videoCount}`);
  lines.push("");

  // Last 28 days of channel-level Analytics: views, watch time, subs
  // gained/lost, and average view duration — the core signals for whether
  // cadence/content is working.
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 28);

  try {
    const analytics = await youtubeAnalytics.reports.query({
      ids: "channel==MINE",
      startDate: fmtDate(start),
      endDate: fmtDate(end),
      metrics: "views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost",
      dimensions: "day",
      sort: "day",
    });

    const rows = analytics.data.rows ?? [];
    const totals = rows.reduce(
      (acc, row) => {
        acc.views += row[1];
        acc.minutesWatched += row[2];
        acc.subsGained += row[4];
        acc.subsLost += row[5];
        return acc;
      },
      { views: 0, minutesWatched: 0, subsGained: 0, subsLost: 0 }
    );

    lines.push(`## Last 28 days (channel-wide)`);
    lines.push("");
    lines.push(`Views: ${totals.views}`);
    lines.push(`Watch time (minutes): ${Math.round(totals.minutesWatched)}`);
    lines.push(`Subscribers gained: ${totals.subsGained}`);
    lines.push(`Subscribers lost: ${totals.subsLost}`);
    lines.push(`Net subscriber change: ${totals.subsGained - totals.subsLost}`);
    lines.push("");

    // YPP monetization tracker (90-day goal framing): the channel needs
    // 1,000 subs + 4,000 public watch-hours in the trailing 365 days, OR
    // 10M Shorts views in 90 days. Report both trajectories at the
    // current 28-day rate so the milestone date is visible, not guessed.
    try {
      const yr = new Date(end);
      yr.setDate(yr.getDate() - 365);
      const watch365 = await youtubeAnalytics.reports.query({
        ids: "channel==MINE",
        startDate: fmtDate(yr),
        endDate: fmtDate(end),
        metrics: "estimatedMinutesWatched",
      });
      // No `dimensions` on this query -> each row is a bare metric
      // array ([value]), not [day, value] like the 28d query above.
      // Reading column 1 here reported 0/4000 for weeks.
      const hours365 = (watch365.data.rows?.[0]?.at(-1) ?? 0) / 60;
      const subs = +stats.subscriberCount || 0;
      const subsPerDay = (totals.subsGained - totals.subsLost) / 28;
      const hoursPerDay = totals.minutesWatched / 60 / 28;
      const daysTo = (cur, target, rate) =>
        cur >= target ? "ĐẠT" : rate > 0 ? `~${Math.ceil((target - cur) / rate)} ngày` : "chưa đủ tốc độ";
      lines.push(`## YPP monetization tracker`);
      lines.push("");
      lines.push(`Subscribers: ${subs}/1000 — ${daysTo(subs, 1000, subsPerDay)} (net ${subsPerDay.toFixed(2)}/ngày)`);
      lines.push(`Watch hours 365d: ${Math.round(hours365)}/4000 — ${daysTo(hours365, 4000, hoursPerDay)} (${hoursPerDay.toFixed(1)} giờ/ngày)`);
      lines.push("");
    } catch (e) {
      console.warn(`YPP tracker skipped: ${e.message}`);
    }
  } catch (err) {
    lines.push(
      `## Last 28 days (channel-wide)\n\n(Analytics query failed: ${err.message ?? err} — likely too little data yet for a brand-new channel, or the token needs the yt-analytics.readonly scope.)`
    );
    lines.push("");
  }

  // Per-video stats for the most recent uploads, so we can see which
  // topics/formats are actually landing vs. just guessing from gut feel.
  try {
    const search = await youtube.search.list({
      part: ["id"],
      forMine: true,
      type: "video",
      order: "date",
      maxResults: 25,
    });
    const videoIds = (search.data.items ?? [])
      .map((item) => item.id.videoId)
      .filter(Boolean);

    // Reverse-map videoId -> episode slug from the publish ledger once —
    // every per-video table below prints it, so weekly audits no longer
    // map opaque IDs by hand (2026-12-27 weekly-improver).
    const vidToSlug = new Map();
    try {
      const ledgerAll = JSON.parse(
        await readFile(
          path.join(import.meta.dirname, "..", "src", "suckhoe", "published-long.json"),
          "utf8"
        )
      );
      for (const [k, e] of Object.entries(ledgerAll)) {
        if (e?.videoId) vidToSlug.set(e.videoId, k);
      }
    } catch {}

    // Impressions + CTR + retention per video — splits "YouTube is not
    // showing the video" (impressions ~0) from "shown but not clicked"
    // (impressions ok, CTR < ~4%) from "clicked but abandoned"
    // (CTR ok, averageViewPercentage low).
    if (videoIds.length > 0) {
      try {
        const perVideo = await youtubeAnalytics.reports.query({
          ids: "channel==MINE",
          startDate: fmtDate(start),
          endDate: fmtDate(end),
          metrics:
            "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained",
          dimensions: "video",
          filters: `video==${videoIds.join(",")}`,
          sort: "-views",
        });
        const rows = perVideo.data.rows ?? [];
        if (rows.length > 0) {
          lines.push(`## Funnel per video (last 28 days)`);
          lines.push("");
          lines.push("| videoId | Episode | Views | WatchMin | AvgView(s) | AvgView% | Subs+ |");
          lines.push("|---|---|---|---|---|---|---|");
          for (const r of rows) {
            lines.push(
              `| ${r[0]} | ${vidToSlug.get(r[0]) ?? ""} | ${r[1]} | ${(+r[2]).toFixed(1)} | ${Math.round(r[3])} | ${(+r[4]).toFixed(1)} | ${r[5]} |`
            );
          }
          lines.push("");
          const dead = rows.filter((r) => (+r[4] ?? 0) < 15).length;
          lines.push(
            `Videos under 15% avg retention: ${dead}/${rows.length} — low % means viewers abandon early (hook problem), not a click problem.`
          );
          lines.push("");
        }
      } catch (err) {
        lines.push(
          `## Funnel per video\n\n(Per-video analytics failed: ${err.message ?? err})`
        );
        lines.push("");
      }

      // Teaser -> long conversion. Counts SHORTS-sourced views per long
      // video, but note the blind spot: long videos are not distributed
      // in the Shorts feed, and taps on pinned-comment/description links
      // attribute to other source types (YT_OTHER_PAGE, YT_PLAYLIST...),
      // so the Shorts column stays ~0 even when the bridge works. Reach
      // data (2026-11-22) shows longs DO get browse/suggested impressions
      // - the per-source breakdown below shows where views actually enter.
      try {
        const longIds = new Set(
          [...vidToSlug.entries()]
            .filter(([, k]) => !isTeaserKey(k) && !k.endsWith("-fb"))
            .map(([vid]) => vid)
        );
        const targets = videoIds.filter((id) => longIds.has(id));
        if (targets.length > 0) {
          // video,insightTrafficSourceType is an unsupported dimension
          // combo — query per video (Analytics API has its own quota).
          const byVideo = {};
          for (const vid of targets) {
            const src = await youtubeAnalytics.reports.query({
              ids: "channel==MINE",
              startDate: fmtDate(start),
              endDate: fmtDate(end),
              metrics: "views",
              dimensions: "insightTrafficSourceType",
              filters: `video==${vid}`,
            });
            for (const [source, views] of src.data.rows ?? []) {
              const b = (byVideo[vid] ??= { total: 0, shorts: 0, sources: {} });
              b.total += views;
              if (/shorts/i.test(String(source))) b.shorts += views;
              b.sources[String(source)] = (b.sources[String(source)] ?? 0) + views;
            }
          }
          const vids = Object.keys(byVideo);
          if (vids.length > 0) {
            lines.push(`## Shorts -> Long funnel (last 28 days)`);
            lines.push("");
            lines.push("| videoId | Episode | Total views | From Shorts | Funnel % | Top sources |");
            lines.push("|---|---|---|---|---|---|");
            let tViews = 0, tShorts = 0;
            for (const vid of vids) {
              const b = byVideo[vid];
              tViews += b.total;
              tShorts += b.shorts;
              const pct = b.total > 0 ? ((b.shorts / b.total) * 100).toFixed(1) : "0.0";
              const top = Object.entries(b.sources)
                .sort((a, z) => z[1] - a[1])
                .slice(0, 3)
                .map(([s, v]) => `${s} ${b.total > 0 ? ((v / b.total) * 100).toFixed(0) : 0}%`)
                .join(", ");
              lines.push(`| ${vid} | ${vidToSlug.get(vid) ?? ""} | ${b.total} | ${b.shorts} | ${pct}% | ${top} |`);
            }
            lines.push("");
            const pct = tViews > 0 ? ((tShorts / tViews) * 100).toFixed(1) : "0.0";
            lines.push(`Funnel total: ${tShorts}/${tViews} (${pct}%) of long-video views arrived via the Shorts feed. Pinned-comment and description-link taps land under other source types, so watch the Top sources column - not this number - to see whether the teaser bridge pulls anyone across.`);
            lines.push("");
          }
        }
      } catch (err) {
        lines.push(`## Shorts -> Long funnel\n\n(Traffic-source query failed: ${err.message ?? err})`);
        lines.push("");
      }
    }

    // Thumbnail impressions + CTR per video. These metrics do NOT exist in
    // the Analytics query API at all — they only ship via the bulk
    // Reporting API's channel_reach_basic_a1 report (one CSV per day, lag
    // ~24-72h). Ensure the reporting job exists, then aggregate the most
    // recent daily CSVs per video.
    try {
      const jobs = (await ytReporting.jobs.list()).data.jobs ?? [];
      let reachJob = jobs.find(
        (j) => j.reportTypeId === "channel_reach_basic_a1"
      );
      if (!reachJob) {
        const created = await ytReporting.jobs.create({
          requestBody: {
            reportTypeId: "channel_reach_basic_a1",
            name: "channel-reach-basic",
          },
        });
        reachJob = created.data;
      }
      const reports =
        (
          await ytReporting.jobs.reports.list({
            jobId: reachJob.id,
            pageSize: 30,
          })
        ).data.reports ?? [];
      const sorted = reports
        .filter((r) => r.downloadUrl)
        .sort((a, b) => (b.endTime ?? "").localeCompare(a.endTime ?? ""))
        .slice(0, 14);

      if (sorted.length === 0) {
        lines.push(`## Reach per video (impressions/CTR)`);
        lines.push("");
        lines.push(
          `Reach report job ${reachJob.id} scheduled — first CSV lands ~24-72h after creation.`
        );
        lines.push("");
      } else {
        const { token } = await oauth2Client.getAccessToken();
        const byVideo = new Map();
        for (const rep of sorted) {
          const res = await fetch(rep.downloadUrl, {
            headers: { authorization: `Bearer ${token}` },
          });
          if (!res.ok) continue;
          const csv = await res.text();
          const rowsCsv = csv.trim().split("\n");
          const header = rowsCsv[0].split(",");
          const vi = header.indexOf("video_id");
          const ii = header.indexOf("video_thumbnail_impressions");
          const ci = header.indexOf("video_thumbnail_impressions_ctr");
          if (vi < 0 || ii < 0) continue;
          for (const line of rowsCsv.slice(1)) {
            const cols = line.split(",");
            const vid = cols[vi];
            const imp = +cols[ii] || 0;
            const cur = byVideo.get(vid) ?? { imp: 0, ctrW: 0 };
            cur.imp += imp;
            // The CSV's ctr field is a 0-1 ratio, not a percent — keep
            // the impressions-weighted sum of ratios and scale at print.
            cur.ctrW += ci >= 0 ? (+cols[ci] || 0) * imp : 0;
            byVideo.set(vid, cur);
          }
        }
        const recent = new Set(videoIds);
        // Recent uploads always appear (zero impressions = distribution
        // check). Older catalog videos join when they still pull >=20
        // impressions in the window — thumbnail/title fixes on them
        // would otherwise be unmeasurable once they age out of the
        // recent-25 list (2026-11-29: the 8 repaired tofu thumbs and
        // quan-tai-troi-tap-01's 2911-imp still all sat outside it).
        const recentRows = [...byVideo.entries()].filter(([vid]) =>
          recent.has(vid)
        );
        const catalogRows = [...byVideo.entries()]
          .filter(([vid, a]) => !recent.has(vid) && a.imp >= 20)
          .sort((a, b) => b[1].imp - a[1].imp)
          .slice(0, 15);
        const agg = [...recentRows, ...catalogRows].sort(
          (a, b) => b[1].imp - a[1].imp
        );
        lines.push(`## Reach per video (impressions/CTR)`);
        lines.push("");
        if (agg.length === 0) {
          lines.push(`(no reach rows yet for the recent uploads)`);
        } else {
          lines.push("| videoId | Episode | Impressions | CTR% |");
          lines.push("|---|---|---|---|");
          for (const [vid, a] of agg) {
            const mark = recent.has(vid) ? "" : " *";
            lines.push(
              `| ${vid}${mark} | ${vidToSlug.get(vid) ?? ""} | ${a.imp} | ${a.imp ? ((a.ctrW / a.imp) * 100).toFixed(2) : "0"} |`
            );
          }
          lines.push("");
          if (catalogRows.length > 0) {
            lines.push(
              "\\* older catalog video still getting >=20 impressions (outside the recent-25 list)."
            );
            lines.push("");
          }
          const zero = recentRows.filter(([, a]) => a.imp === 0).length;
          lines.push(
            `Videos with zero impressions: ${zero}/${recentRows.length} recent uploads — 0 means YouTube never surfaced it (distribution problem), not a click problem.`
          );
        }
        lines.push("");
      }
    } catch (err) {
      lines.push(`## Reach per video\n\n(Reach report failed: ${err.message ?? err})`);
      lines.push("");
    }

    if (videoIds.length > 0) {
      const videos = await youtube.videos.list({
        part: ["snippet", "statistics"],
        id: videoIds,
      });

      lines.push(`## Most recent ${videos.data.items.length} videos`);
      lines.push("");
      lines.push("| Title | Views | Likes | Comments | Published |");
      lines.push("|---|---|---|---|---|");
      for (const v of videos.data.items) {
        const s = v.statistics;
        lines.push(
          `| ${v.snippet.title} | ${s.viewCount ?? 0} | ${s.likeCount ?? 0} | ${s.commentCount ?? 0} | ${fmtDate(new Date(v.snippet.publishedAt))} |`
        );
      }
      lines.push("");
    }
  } catch (err) {
    lines.push(`## Recent videos\n\n(Failed to fetch: ${err.message ?? err})`);
    lines.push("");
  }

  const report = lines.join("\n");
  console.log(report);

  const outPath = path.join(import.meta.dirname, "..", "src", "suckhoe", `channel-report-${locale}.md`);
  await writeFile(outPath, report + "\n");
  console.log(`\n(written to ${outPath})`);
}

await main();
