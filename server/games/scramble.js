import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeRng, randomSeed } from './rng.js'

// Boggle, as a race: both tables get the same grid at the same moment and drag
// paths through touching letters for ninety seconds. Longest words win it.
//
// The dictionary never leaves this process. What the tablet gets is the answer
// key for its own board — every word that can be spelled on these sixteen
// tiles, which measures at a median of 80 words and under a kilobyte. That is
// what makes the word light up the instant a finger crosses the last letter:
// there is no round trip to lose, and the server is in iad, not in the bar.
//
// The cost of sending it is that a tablet holds the answers. Every submission
// is still checked here, so nobody scores a word that is not on the board —
// but a determined guest with a debugger could read the list. These are
// venue-owned tablets and the trade is worth it; if it ever stops being worth
// it, send hashes during play and the plaintext at the final whistle.

const HERE = path.dirname(fileURLToPath(import.meta.url))

const WORDS = (() => {
  const raw = fs.readFileSync(path.join(HERE, 'scramble.words.txt'), 'utf8')
  const words = new Set()
  for (const line of raw.split('\n')) if (line.length >= 3) words.add(line)
  return words
})()

// Every proper prefix of every word. The solver walks sixteen tiles deep, and
// without this it would explore paths no word could ever come out of.
const PREFIXES = (() => {
  const prefixes = new Set()
  for (const word of WORDS) {
    for (let i = 1; i < word.length; i++) prefixes.add(word.slice(0, i))
  }
  return prefixes
})()

export const SIZE = 4
export const TILES = SIZE * SIZE

// The 1992 Boggle dice. Letter frequency is the whole game: pull sixteen
// letters out of a hat instead and half the boards are unplayable consonant
// walls. Q travels as QU because a lone Q almost never spells anything.
const DICE = [
  'AAEEGN', 'ABBJOO', 'ACHOPS', 'AFFKPS',
  'AOOTTW', 'CIMOTU', 'DEILRX', 'DELRVY',
  'DISTTY', 'EEGHNW', 'EEINSU', 'EHRTVW',
  'EIOSST', 'ELRTTY', 'HIMNQU', 'HLNNRZ'
]

// Boggle's scoring curve. A seven-letter word is worth five threes, which is
// what stops the game being a race to spell CAT sixty times.
const POINTS = [0, 0, 0, 1, 1, 2, 3, 5, 11]
export const scoreFor = (word) => POINTS[Math.min(word.length, 8)] ?? 11

// A board worth playing. Boards vary wildly — in two hundred rolls the worst
// held six words and a tenth held under forty, which is a ruined round. A
// solve costs a third of a millisecond, so we simply refuse the duds.
const MIN_WORDS = 60

// And no more than two of the same letter touching. The dice throw up a run of
// three or more about a quarter of the time, and a corner of four Es reads as
// a misprint rather than a board — the eye goes to it and finds nothing there.
// Two is still common enough to look natural.
const MAX_CLUMP = 2

// Both tests together take 1.8 rolls on average, so the ceiling is only here
// so a pathological run cannot spin: whatever is in hand at the end is still
// a playable board, it just might have a clump in it.
const MAX_ROLLS = 40

const BEAT_MS = 800
const COUNTDOWN_MS = BEAT_MS * 3
const ROUND_MS = 90_000
// A tablet that never reports in is asleep, not thinking. The round is already
// bounded, so this only has to outlast it by enough to let a late word land.
const GRACE_MS = 10_000

export const NEIGHBOURS = (() => {
  const all = []
  for (let i = 0; i < TILES; i++) {
    const row = Math.floor(i / SIZE)
    const col = i % SIZE
    const list = []
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue
        const r = row + dr
        const c = col + dc
        if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) list.push(r * SIZE + c)
      }
    }
    all.push(list)
  }
  return all
})()

function roll(rng) {
  const dice = [...DICE]
  for (let i = dice.length - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[dice[i], dice[j]] = [dice[j], dice[i]]
  }
  return dice.map((die) => {
    const face = die[rng.int(0, 5)]
    return face === 'Q' ? 'QU' : face
  })
}

