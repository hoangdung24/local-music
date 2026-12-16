import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseFile } from "music-metadata";

const SUPPORTED_EXTENSIONS = new Set([".mp3", ".flac", ".m4a", ".mp4", ".wav", ".ogg", ".opus"]);
const DIRECT_UPLOAD_LIMIT = 25 * 1024 * 1024;
const MULTIPART_CHUNK_SIZE = 10 * 1024 * 1024;

function printHelp() {
  console.log(`
CloudPulse Music CLI Uploader

Usage:
  UPLOAD_KEY=your-key pnpm upload <file-or-dir>...

Options:
  --url <url>   Target Cloudflare Worker URL (defaults to UPLOAD_URL or https://cloudpulse-music.hoangdung24.workers.dev)
  --key <key>   Owner UPLOAD_KEY (defaults to UPLOAD_KEY env var or .dev.vars)
  --help        Show this help message
`);
}

function loadDevVarsKey() {
  const devVarsPath = path.resolve(process.cwd(), ".dev.vars");
  if (!fs.existsSync(devVarsPath)) return undefined;
  const content = fs.readFileSync(devVarsPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    const v = line
      .slice(eq + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (k === "UPLOAD_KEY" && v) return v;
  }
  return undefined;
}

function parseArgs(argv) {
  let url = process.env.UPLOAD_URL || "https://cloudpulse-music.hoangdung24.workers.dev";
  let key = process.env.UPLOAD_KEY;
  const targets = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else if (arg === "--url" && argv[i + 1]) {
      url = argv[++i];
    } else if (arg === "--key" && argv[i + 1]) {
      key = argv[++i];
    } else {
      targets.push(arg);
    }
  }

  if (!key) key = loadDevVarsKey();
  return { url: url.replace(/\/+$/, ""), key, targets };
}

function collectAudioFiles(inputs) {
  const files = [];
  for (const input of inputs) {
    const resolved = path.resolve(process.cwd(), input);
    if (!fs.existsSync(resolved)) {
      console.warn(`Warning: path not found: ${input}`);
      continue;
    }
    const stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(resolved, { withFileTypes: true });
      const sub = entries.map((e) => path.join(resolved, e.name));
      files.push(...collectAudioFiles(sub));
    } else if (stat.isFile()) {
      const ext = path.extname(resolved).toLowerCase();
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        files.push(resolved);
      }
    }
  }
  return files;
}

function inferMimeType(ext) {
  switch (ext.toLowerCase()) {
    case "mp3":
      return "audio/mpeg";
    case "flac":
      return "audio/flac";
    case "m4a":
    case "mp4":
      return "audio/mp4";
    case "wav":
      return "audio/wav";
    case "ogg":
      return "audio/ogg";
    case "opus":
      return "audio/opus";
    default:
      return "audio/mpeg";
  }
}

function cleanTitle(filePath) {
  const base = path.basename(filePath, path.extname(filePath));
  return (
    base
      .replace(/^\d{1,3}[\s._-]+/, "")
      .replace(/_/g, " ")
      .trim() || base
  );
}

