export function audience(value) {
  if (!/^(0|[1-9][0-9]{0,2})$/.test(value) || Number(value)>120) return null;
  return Number(value)<18 ? 'family' : 'standard';
}

export function readShelf(raw) {
  const entries = JSON.parse(raw ?? '[]');
  if (!Array.isArray(entries) || !entries.every(item =>
    typeof item?.title === 'string' && typeof item.read === 'boolean')) throw Error('Invalid shelf');
  return entries;
}
