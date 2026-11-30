export function townPeriodAt(timestamp = Date.now()) {
  const hourInJapan = (new Date(timestamp).getUTCHours() + 9) % 24;
  if (hourInJapan >= 5 && hourInJapan < 10) return 'morning';
  if (hourInJapan >= 10 && hourInJapan < 18) return 'day';
  return 'night';
}

export function townSeasonAt(timestamp = Date.now()) {
  const month = new Date(timestamp + 9 * 60 * 60 * 1000).getUTCMonth() + 1;
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  if (month >= 9 && month <= 11) return 'autumn';
  return 'winter';
}
