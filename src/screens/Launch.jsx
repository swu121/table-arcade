import { useState } from 'react'
import { Mark } from '../components/Logo.jsx'
import { pad } from '../lib/format.js'
import { useHold } from '../lib/hold.js'
import { WaiverConsent, WaiverSheet, WAIVER_VERSION } from './Waiver.jsx'

// What a table looks at between parties. One target, the size of the screen, so
// nobody has to work out what this tablet is for. The number is the other half
// of the job: a guest should be able to read it out to a server across the room.
export function Launch({ self, onSignIn, onSetup }) {
  const hold = useHold(onSetup)
  // Unchecked on purpose, and deliberately not remembered between parties: this
  // screen is what a tablet shows once a table clears, so the next party has to
  // agree for itself. A box that arrives already ticked records nothing a guest
  // actually did, which is the one version of this worth having a lawyer read.
  const [accepted, setAccepted] = useState(false)
  const [showWaiver, setShowWaiver] = useState(false)

  return (
    <div className="relative z-10 flex h-full flex-col items-center justify-center gap-6 px-6 py-8">
      <div className="anim-fade-up flex flex-col items-center gap-3">
        <Mark size={44} />
        <h1 className="display text-center text-[clamp(1.6rem,5vw,2.2rem)] leading-none">
          <span className="text-chalk">Table</span> <span className="gold-text">Arcade</span>
        </h1>
      </div>

      <div className="anim-fade-up flex flex-col items-center" style={{ animationDelay: '80ms' }} {...hold}>
        <span className="overline">{self ? 'You are at table' : 'This tablet has no table'}</span>
        <span
          className={`display tnum mt-1 text-[clamp(7rem,26vw,13rem)] leading-[0.85] ${
            self ? 'gold-text' : 'text-edge'
          }`}
        >
          {self ? pad(self.number) : '00'}
        </span>
      </div>

      {self ? (
        <>
          {/* The fade lives on the wrapper, not the button: `anim-fade-up` fills
              forwards, and an animated opacity outranks `.btn:disabled`'s — on
              the button itself a disabled Tap to play stays fully lit. */}
          <div className="anim-fade-up w-full max-w-2xl" style={{ animationDelay: '160ms' }}>
            <button
              type="button"
              onClick={() => onSignIn(WAIVER_VERSION)}
              disabled={!accepted}
              className="btn btn-primary w-full flex-col gap-2 px-8 py-8 text-center"
            >
              <span className="display text-[clamp(1.6rem,4.6vw,2.4rem)] leading-none">Tap to play</span>
              <span className="text-sm font-semibold opacity-80">games, chat, and send gifts</span>
            </button>
          </div>

          <div className="anim-fade-up" style={{ animationDelay: '220ms' }}>
            <WaiverConsent
              accepted={accepted}
              onToggle={() => setAccepted((on) => !on)}
              onOpen={() => setShowWaiver(true)}
            />
          </div>
        </>
      ) : (
        <p className="anim-fade-up max-w-md text-center text-sm text-dim" style={{ animationDelay: '160ms' }}>
          Ask a server to set this tablet up.
        </p>
      )}

      <p className="text-center text-[0.7rem] text-dim/70">
        {self
          ? "Until you tap, the rest of the floor can't see or reach this table."
          : 'Staff: press and hold the number to assign one.'}
      </p>

      {showWaiver ? (
        <WaiverSheet
          onClose={() => setShowWaiver(false)}
          onAccept={() => {
            setAccepted(true)
            setShowWaiver(false)
          }}
        />
      ) : null}
    </div>
  )
}
