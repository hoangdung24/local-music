---
name: yt-upload
description: >
  Download audio from a YouTube URL and upload it to CloudPulse Music.
  Use when the user gives a YouTube URL to download/rip as MP3 and upload,
  or says "yt upload", "download and upload this song", /yt-upload.
---

# yt-upload

Download YouTube audio as MP3, upload it to CloudPulse Music, clean up.
Project-local skill for the `music` repo.

## Input

One or more YouTube URLs from the user message. No URL given: ask, stop.
URLs outside youtube.com / youtu.be: still proceed, yt-dlp handles many sites.

## Steps

Work in this repo's root (`/Users/hoangdung/Desktop/projects/music`). `pnpm upload` needs the repo's `.dev.vars` for the key.

1. Start clean:

```sh
rm -rf /tmp/yt-upload && mkdir -p /tmp/yt-upload
```

2. For each URL, download:

```sh
yt-dlp -x --audio-format mp3 --audio-quality 0 \
  --embed-thumbnail --embed-metadata \
  -o "/tmp/yt-upload/%(title)s.%(ext)s" \
  "<URL>"
```

3. Upload the directory:

```sh
pnpm upload /tmp/yt-upload
```

4. Always clean up, success or failure:

```sh
rm -rf /tmp/yt-upload
```

## Done when

`pnpm upload` prints success for every file and `/tmp/yt-upload` no longer exists.

## Failure

- `yt-dlp` fails: report its error, run step 4, stop.
- `pnpm upload` fails on auth: tell the user to check `UPLOAD_KEY` in the repo's `.dev.vars`.
- Missing tool (`yt-dlp` not installed): tell the user to run `brew install yt-dlp`.

## Boundaries

Do not upload files the user did not request. Do not skip cleanup.
