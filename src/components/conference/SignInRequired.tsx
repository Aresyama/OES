import { LockKeyhole } from 'lucide-react'
import type { ReactNode } from 'react'
import { useDemoAuth, useSignInPrompt } from '../../state/contexts'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/States'

interface SignInRequiredProps {
  title: string
  description: ReactNode
  promptTitle: string
}

/** Shown to guests on pages that require a (simulated) attendee account. */
export function SignInRequired({ title, description, promptTitle }: SignInRequiredProps) {
  const { enabled } = useDemoAuth()
  const { requestSignIn } = useSignInPrompt()
  return (
    <EmptyState
      icon={<LockKeyhole size={24} />}
      title={title}
      description={description}
      action={
        enabled ? (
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
