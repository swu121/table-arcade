import '../../styles/scramble.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GameFrame, ScoreTile } from '../../components/GameChrome.jsx'
import { pad } from '../../lib/format.js'

const GO_MS = 560
const POINTS = [0, 0, 0, 1, 1, 2, 3, 5, 11]
const scoreFor = (word) => POINTS[Math.min(word.length, 8)] ?? 11

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

const touching = (a, b, size) => {
  if (a === b) return false
  const dr = Math.abs(Math.floor(a / size) - Math.floor(b / size))
  const dc = Math.abs((a % size) - (b % size))
  return dr <= 1 && dc <= 1
}

// The line drawn through the tiles already picked, in the grid's own
// coordinates so it scales with the board rather than with the viewport.
function PathLine({ path, size }) {
  if (path.length < 2) return null
  const at = (i) => {
    const cell = 100 / size
    return [(i % size) * cell + cell / 2, Math.floor(i / size) * cell + cell / 2]
  }
  const points = path.map((i) => at(i).join(',')).join(' ')
  return (
    <svg className="scr-path" viewBox={`0 0 100 100`} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} />
    </svg>
  )
}

export function Scramble({ game, act, onExit }) {
  const { tiles, size = 4, startsAt, endsAt, beatMs = 800, scoreLabel, answers = [] } = game.state

  const dictionary = useMemo(() => new Set(answers), [answers])
  const serverWords = game.state.you?.words ?? []

  const [path, setPath] = useState([])
  const [found, setFound] = useState([])
  const [count, setCount] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const [flash, setFlash] = useState(null)

  const foundRef = useRef(found)
  const pathRef = useRef(path)
  const draggingRef = useRef(false)
  const gridRef = useRef(null)
  const doneRef = useRef(false)
  const flashSeq = useRef(0)

  // The server is the record of what was found. A reconnect mid-round rebuilds
  // the list from it rather than from a local one that went away with the tab.
  useEffect(() => {
    if (serverWords.length > foundRef.current.length) {
      foundRef.current = serverWords
      setFound(serverWords)
    }
  }, [serverWords])

  const started = now >= startsAt
  const over = now >= endsAt
  const remaining = Math.max(0, endsAt - now)

  const word = path.map((i) => tiles[i]).join('')
  const already = found.includes(word)
  const valid = word.length >= 3 && dictionary.has(word) && !already

  // A disc around the middle of the tile, nine tenths of the way out to the
  // sides. On a tablet-sized tile that leaves a dead band about seven pixels
  // wide at the rim, plus the corners — narrower than the gap drawn between
  // the tiles, so a finger on a letter is a finger on the tile.
  //
  // Taking the whole rectangle instead sounds obviously right and is the worst
  // option available. A drag from one tile to the next clips the corner of a
  // third on the way, that third is a legal next step, and a letter nobody
  // traced lands in the middle of the word. Simulated over random paths,
  // whole-tile spells an eight-letter word correctly 8% of the time against
  // this disc's 86-100%, and gets worse the longer the word.
  //
  // 0.45 rather than 0.5 for the same reason, less starkly: half a tile looks
  // more generous and traces a long word about ten points worse, because the
  // bigger the disc the easier it is to clip a neighbour in passing.
  const HIT = 0.45

  const cellFromPoint = useCallback(
    (clientX, clientY) => {
      const rect = gridRef.current?.getBoundingClientRect()
      if (!rect) return null
      const w = rect.width / size
      const h = rect.height / size
      const x = (clientX - rect.left) / w
      const y = (clientY - rect.top) / h
      const col = Math.floor(x)
      const row = Math.floor(y)
      if (col < 0 || col >= size || row < 0 || row >= size) return null
      // Distance from the middle of that tile, in tile widths.
      const dx = x - (col + 0.5)
      const dy = y - (row + 0.5)
      if (Math.hypot(dx, dy) > HIT) return null
      return row * size + col
    },
    [size]
  )

  const extend = useCallback(
    (index) => {
      if (index === null) return
      const prev = pathRef.current
      let next = prev
      if (!prev.length) next = [index]
      else if (prev[prev.length - 1] === index) return
      // Dragging back over the previous tile rubs the last letter out, which
      // is how anyone expects to fix a wrong turn without starting again.
      else if (prev.length >= 2 && prev[prev.length - 2] === index) next = prev.slice(0, -1)
      else if (prev.includes(index)) return
      else if (!touching(prev[prev.length - 1], index, size)) return
      else next = [...prev, index]

      pathRef.current = next
      setPath(next)
    },
    [size]
  )

  const release = useCallback(() => {
    if (!draggingRef.current) return
    draggingRef.current = false

    const current = pathRef.current
    const spelled = current.map((i) => tiles[i]).join('')
    pathRef.current = []
    setPath([])

    if (spelled.length < 3) return
    flashSeq.current += 1

    if (foundRef.current.includes(spelled)) {
      setFlash({ id: flashSeq.current, word: spelled, kind: 'repeat' })
    } else if (dictionary.has(spelled)) {
      const next = [...foundRef.current, spelled]
      foundRef.current = next
      setFound(next)
      setFlash({ id: flashSeq.current, word: spelled, kind: 'good', points: scoreFor(spelled) })
      act({ type: 'word', path: current })
    } else {
      setFlash({ id: flashSeq.current, word: spelled, kind: 'bad' })
    }
  }, [act, dictionary, tiles])

  const onPointerDown = useCallback(
    (event) => {
      if (!started || over || game.opponentGone) return
      event.preventDefault()
      draggingRef.current = true
      gridRef.current?.setPointerCapture?.(event.pointerId)
      extend(cellFromPoint(event.clientX, event.clientY))
    },
    [cellFromPoint, extend, game.opponentGone, over, started]
  )

  const onPointerMove = useCallback(
    (event) => {
      if (!draggingRef.current) return
      event.preventDefault()
      extend(cellFromPoint(event.clientX, event.clientY))
    },
    [cellFromPoint, extend]
  )

  useEffect(() => {
    let raf = 0
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const t = Date.now()
      setNow(t)
      if (t < startsAt) {
        setCount(clamp(Math.ceil((startsAt - t) / beatMs), 1, 3))
      } else if (t < startsAt + GO_MS) {
        setCount('go')
      } else {
        setCount(null)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [startsAt, beatMs])

  // One "done" at the whistle, whatever else is going on.
  useEffect(() => {
    if (!over || doneRef.current) return
    doneRef.current = true
    draggingRef.current = false
    pathRef.current = []
    setPath([])
    act({ type: 'done' })
  }, [over, act])

  useEffect(() => {
    if (!flash) return
    const id = setTimeout(() => setFlash((f) => (f?.id === flash.id ? null : f)), 1100)
    return () => clearTimeout(id)
  }, [flash])

  // The local tally leads the server's by one round trip; taking the higher of
  // the two keeps the number honest without ever letting it tick backwards.
  const local = found.reduce((sum, w) => sum + scoreFor(w), 0)
  const score = Math.max(local, game.state.you?.score ?? 0)
  const oppScore = game.state.opponent?.score ?? 0
  const oppDone = game.state.opponent?.done ?? false
  const missed = game.state.missed

  const seconds = Math.ceil(remaining / 1000)
  const best = useMemo(() => [...found].sort((a, b) => b.length - a.length || a.localeCompare(b)), [found])

  const aside = (
    <>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-1">
        <ScoreTile label="Your words" value={score} unit={scoreLabel} tone="gold-text" lead={score >= oppScore} />
        <ScoreTile
          label={`Table ${pad(game.opponent)}`}
          value={oppScore}
          unit={oppDone ? `${scoreLabel} · final` : scoreLabel}
          tone="text-neon"
          lead={oppScore > score}
        />
      </div>

      <div className={`panel flex min-h-0 flex-1 flex-col px-4 py-4 ${over ? '' : 'border-gold/45!'}`}>
        {over ? (
          <>
            <div className="overline shrink-0">
              {missed?.length ? `${missed.length} you missed` : 'Every word on the board'}
            </div>
            <div className="scr-missed mt-2 min-h-0 flex-1 overflow-y-auto">
              {(missed ?? []).slice(0, 60).map((w) => (
                <span key={w} className="scr-chip scr-chip-missed">
                  {w}
                </span>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="flex shrink-0 items-baseline justify-between">
              <span className="overline">Found</span>
              <span className="tnum text-xs font-bold text-dim">{found.length}</span>
            </div>
            <div className="scr-missed mt-2 min-h-0 flex-1 overflow-y-auto">
              {best.length === 0 ? (
                <p className="text-xs leading-relaxed text-dim">
                  Drag through letters that touch — sideways, down, or corner to corner.
                </p>
              ) : (
                best.map((w) => (
                  <span key={w} className="scr-chip">
                    {w}
                    <span className="scr-chip-pts">{scoreFor(w)}</span>
                  </span>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </>
  )

  return (
    <GameFrame game={game} aside={aside} onExit={onExit}>
      <div className="scr-stage">
        <div className="scr-topline">
          <div className={`scr-clock ${remaining <= 10_000 && !over ? 'scr-clock-low' : ''}`}>
            <span className="tnum">{over ? '0' : seconds}</span>
            <span className="scr-clock-unit">s</span>
          </div>
          <div className="scr-readout">
            {flash ? (
              <span className={`scr-word scr-word-${flash.kind}`}>
                {flash.word}
                {flash.kind === 'good' && <span className="scr-plus">+{flash.points}</span>}
                {flash.kind === 'repeat' && <span className="scr-note">already found</span>}
              </span>
            ) : word ? (
              <span className={`scr-word ${valid ? 'scr-word-good' : already ? 'scr-word-repeat' : ''}`}>{word}</span>
            ) : (
              <span className="scr-word scr-word-idle">{over ? 'Time' : started ? '—' : 'Get ready'}</span>
            )}
          </div>
        </div>

        <div
          ref={gridRef}
          className={`scr-grid ${over ? 'scr-grid-over' : ''}`}
          style={{ '--scr-size': size }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <PathLine path={path} size={size} />
          {tiles.map((letter, i) => {
            const at = path.indexOf(i)
            return (
              <div
                key={i}
                className={`scr-tile ${at !== -1 ? 'scr-tile-on' : ''} ${
                  at === path.length - 1 ? 'scr-tile-head' : ''
                } ${valid && at !== -1 ? 'scr-tile-good' : ''}`}
              >
                <span className="scr-letter">{letter}</span>
              </div>
            )
          })}

          {count !== null && (
            <div className="scr-count" key={String(count)}>
              <span className="display">{count === 'go' ? 'Go' : count}</span>
            </div>
          )}
        </div>

        <div className="scr-meter" aria-hidden="true">
          <span style={{ width: `${over ? 0 : (remaining / (endsAt - startsAt)) * 100}%` }} />
        </div>
      </div>
    </GameFrame>
  )
}
