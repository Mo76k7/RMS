export function getBusinessDayRange(cutoffTime = '04:00') {
  // Convert current UTC time to East Africa Time (UTC+3)
  const nowUtc = new Date();
  const eatTime = new Date(nowUtc.getTime() + (3 * 60 + nowUtc.getTimezoneOffset()) * 60000);
  
  const [ch, cm] = cutoffTime.split(':').map(Number);
  const cutoffToday = new Date(eatTime);
  cutoffToday.setHours(ch, cm, 0, 0);

  let start = new Date(cutoffToday);
  if (eatTime < cutoffToday) {
    start.setDate(start.getDate() - 1);
  }

  let end = new Date(start);
  end.setDate(end.getDate() + 1);

  // Convert back to ISO string relative to true UTC
  const offsetDiff = (3 * 60 + nowUtc.getTimezoneOffset()) * 60000;
  
  return {
    startIso: new Date(start.getTime() - offsetDiff).toISOString(),
    endIso: new Date(end.getTime() - offsetDiff).toISOString(),
    businessDateLabel: new Date(start.getTime() - offsetDiff).toISOString().split('T')[0]
  };
}
