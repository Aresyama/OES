import { LockKeyhole } from 'lucide-react'
import type { ReactNode } from 'react'
import { useLiveAuth } from '../../auth/LiveAuthContext'
import { useDemoAuth, useSignInPrompt } from '../../state/contexts'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/States'

interface SignInRequiredProps {
  title: string
  description: ReactNode
  promptTitle: string
}

/** Shown to guests on pages that require an attendee account (real sign-in in live mode, demo sign-in in the prototype). */
export function SignInRequired({ title, description, promptTitle }: SignInRequiredProps) {
  const { enabled } = useDemoAuth()
  const { requestSignIn } = useSignInPrompt()
  const live = useLiveAuth() !== null
  return (
    <EmptyState
      icon={<LockKeyhole size={24} />}
      title={title}
      description={description}
      action={
        live ? (
          <Button onClick={() => requestSignIn({ title: promptTitle, description: 'Sign in with the email address you used to register.' })}>
            Sign in
          </Button>
        ) : enabled ? (
          <Button
            onClick={() =>
              requestSignIn({
                title: promptTitle,
                description: 'In this prototype you can continue with a simulated demo sign-in.',
              })
            }
          >
            Demo sign-in
          </Button>
        ) : undefined
      }
    />
  )
}
