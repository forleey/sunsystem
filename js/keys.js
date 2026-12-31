// Native keyboard codes are physical. Some embedded WebKit hosts report a
// character in both fields, including a literal space for the thrust key.
export function keyCode(event) {
  const raw = event.code && event.code !== 'Unidentified' ? event.code : event.key || '';
  if (/^[a-z]$/i.test(raw)) return 'Key' + raw.toUpperCase();
  if (/^[0-9]$/.test(raw)) return 'Digit' + raw;
  if (raw === ' ' || raw === 'Spacebar') return 'Space';
  if (raw === '`') return 'Backquote';
  if (raw === 'Esc') return 'Escape';
  if (raw === 'Shift') return 'ShiftLeft';
  return raw;
}
