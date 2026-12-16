export interface WorkerEnv {
  DB: D1Database;
  MUSIC_BUCKET: R2Bucket;
  ASSETS: Fetcher;
  APP_PASSPHRASE?: string;
  UPLOAD_KEY?: string;
  SESSION_SECRET?: string;
}