// The largest run of one letter joined corner to corner. Flood fill rather
// than a neighbour count: three Es in a row and three Es round a corner are
// the same eyesore, and only following the run catches both.
export function biggestClump(tiles) {
  const seen = new Set()
  let worst = 0

  for (let i = 0; i < TILES; i++) {
    if (seen.has(i)) continue
    seen.add(i)
    const stack = [i]
    let size = 0
    while (stack.length) {
      const at = stack.pop()
      size++
      for (const next of NEIGHBOURS[at]) {
        if (seen.has(next) || tiles[next] !== tiles[i]) continue
        seen.add(next)
        stack.push(next)
      }
    }
    if (size > worst) worst = size
  }

  return worst
}

// Every word on the board, with the path that spells it. The first path found
// for a word is the one kept: a tablet only needs one way to draw it.
export function solve(tiles) {
  const found = new Map()

  const walk = (index, word, used, path) => {
    const next = word + tiles[index]
    if (next.length > 16) return
    const isWord = WORDS.has(next)
    if (!isWord && !PREFIXES.has(next)) return

    const here = [...path, index]
    if (isWord && next.length >= 3 && !found.has(next)) found.set(next, here)

    for (const neighbour of NEIGHBOURS[index]) {
      if (used.has(neighbour)) continue
      used.add(neighbour)
      walk(neighbour, next, used, here)
      used.delete(neighbour)
    }
  }

  for (let i = 0; i < TILES; i++) walk(i, '', new Set([i]), [])
  return found
}

// A path is legal if it is a tour of distinct tiles that touch end to end.
export function pathWord(tiles, path) {
  if (!Array.isArray(path) || path.length < 3 || path.length > TILES) return null

  const seen = new Set()
  for (let i = 0; i < path.length; i++) {
    const index = path[i]
    if (!Number.isInteger(index) || index < 0 || index >= TILES) return null
    if (seen.has(index)) return null
    if (i > 0 && !NEIGHBOURS[path[i - 1]].includes(index)) return null
    seen.add(index)
  }

  return path.map((index) => tiles[index]).join('')
}

