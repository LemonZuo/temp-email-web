/**
 * Random mailbox names for admin creation (upstream `frontend/src/utils/admin-address-name.js`, #1303).
 * Letters only, a chosen length, optionally behind a custom prefix; admin names are capped at 30 characters.
 */

export const DEFAULT_ADDRESS_REGEX_SOURCE = '[^a-z0-9]'
export const DEFAULT_RANDOM_NAME_LENGTH = 5
export const MAX_ADMIN_NAME_LENGTH = 30

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'
const MAX_GENERATION_ATTEMPTS = 128

/** `addressRegex` matches the characters the site strips (a global regex, like `/[^a-z0-9]/g`). */
export const isValidAdminAddressName = (name: string, addressRegex: RegExp) =>
  name.length > 0 && name.length <= MAX_ADMIN_NAME_LENGTH && name.replace(addressRegex, '') === name

const letterIndex = (value: number, size: number) => Math.floor((value / 2 ** 32) * size)

/**
 * A random name of `length` letters that is valid after `prefix` and not in `usedNames`; '' when none was found
 * (the prefix and length exceed 30, or the site rules reject the letters).
 */
export function generateRandomAddressName(length: number, addressRegex: RegExp, prefix = '', usedNames?: Set<string>): string {
  if (!Number.isInteger(length) || length < 1 || prefix.length + length > MAX_ADMIN_NAME_LENGTH) return ''

  const isAvailable = (name: string) => !usedNames?.has(name) && isValidAdminAddressName(prefix + name, addressRegex)
  if (length === 1) {
    const available = Array.from(LETTERS).filter(isAvailable)
    if (!available.length) return ''
    const [value] = crypto.getRandomValues(new Uint32Array(1))
    return available[letterIndex(value, available.length)]
  }

  // Prefer letters that survive the filter together, while still sampling the full
  // alphabet for rules that behave differently depending on the whole name.
  const preferred = LETTERS.replace(addressRegex, '') || LETTERS
  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt++) {
    const alphabet = attempt % 2 === 0 ? preferred : LETTERS
    const values = crypto.getRandomValues(new Uint32Array(length))
    const name = Array.from(values, (value) => alphabet[letterIndex(value, alphabet.length)]).join('')
    if (isAvailable(name)) return name
  }
  return ''
}
