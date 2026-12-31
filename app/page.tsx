import { env } from 'cloudflare:workers'
import Entry from './entry'
export const dynamic = 'force-dynamic'
export default function Home() {
  return <Entry preview={env.STAFF_MODE === 'preview'} ownerLink="/?recover=1" login="/" exit="/" />
}
