export function timeAgo(dateString, lang = 'en') {
  if (!dateString) return '';
  const now = new Date();
  const past = new Date(dateString);
  const diffSec = Math.max(0, Math.floor((now - past) / 1000));

  if (diffSec < 60) {
    return lang === 'am' ? 'አሁን' : `${diffSec}s ago`;
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return lang === 'am' ? `ከ ${diffMin} ደቂቃ በፊት` : `${diffMin}m ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  return lang === 'am' ? `ከ ${diffHr} ሰዓት በፊት` : `${diffHr}h ago`;
}