function sha256Buffer(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

async function uploadSingleFile(filePath, baseUrl, uploadKey) {
  const fileBuf = fs.readFileSync(filePath);
  const sha256 = sha256Buffer(fileBuf);
  const ext = path.extname(filePath).slice(1).toLowerCase() || "mp3";
  const mimeType = inferMimeType(ext);
  const sizeBytes = fileBuf.length;

  const parsed = await parseFile(filePath, { duration: true }).catch(() => null);
  const common = parsed?.common;
  const format = parsed?.format;

  let coverKey = null;
  const pic = common?.picture?.[0];
  if (pic?.data?.length) {
    const picBuf = Buffer.from(pic.data);
    const picMime =
      pic.format === "image/png" || pic.format === "image/webp" ? pic.format : "image/jpeg";
    coverKey = sha256Buffer(picBuf);

    const headRes = await fetch(`${baseUrl}/api/covers/${coverKey}`, {
      method: "HEAD",
      headers: { "X-Upload-Key": uploadKey },
    });
    if (headRes.status === 404) {
      const putCover = await fetch(`${baseUrl}/api/covers/${coverKey}`, {
        method: "PUT",
        headers: {
          "Content-Type": picMime,
          "X-Upload-Key": uploadKey,
        },
        body: picBuf,
      });
      if (!putCover.ok) {
        throw new Error(`Cover upload failed (${putCover.status})`);
      }
    }
  }

  const metadata = {
    title: common?.title?.trim() || cleanTitle(filePath),
    artist: common?.artist?.trim() || "Unknown Artist",
    album: common?.album?.trim() || "Unknown Album",
    albumArtist: common?.albumartist?.trim() || null,
    trackNumber: common?.track?.no ?? null,
    discNumber: common?.disk?.no ?? null,
    year: common?.year ?? null,
    durationSec: format?.duration ?? 0,
    mimeType,
    fileExt: ext,
    sizeBytes,
    sha256,
    coverKey,
  };

  if (sizeBytes <= DIRECT_UPLOAD_LIMIT) {
    const res = await fetch(`${baseUrl}/api/tracks/upload`, {
      method: "POST",
      headers: {
        "Content-Type": mimeType,
        "X-Upload-Key": uploadKey,
        "X-Track-Meta": encodeURIComponent(JSON.stringify(metadata)),
      },
      body: fileBuf,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.error || `HTTP ${res.status}`);
    }
    return { title: metadata.title, duplicate: Boolean(body.duplicate) };
  }

  const initRes = await fetch(`${baseUrl}/api/uploads/init`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Upload-Key": uploadKey,
    },
    body: JSON.stringify({ sha256, fileExt: ext, mimeType }),
  });
  const init = await initRes.json().catch(() => ({}));
  if (!initRes.ok) {
    throw new Error(init.error || `Multipart init failed (${initRes.status})`);
  }
  if (init.duplicate) {
    return { title: metadata.title, duplicate: true };
  }

  const totalParts = Math.ceil(sizeBytes / MULTIPART_CHUNK_SIZE);
  const parts = [];
  for (let partNumber = 1; partNumber <= totalParts; partNumber++) {
    const start = (partNumber - 1) * MULTIPART_CHUNK_SIZE;
    const end = Math.min(start + MULTIPART_CHUNK_SIZE, sizeBytes);
    const chunk = fileBuf.subarray(start, end);

    const partRes = await fetch(
      `${baseUrl}/api/uploads/${init.uploadId}/part/${partNumber}?r2Key=${encodeURIComponent(init.r2Key)}`,
      {
        method: "PUT",
        headers: { "X-Upload-Key": uploadKey },
        body: chunk,
      },
    );
    const partBody = await partRes.json().catch(() => ({}));
    if (!partRes.ok) {
      throw new Error(partBody.error || `Part ${partNumber} failed (${partRes.status})`);
    }
    parts.push(partBody);
  }

  const completeRes = await fetch(`${baseUrl}/api/uploads/${init.uploadId}/complete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Upload-Key": uploadKey,
    },
    body: JSON.stringify({
      trackId: init.trackId,
      r2Key: init.r2Key,
      parts,
      metadata,
    }),
  });
  const completeBody = await completeRes.json().catch(() => ({}));
  if (!completeRes.ok) {
    throw new Error(completeBody.error || `Multipart complete failed (${completeRes.status})`);
  }

  return { title: metadata.title, duplicate: false };
}

async function main() {
  const { url, key, targets } = parseArgs(process.argv.slice(2));
  if (targets.length === 0) {
    printHelp();
    process.exit(1);
  }
  if (!key) {
    console.error("Error: UPLOAD_KEY is required (via --key, UPLOAD_KEY env, or .dev.vars).");
    process.exit(1);
  }

  const files = collectAudioFiles(targets);
  if (files.length === 0) {
    console.log("No supported audio files found.");
    return;
  }

  console.log(`Uploading ${files.length} file(s) to ${url}...`);
  let uploaded = 0;
  let duplicates = 0;
  let failed = 0;

  for (const file of files) {
    try {
      const res = await uploadSingleFile(file, url, key);
      if (res.duplicate) {
        duplicates++;
        console.log(`  [duplicate] ${res.title} (${path.basename(file)})`);
      } else {
        uploaded++;
        console.log(`  [uploaded]  ${res.title} (${path.basename(file)})`);
      }
    } catch (err) {
      failed++;
      console.error(
        `  [error]     ${path.basename(file)}: ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  console.log(`Done: ${uploaded} uploaded, ${duplicates} skipped (duplicate), ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main();
