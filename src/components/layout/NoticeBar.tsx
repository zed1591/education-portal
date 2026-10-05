import { BadgeCheck } from 'lucide-react'
import { usePortal } from '../../context/usePortal'

export function NoticeBar() {
  const { notice, isSignedIn } = usePortal()
  if (!notice || isSignedIn) return null

  return (
    <div className="notice-bar" role="status" aria-live="polite">
      <BadgeCheck size={18} />
      <span>{notice}</span>
    </div>
  )
}
