import { chatGPTSignInPath, chatGPTSignOutPath } from './chatgpt-auth'
import Entry from './entry'

export const dynamic = 'force-dynamic'
export default function Home() {
  return <Entry login={chatGPTSignInPath('/')} exit={chatGPTSignOutPath('/')} />
}
