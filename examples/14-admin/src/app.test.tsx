import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { App } from './App'
import { seed } from './api'

afterEach(cleanup)

it('shows the subscribers, and lets support read without changing anything', async () => {
  await seed()
  render(<App />)
  expect(await screen.findByText('warehouse.example.com/hooks/orders')).toBeTruthy()
  fireEvent.click(await screen.findByText('down.example.com/hooks'))
  expect(await screen.findByText('HTTP 503')).toBeTruthy()
  fireEvent.change(screen.getByLabelText(/Signed in as/), { target: { value: 'support' } })
  expect(await screen.findByText('warehouse.example.com/hooks/orders')).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'New subscription' }).disabled).toBe(
    true,
  )
})
