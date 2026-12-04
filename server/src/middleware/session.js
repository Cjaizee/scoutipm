import { createHmac } from 'node:crypto'

export function sessionVersion(passwordHash) {
  return createHmac('sha256', process.env.JWT_SECRET)
    .update('session:' + passwordHash)
    .digest('base64url')
}
