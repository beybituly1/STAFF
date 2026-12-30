import { chatGPTSignInPath, chatGPTSignOutPath } from './chatgpt-auth'
import Entry from './entry'

export const dynamic = 'force-dynamic'
export default function Home() {
  return (
    <Entry
      ownerLink={chatGPTSignInPath('/?recover=chatgpt')}
      login={chatGPTSignInPath('/?account=1')}
      exit={chatGPTSignOutPath('/')}
    />
  )
}
