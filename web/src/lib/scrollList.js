// The behaviour of lists that show a few rows and are scrolled for the rest.

// boxHeight is the height that shows exactly `rows` rows, given where each row ends.
// null means everything fits, so the list needs no limit.
export function boxHeight(rowBottoms, rows) {
  return rowBottoms.length > rows ? rowBottoms[rows - 1] : null
}

export function nearEnd(scrollTop, viewHeight, fullHeight, margin = 80) {
  return scrollTop + viewHeight >= fullHeight - margin
}

// listNote tells people there is more than they can see.
export function listNote(loaded, total, rows) {
  if (total <= rows) return null
  return loaded < total ? `${loaded} of ${total} loaded. Scroll down for more.` : `${total} in total. Scroll down to see more.`
}

// nextWanted is how many rows to ask the server for when the end comes close. It grows only
// after the last request has been answered, so one scroll does not ask many times over.
export function nextWanted(wanted, loaded, total, step) {
  return loaded >= wanted && loaded < total ? wanted + step : wanted
}
