/** 14 calendar cells that include the trip's real day numbers. Position is the cell index, not the day. */
export function sceneCalendarCells(days) {
  const nums = (Array.isArray(days) ? days : [])
    .map((day) => Number(day))
    .filter((day) => day >= 1 && day <= 31);
  const min = nums.length ? Math.min(...nums) : 1;
  const max = nums.length ? Math.max(...nums) : 14;
  let start = 1;
  if (max > 14) start = Math.max(1, Math.min(min, 31 - 13));
  if (max > start + 13) start = Math.max(1, max - 13);
  return Array.from({ length: 14 }, (_, index) => {
    const day = start + index;
    return day <= 31 ? day : '';
  });
}
