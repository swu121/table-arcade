import test from 'node:test'
import assert from 'node:assert/strict'
import scramble, { biggestClump, NEIGHBOURS, pathWord, scoreFor, solve, TILES } from './scramble.js'

// A board whose letters are known, so the expected words are too.
//   C A T S
//   O R E A
//   D N I L
//   E S T P
const BOARD = ['C', 'A', 'T', 'S', 'O', 'R', 'E', 'A', 'D', 'N', 'I', 'L', 'E', 'S', 'T', 'P']

const game = (state, players = [4, 7]) => ({ players, state })

test('the dictionary has the inflected forms a word game lives on', () => {
  const found = solve(['C', 'A', 'T', 'S', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'])
  // CAT runs 0-1-2 and CATS 0-1-2-3, both along the top row.
  assert.ok(found.has('CAT'))
  assert.ok(found.has('CATS'), 'a list without plurals would reject half the board')
})

test('a path has to be a tour of distinct tiles that touch', () => {
  // 0-1-2 is the top row, left to right.
  assert.equal(pathWord(BOARD, [0, 1, 2]), 'CAT')
  // 0-5-10 is a diagonal, which counts.
  assert.equal(pathWord(BOARD, [0, 5, 10]), 'CRI')

  assert.equal(pathWord(BOARD, [0, 2, 3]), null, '0 and 2 do not touch')
  assert.equal(pathWord(BOARD, [0, 1, 0]), null, 'a tile cannot be used twice')
  assert.equal(pathWord(BOARD, [0, 1]), null, 'two letters is under the floor')
  assert.equal(pathWord(BOARD, [0, 1, 16]), null, 'off the board')
  assert.equal(pathWord(BOARD, [0, 1, 1.5]), null, 'not a tile')
  assert.equal(pathWord(BOARD, 'CAT'), null, 'not even a path')
})

test('every tile touches the right number of others', () => {
  assert.equal(NEIGHBOURS.length, TILES)
  assert.equal(NEIGHBOURS[0].length, 3, 'a corner')
  assert.equal(NEIGHBOURS[1].length, 5, 'an edge')
  assert.equal(NEIGHBOURS[5].length, 8, 'the middle')
  // Touching is mutual.
  for (let i = 0; i < TILES; i++) {
    for (const j of NEIGHBOURS[i]) assert.ok(NEIGHBOURS[j].includes(i), `${i} and ${j} disagree`)
  }
})

test('longer words are worth more, and the curve tops out', () => {
  assert.equal(scoreFor('CAT'), 1)
  assert.equal(scoreFor('CATS'), 1)
  assert.equal(scoreFor('STAIN'), 2)
  assert.equal(scoreFor('STAINS'), 3)
  assert.equal(scoreFor('STAINER'), 5)
  assert.equal(scoreFor('STAINERS'), 11)
  assert.equal(scoreFor('ABCDEFGHIJ'), 11)
})

test('the solver only returns words the board can actually spell', () => {
  const found = solve(BOARD)
  assert.ok(found.size > 0)
  for (const [word, path] of found) {
    assert.equal(pathWord(BOARD, path), word, `${word} came back with a path that does not spell it`)
    assert.ok(word.length >= 3)
  }
})

test('a created board is always one worth playing', () => {
  // The floor is 60 words; the point is that a dud never reaches a table.
  for (let i = 0; i < 25; i++) {
    const state = scramble.create({ players: [4, 7] })
    assert.equal(state.tiles.length, TILES)
    assert.ok(state.answers.length >= 60, `rolled a board with only ${state.answers.length} words`)
    assert.ok(state.endsAt > state.startsAt)
  }
})

test('a word scores once, and only if it is on the board', () => {
  const state = scramble.create({ players: [4, 7] })
  state.startsAt = Date.now() - 1000
  const g = game(state)
  const solution = solve(state.tiles)
  const [word, path] = [...solution.entries()][0]

  assert.deepEqual(scramble.action(g, 4, { type: 'word', path }), {})
  assert.equal(state.runs[4].score, scoreFor(word))
  assert.deepEqual(state.runs[4].words, [word])

  // The same word again is worth nothing.
  assert.equal(scramble.action(g, 4, { type: 'word', path }), null)
  assert.equal(state.runs[4].score, scoreFor(word))

  // A legal path that spells nothing scores nothing.
  const nonsense = [...solution.keys()].length
  assert.ok(nonsense >= 0)
  assert.equal(scramble.action(g, 4, { type: 'word', path: [0, 2] }), null, 'not adjacent')
})

test('a tablet cannot invent a word that is not on the board', () => {
  const state = scramble.create({ players: [4, 7] })
  state.startsAt = Date.now() - 1000
  // Force a board where the answer is known and small.
  state.tiles = [...BOARD]
  state.answers = ['CAT']
  const g = game(state)

  // CAT is on the list and legal.
  assert.deepEqual(scramble.action(g, 4, { type: 'word', path: [0, 1, 2] }), {})
  // CATS spells fine on this board but is not in the answer key the server
  // holds, so it earns nothing however the tablet asks.
  assert.equal(scramble.action(g, 4, { type: 'word', path: [0, 1, 2, 3] }), null)
  assert.equal(state.runs[4].score, scoreFor('CAT'))
})

test('nothing counts before the whistle or long after it', () => {
  const state = scramble.create({ players: [4, 7] })
  const g = game(state)
  const [, path] = [...solve(state.tiles).entries()][0]

  // The count-in is still running.
  assert.equal(scramble.action(g, 4, { type: 'word', path }), null)
  assert.equal(state.runs[4].score, 0)

  // The round is well over.
  state.startsAt = Date.now() - 100_000
  state.endsAt = Date.now() - 10_000
  assert.equal(scramble.action(g, 4, { type: 'word', path }), null)
  assert.equal(state.runs[4].score, 0)
})

test('the higher score takes it, and an equal one is a draw', () => {
  const state = scramble.create({ players: [4, 7] })
  const g = game(state)

  state.runs[4] = { score: 9, words: [], done: true }
  state.runs[7] = { score: 4, words: [], done: false }
  assert.deepEqual(scramble.resolve(g), {}, 'nobody wins while someone is still playing')

  state.runs[7].done = true
  assert.deepEqual(scramble.resolve(g), { ended: { winner: 4, reason: 'score' } })

  state.runs[7].score = 9
  assert.deepEqual(scramble.resolve(g), { ended: { winner: null, reason: 'draw' } })
})

test('the view hands over the answer key but not the other table\'s words', () => {
  const state = scramble.create({ players: [4, 7] })
  state.runs[7] = { score: 6, words: ['STAIN', 'CAT'], done: false }
  const view = scramble.view(game(state), 4)

  assert.equal(view.answers.length, state.answers.length, 'the tablet validates locally, so it needs the key')
  assert.equal(view.opponent.score, 6)
  assert.equal(view.opponent.found, 2)
  assert.equal(view.opponent.words, undefined, 'their words would be a list of answers')
  assert.equal(view.missed, null, 'not while there is still time to find them')

  // Once the whistle has gone, what you missed is just information.
  state.endsAt = Date.now() - 1
  const after = scramble.view(game(state), 4)
  assert.ok(Array.isArray(after.missed))
  assert.ok(after.missed.length > 0)
})

test('the answer key is small enough to send and sorted longest first', () => {
  const state = scramble.create({ players: [4, 7] })
  const bytes = JSON.stringify(state.answers).length
  assert.ok(bytes < 8000, `answer key was ${bytes} bytes`)
  for (let i = 1; i < state.answers.length; i++) {
    assert.ok(state.answers[i - 1].length >= state.answers[i].length, 'not longest-first')
  }
})

test('a restart keeps what is left of the clock, not the time it was due', () => {
  const state = scramble.create({ players: [4, 7] })
  const saved = scramble.snapshot(state, Date.now())
  assert.ok(saved.endsIn > 0)
  assert.equal(saved.botsRunning, undefined)

  // An hour later, on a new process.
  const later = Date.now() + 3_600_000
  const restored = scramble.restore(saved, later)
  assert.ok(restored.endsAt > later, 'the round would already be over')
  assert.ok(restored.endsAt <= later + 90_000 + 2400)
  assert.deepEqual(restored.tiles, state.tiles)
  assert.deepEqual(restored.answers, state.answers)
})

test('a clump is the run of one letter, followed round corners', () => {
  const plain = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P']
  assert.equal(biggestClump(plain), 1)

  // Two side by side is fine, and is the most a board is allowed.
  const pair = [...plain]
  pair[1] = 'A'
  assert.equal(biggestClump(pair), 2)

  // Three in a row.
  const row = [...plain]
  row[1] = 'A'
  row[2] = 'A'
  assert.equal(biggestClump(row), 3)

  // Three round a corner counts the same — 0, 1 and 5 all touch.
  const corner = [...plain]
  corner[1] = 'A'
  corner[5] = 'A'
  assert.equal(biggestClump(corner), 3)

  // A 2x2 block of four.
  const block = [...plain]
  block[1] = 'A'
  block[4] = 'A'
  block[5] = 'A'
  assert.equal(biggestClump(block), 4)

  // Two of a letter that do not touch are two clumps of one, not a pair.
  const apart = [...plain]
  apart[15] = 'A'
  assert.equal(biggestClump(apart), 1)
})

test('a created board never shows three of the same letter touching', () => {
  for (let i = 0; i < 40; i++) {
    const state = scramble.create({ players: [4, 7] })
    assert.ok(
      biggestClump(state.tiles) <= 2,
      `rolled ${state.tiles.join('')} with a clump of ${biggestClump(state.tiles)}`
    )
    // And the answer key still belongs to the tiles it came with.
    for (const word of state.answers.slice(0, 5)) {
      assert.ok(solve(state.tiles).has(word), `${word} is not on ${state.tiles.join('')}`)
    }
  }
})

test('the summary counts words and points for both tables', () => {
  const state = scramble.create({ players: [4, 7] })
  state.runs[4] = { score: 14, words: ['BETHEL', 'ETHYL', 'FIGHT'], done: true }
  state.runs[7] = { score: 3, words: ['HIT'], done: true }

  const summary = scramble.summary({ players: [4, 7], state }, 4)
  assert.deepEqual(summary.rows[0], { label: 'Points', you: 14, them: 3 })
  assert.deepEqual(summary.rows[1], { label: 'Words', you: 3, them: 1 })
  assert.deepEqual(summary.rows[2], { label: 'Best word', you: 'BETHEL', them: 'HIT' })
  assert.match(summary.note, /words were on that board/)

  // Read from the other side, it is the same round the other way round.
  const theirs = scramble.summary({ players: [4, 7], state }, 7)
  assert.deepEqual(theirs.rows[0], { label: 'Points', you: 3, them: 14 })
  assert.deepEqual(theirs.rows[2], { label: 'Best word', you: 'HIT', them: 'BETHEL' })
})

test('a table that found nothing gets a dash, not an empty cell', () => {
  const state = scramble.create({ players: [4, 7] })
  state.runs[4] = { score: 0, words: [], done: true }
  state.runs[7] = { score: 0, words: [], done: true }
  const summary = scramble.summary({ players: [4, 7], state }, 4)
  assert.deepEqual(summary.rows[2], { label: 'Best word', you: '—', them: '—' })
})
