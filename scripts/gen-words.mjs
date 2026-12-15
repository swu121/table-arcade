// Rebuilds the Scramble dictionary from ENABLE.
//
// ENABLE (Enhanced North American Benchmark Lexicon) is the public-domain word
// list word games have used for thirty years. It is the right one here for a
// reason the system dictionary makes obvious: /usr/share/dict/words is
// Webster's 1913 headwords, so it has CAT but not CATS, PINT but not PINTS,
// PLAY but not PLAYED. A board game that rejects plurals is unplayable.
//
// Scrabble's own lists (TWL, SOWPODS) are owned by Hasbro and Collins and are
// not ours to ship. ENABLE is.
//
//   node scripts/gen-words.mjs
//
// Run it only to refresh the list; the output is committed, so a build and a
// deploy never reach for the network.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SOURCE = 'https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt'
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server', 'games', 'scramble.words.txt')

// Three is the shortest word the game scores. Sixteen is the longest path
// across a 4x4 board, so nothing above it could ever be spelled anyway.
const MIN = 3
const MAX = 16

const res = await fetch(SOURCE)
if (!res.ok) throw new Error(`${SOURCE} answered ${res.status}`)

const words = (await res.text())
  .split('\n')
  .map((word) => word.trim().toUpperCase())
  .filter((word) => word.length >= MIN && word.length <= MAX && /^[A-Z]+$/.test(word))
  .sort()

fs.writeFileSync(OUT, words.join('\n') + '\n')
console.log(`${words.length} words -> ${path.relative(process.cwd(), OUT)} (${(fs.statSync(OUT).size / 1024 / 1024).toFixed(2)} MB)`)
