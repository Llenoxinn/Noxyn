import type { ReactNode } from 'react'

/** The prototype's setRow(): a name and a line on the left, the control on the right. */
export function SettingRow({ label, sub, children }: { label: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="srow">
      <span>
        <b>{label}</b>
        {sub && <small>{sub}</small>}
      </span>
      <div>{children}</div>
    </div>
  )
}
