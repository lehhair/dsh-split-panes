/** Test-only stand-in for the few ui-primitives exports the plugin imports (the real module's artwork pulls the whole icon set). */
import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { size?: string; className?: string | undefined }) {
  const { size: _size, children, ...rest } = props
  return <button {...rest}>{children}</button>
}

export function Tooltip(props: { label?: string; children?: ReactNode }) {
  return <>{props.children}</>
}

export function IconCloseFillRegular(_props: { size?: number }) {
  return <svg />
}
