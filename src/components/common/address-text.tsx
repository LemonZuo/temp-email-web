import { cn } from '@/lib/utils'

const PART = 'inline-block max-w-full [overflow-wrap:anywhere]'

/**
 * An email address that wraps whole: first between the local part and the domain (after the `@`), inside a part only
 * when that part alone is longer than the line. Copying the text still gives the address unchanged.
 */
export function AddressText({ value, className }: { value: string; className?: string }) {
  const at = value.lastIndexOf('@')
  // `whitespace-normal`: table cells and menu items default to `nowrap`, which would turn wrapping off
  if (at <= 0) return <span className={cn('whitespace-normal [overflow-wrap:anywhere]', className)}>{value}</span>
  return (
    <span className={cn('whitespace-normal', className)}>
      <span className={PART}>{value.slice(0, at + 1)}</span>
      <span className={PART}>{value.slice(at + 1)}</span>
    </span>
  )
}
