import { Questions } from './Questions'
import { Sheet } from './Share'

/** 質問・アイデア over any page, opened from the header. */
export function AskSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="質問・アイデア" onClose={onClose}>
      <Questions from="header" />
    </Sheet>
  )
}
