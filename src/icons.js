const shapes = {
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6"/>',
  micOff:
    '<path d="M9 5a3 3 0 0 1 6 0v5m0 4a3 3 0 0 1-6-2V8M5 10v2a7 7 0 0 0 12 5m2-4v-3M12 19v3m-3 0h6M3 3l18 18"/>',
  rules:
    '<path d="M12 6q-4-3-10-1v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14M5 9q2-.6 4 0m-4 4q2-.6 4 0m6-4q2-.6 4 0m-4 4q2-.6 4 0"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
  silent: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
  settings:
    '<path d="m10 2-.7 2.6-2.1 1.2-2.6-.6-2.1 3.6 1.9 2v2.4l-1.9 2 2.1 3.6 2.6-.6 2.1 1.2L10 22h4l.7-2.6 2.1-1.2 2.6.6 2.1-3.6-1.9-2v-2.4l1.9-2-2.1-3.6-2.6.6-2.1-1.2L14 2Z"/><circle cx="12" cy="12" r="3.5"/>',
  expand: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  shrink: '<path d="M8 3v5H3m13-5v5h5M3 16h5v5m13-5h-5v5"/>',
  look: '<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3.7"/>',
  fold: '<path d="M4 4l16 16M4 20 20 4"/>',
  call: '<path d="M3 11v4c0 4 16 4 16 0v-4M3 15v4c0 4 16 4 16 0v-4M6 5v3m15-3v4q0 1.4-2 2"/><ellipse cx="13.5" cy="5" rx="7.5" ry="3"/><ellipse cx="11" cy="11" rx="8" ry="3"/>',
  raise: '<path d="M4 12h16M12 4v16"/>',
  duel: '<path d="M4 3h3l14 16-2 2L3 6V3Zm8 7 5-6 4-1-.5 4-6 6m-3 3-7 5-1-1 5-7M3 14l7 7m11-7-7 7"/>',
  history: '<path d="M3 9a9.5 9.5 0 1 1 0 6M3 4v5h5m4-2v6l4 2"/>',
  next: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  close: '<path d="M5 5l14 14M5 19 19 5"/>',
  back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  people: '<circle cx="10" cy="8" r="4"/><path d="M2 21a8 8 0 0 1 16 0m-2-17a4 4 0 0 1 0 8m2 2q4 1 4 7"/>',
}
export const icon = (name) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  shapes[name] +
  '</svg>'
