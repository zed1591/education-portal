const temporaryPasswordAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'

export const passwordRequirements = [
  { id: 'length', label: 'At least 12 characters', test: (value: string) => [...value].length >= 12 },
  { id: 'uppercase', label: 'One uppercase letter', test: (value: string) => /[A-Z]/.test(value) },
  { id: 'lowercase', label: 'One lowercase letter', test: (value: string) => /[a-z]/.test(value) },
  { id: 'number', label: 'One number', test: (value: string) => /\d/.test(value) },
  { id: 'symbol', label: 'One symbol', test: (value: string) => /[^A-Za-z0-9\s]/.test(value) },
] as const

export function isStrongPassword(value: string) {
  return passwordRequirements.every((requirement) => requirement.test(value))
}

export function generateTemporaryPassword() {
  const random = new Uint8Array(18)
  globalThis.crypto.getRandomValues(random)
  const middle = Array.from(random, (byte) => temporaryPasswordAlphabet[byte % temporaryPasswordAlphabet.length]).join('')
  return `A${middle}z9#`
}
