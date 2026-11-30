import { screen } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'

export async function chooseOption(
  user: ReturnType<typeof userEvent.setup>,
  field: HTMLElement,
  option: string | RegExp,
) {
  await user.click(field)
  await user.click(screen.getByRole('option', { name: option }))
}
