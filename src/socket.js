import { io } from 'socket.io-client'
import { route } from './venue.js'
import { APP_VERSION } from './version.js'
import { getDeviceToken } from './lib/device.js'
import { getStaffSession } from './lib/staffSession.js'

// Each venue is its own socket.io namespace. Everything this tablet ever sends
// lands in that one namespace, so there's no message it could address to a
// table in another restaurant.
//
// The handshake carries the build version, so a tablet still running last
// week's bundle is told so the moment it reconnects to a newer server, and
// one credential: a tablet sends the device token staff issued when they
// paired it; the staff screen sends its session token from signing in. Both
// are read fresh on every attempt, so pairing or signing in just has to store
// the token and reconnect. A staff screen with no session does not connect
// at all until the login screen has one.
const auth = () =>
  route.staff
    ? { version: APP_VERSION, staff: getStaffSession()?.token ?? '' }
    : { version: APP_VERSION, token: getDeviceToken() ?? undefined }

export const socket = io(`/venue/${route.slug ?? '_'}`, {
  autoConnect: Boolean(route.slug) && (!route.staff || Boolean(getStaffSession())),
  reconnectionDelay: 400,
  reconnectionDelayMax: 2500,
  auth: (cb) => cb(auth())
})

// A handshake the server refuses outright is not retried: socket.io emits
// connect_error once, marks the manager inactive and goes quiet for good. The
// code that acts on it is a React effect, which attaches a tick or two after
// this module runs — and on a tablet slow enough to lose that race, the only
// notice there was ever going to be has already come and gone. Nothing
// reconnects, nothing re-emits, and the app sits on "Connecting" all night.
//
// So the refusal is caught here, at the socket, where no listener can be late,
// and kept for the gate to read on mount. Only the two fatal messages are
// worth remembering: every other connect_error is a transport that will try
// again by itself, and latching one would send a tablet to the pairing screen
// over a flaky second of wifi.
const FATAL = new Set(['Invalid namespace', 'Unauthorized'])

let refusal = null
socket.on('connect_error', (error) => {
  if (FATAL.has(error?.message)) refusal = error.message
})
socket.on('connect', () => {
  refusal = null
})

export const takeRefusal = () => {
  const held = refusal
  refusal = null
  return held
}

// The remembered table number is per venue, so a tablet moved between
// restaurants never claims a table it was holding in the last one.
export const TABLE_KEY = `tablearcade.table.${route.slug ?? 'none'}`
