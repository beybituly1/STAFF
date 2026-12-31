declare namespace Cloudflare {
  interface Env {
    DB?: D1Database
    STAFF_MODE?: string
    STAFF_RELOCATION_KEY?: string
    STAFF_OWNER_EMAIL?: string
    STAFF_LOGIN_SECRET?: string
    BUCKET?: R2Bucket
  }
}
