/**
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */

import {setGlobalOptions} from "firebase-functions";
import * as functions from "firebase-functions";
import {onRequest} from "firebase-functions/https";
import * as logger from "firebase-functions/logger";

setGlobalOptions({maxInstances: 10});

export const helloWorld = onRequest((request, response) => {
  logger.info("Hello logs!", {structuredData: true});
  response.send("Hello from Firebase!");
});

// HTTPS function that ClipNarrate calls to resolve a TikTok URL into a direct
// video file URL, using an Apify actor (e.g. futurizerush/tiktok-video-downloader).
export const resolveTikTok = onRequest(async (req, res) => {
  // Only allow POST for safety / clarity
  if (req.method !== "POST") {
    res.set("Allow", "POST");
    res.status(405).send("Method Not Allowed");
    return;
  }

  const url = (req.body?.url ?? "").toString();
  if (!url) {
    res.status(400).json({error: "Missing url"});
    return;
  }

  logger.info("resolveTikTok called", {url});

  try {
    const apifyConfig = ((functions as any).config?.().apify ?? {}) as {
      token?: string;
      actor_id?: string;
    };

    const token =
      process.env.APIFY_TOKEN ||
      apifyConfig.token;

    const actorId =
      process.env.APIFY_ACTOR_ID ||
      apifyConfig.actor_id; // e.g. "futurizerush~tiktok-video-downloader"

    if (!token || !actorId) {
      logger.error("APIFY_TOKEN or APIFY_ACTOR_ID not set");
      res.status(500).json({error: "Resolver not configured"});
      return;
    }

    // 1) Start the Apify actor run and wait for it to finish.
    const runUrl =
      `https://api.apify.com/v2/acts/${encodeURIComponent(
        actorId,
      )}/runs?token=${encodeURIComponent(token)}&waitForFinish=60`;

    // IMPORTANT: adjust this input shape to match the actor's JSON input.
    // For the TikTok downloader actor, this is typically:
    //   { "tiktokUrls": ["https://vt.tiktok.com/..."] }
    const runResp = await fetch(runUrl, {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({tiktokUrls: [url]}),
    });

    if (!runResp.ok) {
      logger.error("Apify run failed", {status: runResp.status});
      res.status(500).json({error: "Could not resolve video"});
      return;
    }

    const runData = (await runResp.json()) as {
      defaultDatasetId?: string;
      status?: string;
    };

    const datasetId = runData.defaultDatasetId;
    if (!datasetId) {
      logger.error("Apify run missing defaultDatasetId", {runData});
      res.status(500).json({error: "Could not resolve video"});
      return;
    }

    // 2) Fetch items from the run's default dataset.
    const datasetUrl =
      `https://api.apify.com/v2/datasets/${encodeURIComponent(
        datasetId,
      )}/items?token=${encodeURIComponent(token)}&clean=true`;

    const datasetResp = await fetch(datasetUrl);
    if (!datasetResp.ok) {
      logger.error("Apify dataset fetch failed", {status: datasetResp.status});
      res.status(500).json({error: "Could not resolve video"});
      return;
    }

    const items = (await datasetResp.json()) as Array<Record<string, unknown>>;
    if (!items || items.length === 0) {
      logger.error("Apify dataset is empty");
      res.status(500).json({error: "Could not resolve video"});
      return;
    }

    const item = items[0];

    // Try common field names where the actor might store the mp4 URL.
    const candidateFields = ["videoUrl", "downloadUrl", "url", "video_url"];
    let mp4Url: string | null = null;

    for (const field of candidateFields) {
      const val = item[field];
      if (typeof val === "string" && val.startsWith("http")) {
        mp4Url = val;
        break;
      }
    }

    if (!mp4Url) {
      logger.error("No mp4Url-like field found in Apify item", {item});
      res.status(500).json({error: "Could not resolve video"});
      return;
    }

    res.status(200).json({mp4Url});
    return;
  } catch (err) {
    logger.error("resolveTikTok error", err as Error);
    res.status(500).json({error: "Internal error"});
    return;
  }
});
