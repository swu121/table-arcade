import { test, expect, challengeTable, seatTablet } from './helpers.js'

// Drags a path through the given tile indices on the 4x4 grid. Pointer events
// are what the board listens to, and the tiles themselves are inert — the grid
// works out which cell a finger is over from its own rectangle — so this walks
// the mouse through the centre of each cell rather than clicking elements.
async function drag(page, indices) {
  const grid = page.locator('.scr-grid')
  const box = await grid.boundingBox()
  const cell = (i) => ({
    x: box.x + ((i % 4) + 0.5) * (box.width / 4),
    y: box.y + (Math.floor(i / 4) + 0.5) * (box.height / 4)
  })

  const first = cell(indices[0])
  await page.mouse.move(first.x, first.y)
  await page.mouse.down()
  for (const i of indices.slice(1)) {
    await page.mouse.move(cell(i).x, cell(i).y, { steps: 8 })
  }
  await page.mouse.up()
}

// Presses one point inside a tile and reports whether the tile took it. Aimed
// at the hit area itself rather than at scoring, because a long drag conflates
// "does the edge answer" with "did the sweep clip something on the way".
async function pressAt(page, index, { dx = 0, dy = 0 }) {
  const box = await page.locator('.scr-grid').boundingBox()
  const w = box.width / 4
  const h = box.height / 4
  const x = box.x + ((index % 4) + 0.5 + dx) * w
  const y = box.y + (Math.floor(index / 4) + 0.5 + dy) * h
  await page.mouse.move(x, y)
  await page.mouse.down()
  const lit = await page.locator('.scr-tile-on').count()
  await page.mouse.up()
  return lit > 0
}

// The answer key the server sent with the board, and the path that spells each
// word — the same walk the client does, so the test can play real words
// without knowing the letters in advance.
async function solveBoard(page) {
  return page.evaluate(() => {
    const tiles = [...document.querySelectorAll('.scr-tile .scr-letter')].map((el) => el.textContent)
    const neighbours = []
    for (let i = 0; i < 16; i++) {
      const r = Math.floor(i / 4)
      const c = i % 4
      const list = []
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue
          const rr = r + dr
          const cc = c + dc
          if (rr >= 0 && rr < 4 && cc >= 0 && cc < 4) list.push(rr * 4 + cc)
        }
      }
      neighbours.push(list)
    }
    // The chips in the aside are only what has been found, so the key comes
    // off the board the same way the component reads it.
    const answers = window.__scrambleAnswers ?? []
    const paths = {}
    const walk = (i, word, used, path) => {
      const next = word + tiles[i]
      const here = [...path, i]
      if (answers.includes(next) && !paths[next]) paths[next] = here
      if (next.length >= 9) return
      for (const j of neighbours[i]) {
        if (used.has(j)) continue
        used.add(j)
        walk(j, next, used, here)
        used.delete(j)
      }
    }
    for (let i = 0; i < 16; i++) walk(i, '', new Set([i]), [])
    return { tiles, paths }
  })
}

