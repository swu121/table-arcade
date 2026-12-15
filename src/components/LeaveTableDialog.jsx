import { pad } from '../lib/format.js'

// The guest's way off the tablet. Deliberately plainer than the staff's
// ClearTableDialog: a party leaving does not need their tab itemised back at
// them, they need to know what going means and that the bar still gets paid.
export function LeaveTableDialog({ number, onCancel, onConfirm }) {
  return (
    <div className="anim-fade-in fixed inset-0 z-50 grid place-items-center bg-void/85 p-4 backdrop-blur-md">
      <div className="anim-sheet panel flex w-full max-w-lg flex-col overflow-hidden">
        <div className="px-6 pt-6">
          <div className="overline">Leaving</div>
          <div className="display text-4xl leading-none">
            <span className="text-dim">Table</span> <span className="gold-text">{pad(number)}</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-dim">
            This ends the night for this table. Your messages, games and activity are cleared so whoever
            sits down next starts fresh — it cannot be undone.
          </p>
          <p className="mt-2 text-sm leading-relaxed text-dim">
            Anything already sent to the bar stays on the tab. The tablet keeps table{' '}
            <span className="tnum font-bold text-chalk">{pad(number)}</span>.
          </p>
        </div>

        <div className="mt-6 flex gap-3 border-t border-edge bg-black/25 px-6 py-5">
          <button type="button" className="btn btn-ghost h-14 flex-[2]" onClick={onCancel}>
            Stay
          </button>
          <button type="button" className="btn btn-danger h-14 flex-1" onClick={onConfirm}>
            Leave
          </button>
        </div>
      </div>
    </div>
  )
}
