export interface WorkerEnv {
  DB: D1Database;
  MUSIC_BUCKET: R2Bucket;
  ASSETS: Fetcher;
  APP_PASSPHRASE?: string;
  SESSION_SECRET?: string;
}
