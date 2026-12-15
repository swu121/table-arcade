import connect4 from './connect4.js'
import beerpong from './beerpong.js'
import flappy from './flappy.js'
import stacker from './stacker.js'
import scramble from './scramble.js'

export const GAMES = [beerpong, scramble, flappy, stacker]

// Off the menu, still resolvable. A game that was in flight when the server
// restarted comes back by id, and a deploy is exactly when that happens — so
// retiring one from the lineup must not strand the table playing it.
const RETIRED = [connect4]

const BY_ID = new Map([...GAMES, ...RETIRED].map((game) => [game.id, game]))

export const getGame = (id) => BY_ID.get(id) ?? null
export const DEFAULT_GAME = beerpong.id

export const gameMenu = () =>
  GAMES.map(({ id, name, tagline, blurb, mode }) => ({ id, name, tagline, blurb, mode }))
