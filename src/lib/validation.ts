export const ALLOWED_EMAIL_DOMAINS = [
  '@mudayhub.edu',
  '@mudayhub.et',
  '@trustnil.edu',
  '@trustnil.local',
  '@student.trustnil.edu',
] as const

export const PORTAL_EMAIL_HINT =
  'Use a valid portal email ending with @mudayhub.et, @mudayhub.edu, or @trustnil.edu.'

const validEmailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Validates that an email has a well-formed local/domain shape and an approved institutional suffix. */
export function isPortalEmailValid(emailStr: string): boolean {
  const norm = emailStr.trim().toLowerCase()
  return (
    validEmailPattern.test(norm) &&
    ALLOWED_EMAIL_DOMAINS.some((domain) => norm.endsWith(domain))
  )
}