export default {
  id: 'scramble',
  name: 'Scramble',
  tagline: 'Find the words before they do',
  blurb: 'Same grid, ninety seconds. Drag through touching letters — longest words take the tab.',
  mode: 'race',

  create({ players }) {
    let seed = randomSeed()
    let tiles
    let solution

    for (let attempt = 0; attempt < MAX_ROLLS; attempt++) {
      tiles = roll(makeRng(seed))
      solution = null
      if (biggestClump(tiles) <= MAX_CLUMP) {
        solution = solve(tiles)
        if (solution.size >= MIN_WORDS) break
      }
      seed = randomSeed()
    }
    // Falling out of the loop on a clumped board leaves no solution to go with
    // the tiles, and a board whose answer key belongs to a different board is
    // far worse than a board with three Es in it.
    if (!solution) solution = solve(tiles)

    const runs = {}
    for (const number of players) runs[number] = { score: 0, words: [], done: false }

    const startsAt = Date.now() + COUNTDOWN_MS
    return {
      seed,
      tiles,
      // Ordered longest-first so the end-of-round "what you missed" reads as
      // the good words, not as an alphabetical wall starting at ABO.
      answers: [...solution.keys()].sort((a, b) => b.length - a.length || a.localeCompare(b)),
      startsAt,
      endsAt: startsAt + ROUND_MS,
      runs
    }
  },

  view(game, me) {
    const opponent = game.players.find((player) => player !== me)
    const mine = game.state.runs[me]
    const theirs = game.state.runs[opponent]
    const over = Date.now() >= game.state.endsAt

    return {
      tiles: game.state.tiles,
      size: SIZE,
      startsAt: game.state.startsAt,
      endsAt: game.state.endsAt,
      beatMs: BEAT_MS,
      scoreLabel: 'points',
      answers: game.state.answers,
      you: mine,
      // Their score is the whole tension of a race, but their words are not
      // ours to leak: reading them mid-round would be a list of answers.
      opponent: { score: theirs.score, found: theirs.words.length, done: theirs.done },
      // Nobody needs to see what they missed until there is nothing left to do
      // about it.
      missed: over ? game.state.answers.filter((word) => !mine.words.includes(word)) : null
    }
  },

  // What the result screen shows once it is over. Word counts rather than
  // points alone: "14 to 9" says who played better, "6 words to 4" says how.
  summary(game, me) {
    const opponent = game.players.find((player) => player !== me)
    const mine = game.state.runs[me]
    const theirs = game.state.runs[opponent]
    const longest = (words) => words.reduce((best, word) => (word.length > best.length ? word : best), '')

    return {
      scoreLabel: 'points',
      rows: [
        { label: 'Points', you: mine.score, them: theirs.score },
        { label: 'Words', you: mine.words.length, them: theirs.words.length },
        { label: 'Best word', you: longest(mine.words) || '—', them: longest(theirs.words) || '—' }
      ],
      // The board held more than either of them found, which is the line that
      // makes a table want another go.
      note: `${game.state.answers.length} words were on that board.`
    }
  },

  action(game, me, payload) {
    const run = game.state.runs[me]
    if (!run || run.done) return null

    const now = Date.now()
    if (now < game.state.startsAt) return null

    if (payload?.type === 'done') {
      run.done = true
      return this.resolve(game)
    }

    if (payload?.type !== 'word') return null
    // A word in flight when the whistle goes still counts; one started after it
    // does not. The gap is a round trip, not a grace period.
    if (now > game.state.endsAt + 1500) return null

    const word = pathWord(game.state.tiles, payload.path)
    if (!word) return null
    if (!game.state.answers.includes(word)) return null
    if (run.words.includes(word)) return null

    run.words.push(word)
    run.score += scoreFor(word)
    return {}
  },

  resolve(game) {
    const runs = game.state.runs
    if (!game.players.every((player) => runs[player].done)) return {}

    const [a, b] = game.players
    if (runs[a].score === runs[b].score) return { ended: { winner: null, reason: 'draw' } }
    return { ended: { winner: runs[a].score > runs[b].score ? a : b, reason: 'score' } }
  },

  tick(game, ctx) {
    if (game.state.botsRunning) return
    game.state.botsRunning = true

    for (const number of game.players) {
      if (!ctx.isBot(number)) continue
      this.runBot(game, ctx, number)
    }

    // The whistle. Everyone is done whether their tablet says so or not.
    ctx.after(Math.max(0, game.state.endsAt + GRACE_MS - Date.now()), () => {
      for (const run of Object.values(game.state.runs)) run.done = true
      const result = this.resolve(game)
      if (result.ended) ctx.finish(result.ended)
    })
  },

  // The clock is the game, so a restart re-anchors whatever is left of it
  // rather than the wall time it was due at.
  snapshot(state, now) {
    const { botsRunning, ...rest } = state
    return { ...structuredClone(rest), startsIn: state.startsAt - now, endsIn: state.endsAt - now }
  },

  restore(saved, now) {
    const { startsIn, endsIn, ...rest } = saved
    const state = structuredClone(rest)
    if (Number(startsIn) > 0) state.startsAt = now + Number(startsIn)
    state.endsAt = now + Math.max(0, Number(endsIn) || 0)
    return state
  },

  resume(game, ctx) {
    game.state.botsRunning = false
    this.tick(game, ctx)
  },

  // A bot table plays like a decent guest, not like a solver: mostly short
  // words, the occasional good one, spread across the round. It works off the
  // same answer key everyone has, so it can never find something impossible.
  runBot(game, ctx, number) {
    const run = game.state.runs[number]
    if (!run || run.done) return

    const rng = makeRng(game.state.seed ^ (number * 2654435761))
    const short = game.state.answers.filter((word) => word.length <= 4)
    const long = game.state.answers.filter((word) => word.length >= 5)

    // How many it finds at all. A bot that empties the board is not a game.
    const target = Math.min(short.length + long.length, rng.int(6, 14))
    const picks = []
    for (let i = 0; i < target; i++) {
      const pool = rng.int(0, 99) < 70 ? short : long
      const from = pool.length ? pool : short.length ? short : long
      if (!from.length) break
      const word = from[rng.int(0, from.length - 1)]
      if (!picks.includes(word)) picks.push(word)
    }

    const solution = solve(game.state.tiles)
    const play = (i, delay) => {
      ctx.after(delay, () => {
        const current = game.state.runs[number]
        if (!current || current.done) return
        if (i >= picks.length || Date.now() > game.state.endsAt) {
          return ctx.act(number, { type: 'done' })
        }
        const path = solution.get(picks[i])
        if (path) ctx.act(number, { type: 'word', path })
        play(i + 1, rng.int(2500, 7000))
      })
    }

    play(0, Math.max(0, game.state.startsAt - Date.now()) + rng.int(2000, 6000))
  }
}
