import { CircleUserRound, UserRoundCheck } from 'lucide-react'
import { useDemoAuth, useSignInPrompt } from '../../state/contexts'
import { useAccountSummary } from '../../state/useAccountSummary'
import { Avatar } from '../ui/Avatar'
import { IconButton } from '../ui/IconButton'

export function AccountIconButton() {
  const summary = useAccountSummary()
  const { openAccount } = useSignInPrompt()
  return (
    <IconButton
      label={summary.label}
      aria-haspopup="dialog"
      icon={summary.signedIn ? <UserRoundCheck aria-hidden="true" size={24} /> : <CircleUserRound aria-hidden="true" size={24} />}
      onClick={openAccount}
    />
  )
}

export function AccountSidebarButton() {
  const summary = useAccountSummary()
  const { user: demoUser } = useDemoAuth()
  const { openAccount } = useSignInPrompt()
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={openAccount}
      className="flex min-h-11 w-full items-center gap-3 rounded-button px-3 py-1.5 text-left text-[0.9375rem] font-medium text-text-secondary hover:bg-hover hover:text-text"
    >
      {demoUser ? (
        <Avatar name={demoUser.displayName} size="sm" decorative />
      ) : summary.signedIn ? (
        <UserRoundCheck aria-hidden="true" size={20} />
      ) : (
        <CircleUserRound aria-hidden="true" size={20} />
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-text">{summary.name}</span>
        <span className="text-meta">{summary.detail}</span>
      </span>
    </button>
  )
}
