declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    STAFF_OWNER_EMAIL?: string;
    BUCKET?: R2Bucket;
  }
}
