/** Next seven days, today through six days out, with the same demand as the API. */

const FEDERAL = {
  2026: ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-18', '2026-07-01', '2026-09-07', '2026-09-30', '2026-10-12', '2026-11-11', '2026-12-25', '2026-12-26'],
  2027: ['2027-01-01', '2027-03-26', '2027-03-29', '2027-05-24', '2027-07-01', '2027-09-06', '2027-09-30', '2027-10-11', '2027-11-11', '2027-12-25', '2027-12-27'],
};

const PROVINCIAL = {
  MB: { 2026: ['2026-02-16'], 2027: ['2027-02-15'] },
  ON: { 2026: ['2026-02-16'], 2027: ['2027-02-15'] },
  BC: { 2026: ['2026-02-16'], 2027: ['2027-02-15'] },
  AB: { 2026: ['2026-02-16'], 2027: ['2027-02-15'] },
  SK: { 2026: ['2026-02-16'], 2027: ['2027-02-15'] },
  QC: { 2026: ['2026-06-24'], 2027: ['2027-06-24'] },
};

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function ymd(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDays(key, days) {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day + days);
  return ymd(date);
}

function weekdayIndex(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day).getDay();
}

function statutory(year, province) {
  return new Set([...(FEDERAL[year] || []), ...(PROVINCIAL[province]?.[year] || [])]);
}

function weekendAround(key, holidays) {
  const day = weekdayIndex(key);
  if (day !== 0 && day !== 6) return false;
  const saturday = day === 6 ? key : addDays(key, -1);
  const friday = addDays(saturday, -1);
  const monday = addDays(saturday, 2);
  return holidays.has(friday) || holidays.has(saturday) || holidays.has(addDays(saturday, 1)) || holidays.has(monday);
}

export function demandFactor(key, province = 'MB') {
  const year = Number(key.slice(0, 4));
  const holidays = new Set([...statutory(year, province), ...statutory(year - 1, province), ...statutory(year + 1, province)]);
  if (holidays.has(key) || weekendAround(key, holidays)) return 1.12;
  const day = weekdayIndex(key);
  if (day === 0 || day === 5 || day === 6) return 1.08;
  return 1;
}

export function weekPrices({ rateBase, applyBelow, below, min, max, province = 'MB', now = new Date() }) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const key = ymd(date);
    const demand = demandFactor(key, province);
    const raw = (applyBelow ? rateBase * (1 - below / 100) : rateBase) * demand;
    const price = Math.round(Math.min(max, Math.max(min, raw)));
    return { label: DAY[date.getDay()], date: key, price };
  });
}