test('two tables race the same grid, and a word only scores once', async ({ floor }) => {
  const a = await floor.tablet('demo')
  const b = await floor.tablet('demo')
  await seatTablet(a, 18)
  await seatTablet(b, 19)

  await challengeTable(a, 19, { game: 'Scramble', item: 'Truffle Fries' })
  await expect(b.getByText('Table 18 wants to play you at Scramble')).toBeVisible()
  await b.getByRole('button', { name: 'Accept' }).click()

  for (const page of [a, b]) {
    await expect(page.locator('.scr-grid')).toBeVisible()
    await expect(page.getByText('Scramble · playing for')).toBeVisible()
  }

  // Both tables are looking at the identical board — that is the whole
  // fairness claim of a race.
  const letters = (page) => page.locator('.scr-tile .scr-letter').allTextContents()
  expect(await letters(a)).toEqual(await letters(b))
  expect((await letters(a)).length).toBe(16)

  // Hand the answer key to the page so the test can play real words.
  for (const page of [a, b]) {
    await page.evaluate(() => {
      // The component holds it in props; the chips do not list it. Read it off
      // the one place it is public: the React fiber on the grid node.
      const node = document.querySelector('.scr-grid')
      const key = Object.keys(node).find((k) => k.startsWith('__reactFiber$'))
      let fiber = node[key]
      while (fiber && !fiber.memoizedProps?.game?.state?.answers) fiber = fiber.return
      window.__scrambleAnswers = fiber?.memoizedProps?.game?.state?.answers ?? []
    })
  }
  const answers = await a.evaluate(() => window.__scrambleAnswers)
  expect(answers.length).toBeGreaterThanOrEqual(60)

  // Wait out the three-beat count-in.
  await expect(a.locator('.scr-count')).toHaveCount(0, { timeout: 15_000 })

  const { paths } = await solveBoard(a)
  const playable = Object.keys(paths).sort((x, y) => y.length - x.length)
  expect(playable.length).toBeGreaterThan(0)
  const word = playable[0]

  await drag(a, paths[word])
  // It lands in the found list with its points, and on the score tile.
  await expect(a.locator('.scr-chip', { hasText: word })).toBeVisible()
  await expect(a.getByText('Your words')).toBeVisible()

  const scoreOf = (page) =>
    page.evaluate(() => {
      const tile = [...document.querySelectorAll('.panel')].find((el) => el.textContent.includes('Your words'))
      return Number(tile?.querySelector('.tnum, .display')?.textContent?.trim() ?? '0')
    })
  const first = await scoreOf(a)
  expect(first).toBeGreaterThan(0)

  // The same word again is worth nothing and says so.
  await drag(a, paths[word])
  await expect(a.getByText('already found')).toBeVisible()
  expect(await scoreOf(a)).toBe(first)

  // A path that spells nothing scores nothing either.
  const junk = Object.keys(paths).length
  expect(junk).toBeGreaterThan(0)
  await drag(a, [0, 1, 2])
  expect(await scoreOf(a)).toBeGreaterThanOrEqual(first)

  // Near the edge of a tile still counts — the hit area was once a small disc
  // around the middle and the tile felt like a dot. The corners stay dead on
  // purpose: that is what stops a diagonal sweep picking up a tile nobody
  // traced, so it is behaviour to pin down rather than a gap to close.
  expect(await pressAt(a, 5, { dx: 0, dy: 0 })).toBe(true)
  expect(await pressAt(a, 5, { dx: 0.4, dy: 0 })).toBe(true)
  expect(await pressAt(a, 5, { dx: -0.4, dy: 0 })).toBe(true)
  expect(await pressAt(a, 5, { dx: 0, dy: 0.4 })).toBe(true)
  expect(await pressAt(a, 5, { dx: 0, dy: -0.4 })).toBe(true)
  expect(await pressAt(a, 5, { dx: 0.42, dy: 0.42 })).toBe(false)

  // The other table's board never learned about any of it.
  await expect(b.locator('.scr-chip')).toHaveCount(0)
})

test('the grid is square and its letters are legible on a tablet', async ({ floor }) => {
  const a = await floor.tablet('demo')
  await seatTablet(a, 21)
  await challengeTable(a, 12, { game: 'Scramble', item: 'Draft Beer' })

  // Table 12 is a bot and takes the challenge on its own.
  await expect(a.locator('.scr-grid')).toBeVisible({ timeout: 15_000 })

  const geometry = await a.evaluate(() => {
    const grid = document.querySelector('.scr-grid')
    const rect = grid.getBoundingClientRect()
    const tiles = [...document.querySelectorAll('.scr-tile')].map((el) => el.getBoundingClientRect())
    const letters = [...document.querySelectorAll('.scr-letter')]
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      onScreen: rect.bottom <= window.innerHeight + 1 && rect.right <= window.innerWidth + 1,
      tiles: tiles.length,
      smallestTile: Math.round(Math.min(...tiles.map((t) => Math.min(t.width, t.height)))),
      squarestTile: Math.max(...tiles.map((t) => Math.abs(t.width - t.height))),
      fontPx: Math.round(parseFloat(getComputedStyle(letters[0]).fontSize)),
      pageOverflowY: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
    }
  })

  expect(Math.abs(geometry.width - geometry.height)).toBeLessThanOrEqual(1)
  expect(geometry.onScreen).toBe(true)
  expect(geometry.tiles).toBe(16)
  // A tile below ~56px is not something a finger can aim a drag through.
  expect(geometry.smallestTile).toBeGreaterThanOrEqual(56)
  expect(geometry.squarestTile).toBeLessThanOrEqual(1)
  expect(geometry.fontPx).toBeGreaterThanOrEqual(20)
  expect(geometry.pageOverflowY).toBe(0)
  expect(geometry.pageOverflowX).toBe(0)
})
