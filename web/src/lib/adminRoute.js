// Admin panels are addressed as /admin/{screen}/{panel}, such as /admin/staff/attendance.
// The Institution page covers every screen, so it is /admin/institution.
// Keep this in step with adminPage in server/internal/httpapi/server.go.

const PANELS = ['today', 'attendance', 'report', 'data', 'settings', 'screens']
// Short addresses from before screens were part of the address.
const SHORT = ['attendance', 'report', 'data', 'settings', 'screens', 'institution']
// Report was called Analytics, and Data was People; addresses with the old names still work.
const RENAMED = new Map([['analytics', 'report'], ['people', 'data']])
const current = (panel) => RENAMED.get(panel) ?? panel

// slugs gives every screen an address name. The older screen keeps the plain one.
function slugs(groups) {
  const bySlug = new Map()
  for (const group of [...groups].sort((a, b) => a.id - b.id)) {
    let slug = group.name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || `screen-${group.id}`
    while (bySlug.has(slug)) slug += `-${group.id}`
    bySlug.set(slug, group)
  }
  return bySlug
}

export function screenSlug(group, groups) {
  return [...slugs(groups)].find(([, g]) => g.id === group.id)[0]
}

// parseAdminPath returns { screen, panel }, or null when the address is not an admin page.
// screen is null when the address does not name one.
export function parseAdminPath(path) {
  if (path === '/admin') return { screen: null, panel: 'today' }
  if (!path.startsWith('/admin/')) return null
  const parts = path.slice('/admin/'.length).split('/')
  if (parts.length === 1) return SHORT.includes(current(parts[0])) ? { screen: null, panel: current(parts[0]) } : null
  if (parts.length !== 2 || !parts[0] || !PANELS.includes(current(parts[1]))) return null
  try {
    return { screen: decodeURIComponent(parts[0]), panel: current(parts[1]) }
  } catch {
    return null
  }
}

export function adminPath(slug, panel) {
  return panel === 'institution' ? '/admin/institution' : `/admin/${encodeURIComponent(slug)}/${panel}`
}

// findScreen picks the screen an address means, out of those this admin may manage. When
// the name matches none (for example just after a rename), the last one used stays.
export function findScreen(groups, slug, rememberedId) {
  return slugs(groups).get(slug) ?? groups.find((g) => g.id === rememberedId) ?? groups[0]
}
