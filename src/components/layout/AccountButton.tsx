import { CircleUserRound, UserRoundCheck } from 'lucide-react'
import { useDemoAuth, useSignInPrompt } from '../../state/contexts'
import { Avatar } from '../ui/Avatar'
import { IconButton } from '../ui/IconButton'

export function AccountIconButton() {
  const { user } = useDemoAuth()
  const { openAccount } = useSignInPrompt()
  return (
    <IconButton
      label={user ? `Account: ${user.displayName} (demo)` : 'Account'}
      aria-haspopup="dialog"
      icon={user ? <UserRoundCheck aria-hidden="true" size={24} /> : <CircleUserRound aria-hidden="true" size={24} />}
      onClick={openAccount}
    />
  )
}

export function AccountSidebarButton() {
  const { user } = useDemoAuth()
  const { openAccount } = useSignInPrompt()
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={openAccount}
      className="flex min-h-11 w-full items-center gap-3 rounded-button px-3 py-1.5 text-left text-[0.9375rem] font-medium text-text-secondary hover:bg-hover hover:text-text"
    >
      {user ? <Avatar name={user.displayName} size="sm" decorative /> : <CircleUserRound aria-hidden="true" size={20} />}
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-text">{user ? user.displayName : 'Account'}</span>
        <span className="text-meta">{user ? 'Demo attendee' : 'Guest'}</span>
      </span>
    </button>
  )
}
