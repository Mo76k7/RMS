// Simple pure JS Gregorian to Ethiopian date converter
export function toEthiopianDate(gregorianDate = new Date()) {
  const date = new Date(gregorianDate);
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();

  // Ethiopian month names in Amharic & English phonetics
  const ethMonthsAm = [
    'መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት',
    'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜ'
  ];
  const ethMonthsEn = [
    'Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yakatit',
    'Megabit', 'Miyazya', 'Ginbot', 'Sene', 'Hamle', 'Nehase', 'Pagume'
  ];

  // Conversion offset (approximated for standard reporting)
  let ethYear = year - 8;
  let ethMonth = 0;
  let ethDay = 0;

  // Basic day boundary calculation
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
  const newYearDay = isLeap ? 12 : 11;

  if (month === 9 && day >= newYearDay) {
    ethYear = year - 7;
    ethMonth = 1;
    ethDay = day - newYearDay + 1;
  } else if (month > 9) {
    ethYear = year - 7;
    // approximate standard offset
    ethMonth = month - 8;
    ethDay = day > 10 ? day - 10 : day + 20;
  } else {
    ethMonth = month + 4;
    ethDay = day > 10 ? day - 10 : day + 20;
  }

  return {
    year: ethYear,
    month: ethMonth,
    day: ethDay,
    formatted: (lang = 'en') => {
      const mName = lang === 'am' ? ethMonthsAm[ethMonth - 1] || 'መስከረም' : ethMonthsEn[ethMonth - 1] || 'Meskerem';
      return `${mName} ${ethDay}, ${ethYear} ዓ.ም`;
    }
  };
}
