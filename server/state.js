export const MENU = [
  { id: 'draft', name: 'Draft Beer', price: 7, icon: 'beer' },
  { id: 'shot', name: 'House Shot', price: 9, icon: 'shot' },
  { id: 'fries', name: 'Truffle Fries', price: 9, icon: 'fries' },
  { id: 'wings', name: 'Wings, 6pc', price: 12, icon: 'wings' },
  { id: 'old-fashioned', name: 'Old Fashioned', price: 14, icon: 'cocktail' },
  { id: 'nachos', name: 'Loaded Nachos', price: 14, icon: 'nachos' },
  { id: 'burger', name: 'Smash Burger', price: 16, icon: 'burger' },
  { id: 'pitcher', name: 'House Pitcher', price: 22, icon: 'pitcher' }
]

export const CHALLENGE_TTL = 30_000
export const RECONNECT_GRACE = 60_000
// Spread across the default floor plan's three zones so the demo floor reads as busy.
export const BOT_TABLES = [12, 17, 20]

// Counted in code points, not UTF-16 units, so a cap can never split an emoji.
export const MAX_MESSAGE = 280
export const MAX_THREAD = 200
export const MAX_NOTIFICATIONS = 40
export const MAX_HISTORY = 40

// One room per venue: the live state of one restaurant's floor. Everything in
// here is for tonight only, except what `repos` is handed to keep — the floor
// plan and the tickets — which come back when the room is next created.
// Nothing a table does can reach another room, because no handler ever holds
// more than one.
export function createRoom({ venue, nsp, plans, repos = null }) {
  const room = {
    venue,
    nsp,
    plans,
    repos,
    tables: new Map(),
    challenges: new Map(),
    games: new Map(),
    tickets: new Map(),
    conversations: new Map()
  }
  for (const n of venue.botTables) room.tables.set(n, makeTable(n, true))
  return room
}

// One thread per unordered pair, so table 4 and table 12 share `4-12` whichever
// of them opens the chat first.
const threadKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`)

export const hasThread = (room, a, b) => room.conversations.has(threadKey(a, b))

export function getThread(room, a, b) {
  const key = threadKey(a, b)
  let thread = room.conversations.get(key)
  if (!thread) {
    // readAt is keyed by table number: the last moment that table opened the
    // thread. Anything sent to them before it counts as read.
    thread = { key, messages: [], readAt: {} }
    room.conversations.set(key, thread)
  }
  return thread
}

let seq = 0
export const nextId = (prefix) => `${prefix}_${(++seq).toString(36)}${Date.now().toString(36)}`

export function makeTable(number, isBot = false) {
  return {
    number,
    socketId: null,
    status: isBot ? 'idle' : 'gone',
    challengeId: null,
    gameId: null,
    lastResult: null,
    isBot,
    // The tablet knowing which table it is says nothing about anyone sitting at
    // it. Until a party signs in, the table is dark to the rest of the floor.
    signedIn: isBot,
    seatedAt: isBot ? Date.now() : null,
    // Which version of the terms the party on this tablet accepted, and when.
    // A bot table never saw the screen, so it never accepted anything.
    waiver: null,
    // Everything this table did tonight, newest first, for the staff view.
    // Chat is deliberately absent: staff can see that tables talk, not what about.
    history: [],
    notifications: [],
    // Muted: their messages still land in the thread, they just stop alerting.
    // Blocked: they cannot reach this table by message, gift or challenge.
    muted: [],
    blocked: [],
    unread: {},
    // The thread this table currently has on screen, so messages arriving while
    // they watch count as read straight away.
    viewing: null
  }
}
