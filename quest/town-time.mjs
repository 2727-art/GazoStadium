export function townPeriodAt(timestamp = Date.now()) {
  const hourInJapan = (new Date(timestamp).getUTCHours() + 9) % 24;
  if (hourInJapan >= 5 && hourInJapan < 10) return 'morning';
  if (hourInJapan >= 10 && hourInJapan < 18) return 'day';
  return 'night';
}
