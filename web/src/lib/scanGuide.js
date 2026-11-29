// What the all-in-one check-in screen shows, from the methods the admin switched on and what
// the camera is doing. The order is fixed: face by itself, then card, and manual entry last.
// camera is 'scanning', 'turn-left' or 'turn-right' (partly sure), 'failed' (not
// recognised), 'unavailable' or 'no-faces'.
//   show:   'camera', 'card' or 'form' (the manual entry form straight away)
//   manual: 'button' when manual entry is the next thing to try, 'link' while it is not
//           needed yet, or null when it is switched off
export function scanGuide({ face, card, manual }, camera) {
  const tap = 'Tap your card on the reader.'
  const other = (withManual, without) => (card ? tap : manual ? withManual : without)
  const link = manual ? 'link' : null
  const button = manual ? 'button' : null
  const onlyOthers = (title, extra) => (card
    ? { show: 'card', warning: false, title: 'Tap your card on the reader', hint: extra, manual: link, retry: false }
    : { show: 'form', warning: false, title: 'Manual entry', hint: extra, manual: null, retry: false })

  if (!face) return onlyOthers('', 'Hold it to the reader to check in or out.')
  if (camera === 'no-faces') {
    return card || manual
      ? onlyOthers('', 'Nobody on this screen has face check-in set up yet.')
      : { show: 'card', warning: true, title: 'Face is not set up for anyone here', hint: 'Ask an admin for help.', manual: null, retry: false }
  }
  if (camera === 'failed') {
    return { show: 'camera', warning: true, title: 'Face not recognised', hint: other('Look at the camera again, or use manual entry.', 'Look at the camera again.'), manual: button, retry: true }
  }
  if (camera === 'turn-left' || camera === 'turn-right') {
    return {
      show: 'camera', warning: false, title: camera === 'turn-left' ? 'Turn your head left' : 'Now turn your head right',
      hint: 'Almost there. Turn slowly to the side and keep your face in view.', manual: link, retry: false,
    }
  }
  if (camera === 'unavailable') {
    return { show: 'camera', warning: true, title: 'The camera is not available', hint: other('Use manual entry.', 'Ask an admin for help.'), manual: button, retry: false }
  }
  return {
    show: 'camera', warning: false, title: 'Look at the camera',
    hint: card ? 'It checks you in by itself. You can also tap your card on the reader at any time.' : 'It checks you in by itself.',
    manual: link, retry: false,
  }
}
