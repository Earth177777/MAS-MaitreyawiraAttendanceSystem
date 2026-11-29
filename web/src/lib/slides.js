// What an idle check-in screen shows beside the scanner.

// The built-in banners, for a screen with no uploaded banners of its own.
export const DEFAULT_SLIDES = [
  {
    id: 'mps',
    kicker: 'MPS · Maitreyawira point system',
    title: 'Every point counts.',
    text: 'Join in. Visit the point system today.',
    address: 'mps.maitreyawira.com',
  },
  {
    id: 'mitc',
    light: true, // a pale background
    logo: '/mitc-icon.png',
    kicker: 'MITC',
    title: 'Maitreyawira Innovation Technology Club',
    text: 'Ideas become real here. Our club made this attendance system.',
  },
  { id: 'test', title: 'TEST BANNER' },
]

// slidesFor takes the ids of the screen's uploaded banners (undefined until the screen's
// settings arrive) and the pictures downloaded so far. Uploads replace the built-in banners.
export function slidesFor(uploadedIds, images) {
  if (!uploadedIds) return []
  if (uploadedIds.length === 0) return DEFAULT_SLIDES
  return images.map((src) => ({ id: src, src }))
}
