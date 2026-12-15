// The waiver a party accepts before the tablet lets them in, and the small-print
// row on the launch screen that collects it. Placeholder copy: a venue's counsel
// owns the real text. Bump WAIVER_VERSION whenever that text changes — the
// version travels with the acceptance, so a receipt says *which* terms a table
// agreed to rather than just that they agreed to something.
export const WAIVER_VERSION = '2026-12-14'

const SECTIONS = [
  {
    head: 'What you are agreeing to',
    body: 'This tablet runs games, chat, and gift-sending between tables. Using it is optional. Tell a server if you would rather the table stayed off the floor.'
  },
  {
    head: 'Games played with real objects',
    body: 'Some games ask you to throw, stack, or slide real things at a real table. You take part at your own risk, you are responsible for your own balance and your own aim, and you agree not to throw anything at another guest or at staff.'
  },
  {
    head: 'Drinks and your tab',
    body: 'A gift or a wager sent from this tablet is a real order. It goes to the bar and onto this table’s tab as soon as you send it, and it cannot be taken back from here. Stakes you lose are still yours to pay.'
  },
  {
    head: 'What other people can see',
    body: 'Your table number, your messages, and the games you play are visible to the tables you play with and to venue staff. Do not send anything you would not want read aloud. Staff may end a game, clear a message, or turn this table off at any time.'
  },
  {
    head: 'Age and service',
    body: 'Alcohol is served only to guests of legal drinking age, and only at staff discretion. By sending a drink you confirm it is for someone who may lawfully be served it.'
  },
  {
    head: 'Information we keep',
    body: 'The tablet keeps the table number, the night’s activity, and anything typed into chat for the length of your visit and a short period after, so staff can settle a tab or look into a complaint. It does not ask for your name, your phone number, or your payment details.'
  },
  {
    head: 'Limits',
    body: 'To the fullest extent the law allows, the venue is not liable for indirect or incidental loss arising from use of this tablet. Nothing here limits liability that cannot lawfully be limited, including for injury caused by negligence.'
  }
]

export function WaiverSheet({ onClose, onAccept }) {
  return (
    <div className="anim-fade-in fixed inset-0 z-50 grid place-items-center bg-void/85 p-4 backdrop-blur-md">
      <div className="anim-sheet panel flex max-h-full w-full max-w-3xl flex-col overflow-hidden">
        <div className="shrink-0 px-6 pt-6">
          <div className="overline">Before you play</div>
          <div className="display text-3xl leading-none text-chalk">Terms &amp; Conditions</div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pt-5">
          {SECTIONS.map((section) => (
            <div key={section.head}>
              <h3 className="text-[0.82rem] font-bold text-chalk">{section.head}</h3>
              <p className="mt-1 text-[0.8rem] leading-relaxed text-dim">{section.body}</p>
            </div>
          ))}
          <p className="pt-1 text-[0.7rem] text-dim/70">Version {WAIVER_VERSION}</p>
        </div>

        <div className="mt-5 flex shrink-0 gap-3 border-t border-edge bg-black/25 px-6 py-5">
          <button type="button" className="btn btn-ghost h-14 flex-1" onClick={onClose}>
            Close
          </button>
          {onAccept ? (
            <button type="button" className="btn btn-primary h-14 flex-[2]" onClick={onAccept}>
              I agree
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

// The small print under the play button. The box starts empty on purpose — see
// the note in Launch — and the whole row is a tap target, since a 16px checkbox
// is not something a guest should have to aim at.
export function WaiverConsent({ accepted, onToggle, onOpen }) {
  return (
    <div className="flex max-w-2xl items-start gap-3 text-left">
      <button
        type="button"
        role="checkbox"
        aria-checked={accepted}
        onClick={onToggle}
        className="-m-2.5 flex shrink-0 p-2.5"
      >
        <span
          className={`grid h-6 w-6 place-items-center rounded-md border transition ${
            accepted ? 'border-gold bg-gold text-void' : 'border-edge bg-white/5 text-transparent'
          }`}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path
              d="M2.5 7.5l3 3 6-7"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>

      <p className="text-[0.74rem] leading-snug text-dim">
        <button type="button" onClick={onToggle} className="-my-1 py-1 text-left">
          I have read and agree to the
        </button>{' '}
        <button
          type="button"
          onClick={onOpen}
          className="-my-1 py-1 font-bold text-gold underline underline-offset-2"
        >
          terms and conditions
        </button>
        <span>, including the house rules for games played with real drinks.</span>
      </p>
    </div>
  )
}
