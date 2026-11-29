// Face data counts as available only when the server holds a record of consent for it.
// Without one, check-in does not use the data.
export function faceStatus(person) {
  if (!person.hasFace) return { label: 'Not available', tone: '' }
  return person.faceConsentAt ? { label: 'Available', tone: 'success' } : { label: 'Needs consent', tone: 'warning' }
}
