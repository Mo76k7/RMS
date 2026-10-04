export function getBusinessDayRange(cutoffHourStr = "04:00") {
  const parts = String(cutoffHourStr || "04:00").split(':').map(Number);
  const cutoffH = isNaN(parts[0]) ? 4 : parts[0];
  const cutoffM = isNaN(parts[1]) ? 0 : parts[1];
  const now = new Date();
  
  // Determine the start of the current business day
  const start = new Date(now);
  if (now.getHours() < cutoffH || (now.getHours() === cutoffH && now.getMinutes() < cutoffM)) {
    // We are in the early morning before the reset cutoff, so the business day started yesterday
    start.setDate(start.getDate() - 1);
  }
  start.setHours(cutoffH, cutoffM, 0, 0);

  // The business day ends exactly 24 hours after it begins
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    businessDateLabel: start.toISOString().split('T')[0]
  };
}
