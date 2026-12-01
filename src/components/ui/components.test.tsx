import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { axeViolations } from '../../test/renderRoute'
import { Alert } from './Alert'
import { Avatar } from './Avatar'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { IconButton } from './IconButton'
import { SearchInput } from './SearchInput'
import { Select } from './Select'
import { Tabs } from './Tabs'
import { TextInput } from './TextInput'

describe('Button', () => {
  it('disables and marks busy while loading', () => {
    render(<Button loading>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
  })

  it('does not fire clicks when disabled', async () => {
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick}>
        Go
      </Button>,
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'Go' }))
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('IconButton', () => {
  it('has an accessible name', () => {
    render(<IconButton label="Share" icon={<svg />} />)
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument()
  })
})

describe('form controls', () => {
  it('TextInput associates label, hint and error', () => {
    render(<TextInput label="Email" hint="Work email" error="Enter a valid email address." />)
    const input = screen.getByLabelText('Email')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Work email Enter a valid email address.')
  })

  it('SearchInput and Select are labelled and pass axe', async () => {
    const { container } = render(
      <div>
        <SearchInput label="Search sessions" />
        <Select label="Track" options={[{ value: 'a', label: 'Track A' }]} />
      </div>,
    )
    expect(screen.getByRole('searchbox', { name: 'Search sessions' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Track' })).toBeInTheDocument()
    expect(await axeViolations(container)).toEqual([])
  })
})

describe('Tabs', () => {
  it('supports arrow, Home and End keys and skips disabled tabs', async () => {
    const user = userEvent.setup()
    render(
      <Tabs
        label="Days"
        items={[
          { id: '1', label: 'Day 1', content: 'one' },
          { id: '2', label: 'Day 2', content: 'two' },
          { id: 'x', label: 'Off', content: null, disabled: true },
          { id: '3', label: 'Day 3', content: 'three' },
        ]}
      />,
    )
    const day1 = screen.getByRole('tab', { name: 'Day 1' })
    expect(day1).toHaveAttribute('aria-selected', 'true')
    await user.click(day1)
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Day 2' })).toHaveFocus()
    expect(screen.getByRole('tabpanel')).toHaveTextContent('two')
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Day 3' })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: 'Day 1' })).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Day 3' })).toHaveFocus()
  })
})

describe('Dialog', () => {
  function Harness() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <Button onClick={() => setOpen(true)}>Open</Button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Confirm" description="Are you sure?" />
      </>
    )
  }

  it('opens with an accessible name and closes from the close button', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open' }))
    const dialog = screen.getByRole('dialog', { name: 'Confirm' })
    expect(dialog).toHaveAccessibleDescription('Are you sure?')
    await user.click(screen.getByRole('button', { name: 'Close dialog' }))
    expect(screen.queryByText('Are you sure?')).not.toBeInTheDocument()
  })
})

describe('Avatar and Alert', () => {
  it('Avatar renders initials with an accessible name', () => {
    render(<Avatar name="Jordan Lee" />)
    expect(screen.getByRole('img', { name: 'Jordan Lee' })).toHaveTextContent('JL')
  })

  it('Alert conveys tone in text, not color alone', () => {
    render(<Alert tone="warning" title="Room change" />)
    expect(screen.getByText(/Warning:/)).toBeInTheDocument()
  })
})
