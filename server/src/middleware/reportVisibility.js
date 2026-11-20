// Shared by report lists, direct reads, dashboard totals and field counts.
export function reportVisibilityWhere(user) {
  return user.role === 'ADMIN' ? {} : { scout: { is: { role: 'USER' } } }
}

export function privateResponse(_req, res, next) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.vary('Authorization')
  next()
}
