import { test, expect } from './helpers.js'

// A handshake the server refuses is announced exactly once: socket.io emits
// connect_error, marks the manager inactive and never tries again. The gate
// that turns that into a screen is a React effect, so it attaches a tick or
// two after the socket starts connecting — and a tablet slow enough to lose
// that race used to sit on "Connecting" all night with nobody listening.
//
// Throttling the CPU is what makes the race deterministic rather than a thing
// that happens on a tablet and never on a laptop. At 1x this passes whether
// or not src/socket.js holds the refusal for the gate to read.
const SLOW = 8

test.describe('the handshake gate', () => {
  test('an unpaired tablet lands on the pairing screen, however slow it boots', async ({ floor }) => {
    const tablet = await floor.page()
    const cdp = await tablet.context().newCDPSession(tablet)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW })

    await tablet.goto('/v/gated')

    await expect(tablet.getByRole('group', { name: 'Pairing code' })).toBeVisible()
    await expect(tablet.getByText('Connecting')).toHaveCount(0)
  })

  test('an unknown venue says so, however slow it boots', async ({ floor }) => {
    const tablet = await floor.page()
    const cdp = await tablet.context().newCDPSession(tablet)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW })

    await tablet.goto('/v/nowhere')

    await expect(tablet.getByText('No such venue')).toBeVisible()
    await expect(tablet.getByText('Connecting')).toHaveCount(0)
  })
})
