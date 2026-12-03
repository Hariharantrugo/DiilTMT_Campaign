export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTH_ALIASES = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export function formatDueDay(day, month) {
  if (!day || !month) return '';
  return `${Number(day)} ${MONTHS[Number(month) - 1]}`;
}

/** Table label: day and short month on one line, e.g. "10 Dec". */
export function displayDueDay(value) {
  const parsed = parseDueDay(value);
  if (!parsed.day || !parsed.month) return null;
  return {
    day: String(Number(parsed.day)),
    month: SHORT_MONTHS[Number(parsed.month) - 1] || '',
  };
}

export function parseDueDay(value) {
  if (!value || typeof value !== 'string') {
    return { day: '', month: '' };
  }

  const cleaned = value.trim().replace(/[-_/]/g, ' ').replace(/\s+/g, ' ');
  const match = cleaned.match(/^(\d{1,2})(?:st|nd|rd|th)?\s*([A-Za-z]+)$/i);
  if (!match) {
    return { day: '', month: '' };
  }

  const day = Number(match[1]);
  const month = MONTH_ALIASES[match[2].toLowerCase()];
  if (!day || day < 1 || day > 31 || !month) {
    return { day: '', month: '' };
  }

  return { day: String(day), month: String(month) };
}
