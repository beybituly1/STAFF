declare namespace Cloudflare {
  interface Env {
    DB?: D1Database
    STAFF_EXPORT_WINDOW?: string
    STAFF_RELOCATION_KEY?: string
    STAFF_OWNER_EMAIL?: string
    STAFF_LOGIN_SECRET?: string
    BUCKET?: R2Bucket
  }
}
