import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, Line, Pattern, Polygon, Rect } from 'react-native-svg';
import { fonts, palette, useThemeColors } from '../../constants/theme';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const TRIP_SHADES = [palette.teal, palette.deepTeal];
const SPLIT_ANGLE = 112;

/**
 * Host month. `size="full"` is the calendar screen (62pt cells).
 * `size="small"` is the read-only month on step 6 (30pt cells).
 *
 * `trips` are inclusive YYYY-MM-DD ranges. A day that ends one trip and
 * starts the next is drawn as a same-day split. `blocked` dates hatch.
 * Open days on the full calendar show `prices[date]`.
 */
export default function MonthCalendar({
  month = '2026-12',
  trips = [],
  blocked = [],
  prices = {},
  today,
  size = 'full',
  onDayPress,
}) {
  const colors = useThemeColors();
  const [yearText, monthText] = month.split('-');
  const year = Number(yearText);
  const monthIndex = Number(monthText) - 1;
  const count = new Date(year, monthIndex + 1, 0).getDate();
  const lead = new Date(year, monthIndex, 1).getDay();
  const cells = [];
  for (let i = 0; i < lead; i += 1) cells.push(null);
  for (let day = 1; day <= count; day += 1) {
    cells.push(dateKey(year, monthIndex, day));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const shaded = shadeTrips(trips);
  const full = size === 'full';
  const cellHeight = full ? 62 : 30;

  return (
    <View style={styles.wrap}>
      <View style={styles.weekdays}>
        {WEEKDAYS.map((label, index) => (
          <Text key={`${label}-${index}`} style={[styles.weekday, { color: colors.textTertiary }]}>
            {label}
          </Text>
        ))}
      </View>
      {weeks.map((week, weekIndex) => (
        <View key={weekIndex} style={[styles.week, { height: cellHeight }]}>
          {week.map((date, col) => (
            <DayCell
              key={date || `empty-${weekIndex}-${col}`}
              date={date}
              colors={colors}
              full={full}
              past={Boolean(date && today && date < today)}
              blocked={Boolean(date && blocked.includes(date))}
              price={date ? prices[date] : undefined}
              split={date ? splitOn(date, shaded) : null}
              onPress={date && onDayPress ? () => onDayPress(date) : undefined}
            />
          ))}
          <WeekBars week={week} trips={shaded} full={full} />
        </View>
      ))}
    </View>
  );
}

function DayCell({ date, colors, full, past, blocked, price, split, onPress }) {
  if (!date) return <View style={styles.cell} />;
  const day = Number(date.slice(-2));
  const faded = past ? styles.faded : null;

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={date}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.cell, styles.cellClip, faded, split ? { backgroundColor: colors.surface } : null]}
    >
      {split ? <SplitFill left={split.returning} right={split.next} /> : null}
      {blocked && !split ? <HatchFill id={`hatch-${date}`} /> : null}
      <View
        style={[
          styles.cellFace,
          !split && !blocked ? { borderColor: colors.separator, backgroundColor: colors.surface } : null,
          blocked && !split ? styles.blockedFace : null,
        ]}
      >
        <Text
          style={[
            styles.number,
            { color: split || blocked ? palette.nightRoad : colors.text },
            blocked ? styles.struck : null,
            !full && styles.numberSmall,
          ]}
        >
          {day}
        </Text>
        {full && !split && !blocked && price != null ? (
          <Text style={[styles.price, { color: colors.textSecondary }]}>{`$${price}`}</Text>
        ) : null}
        {full && blocked && !split ? (
          <Text style={[styles.blockedLabel, { color: colors.textSecondary }]}>Blocked</Text>
        ) : null}
        {split ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>2</Text>
          </View>
        ) : null}
        {full && split ? (
          <Text style={styles.splitName} numberOfLines={1}>{split.nextName}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function WeekBars({ week, trips, full }) {
  const bars = [];
  trips.forEach((trip) => {
    let start = -1;
    week.forEach((date, col) => {
      const on = date && date >= trip.start && date <= trip.end && !isSplitDay(date, trips);
      if (on && start < 0) start = col;
      const endOfRun = start >= 0 && (!on || col === 6);
      if (endOfRun) {
        const end = on && col === 6 ? 6 : col - 1;
        if (end >= start) {
          const roundLeft = start === 0 || week[start] === trip.start;
          const roundRight = end === 6 || week[end] === trip.end;
          const showName = week[start] === trip.start;
          bars.push({
            key: `${trip.id}-${start}`,
            start,
            span: end - start + 1,
            color: TRIP_SHADES[trip.shade % TRIP_SHADES.length],
            roundLeft,
            roundRight,
            name: showName ? trip.guestFirstName : '',
          });
        }
        start = on && col !== end ? col : -1;
      }
    });
  });
  if (!bars.length) return null;
  const top = full ? 30 : 16;
  const height = full ? 22 : 10;

  return (
    <View style={styles.bars} pointerEvents="none">
      {bars.map((bar) => (
        <View
          key={bar.key}
          style={[
            styles.bar,
            {
              left: `${(bar.start / 7) * 100}%`,
              width: `${(bar.span / 7) * 100}%`,
              top,
              height,
              backgroundColor: bar.color,
              borderTopLeftRadius: bar.roundLeft ? 8 : 0,
              borderBottomLeftRadius: bar.roundLeft ? 8 : 0,
              borderTopRightRadius: bar.roundRight ? 8 : 0,
              borderBottomRightRadius: bar.roundRight ? 8 : 0,
            },
          ]}
        >
          {full && bar.name ? (
            <Text style={styles.barName} numberOfLines={1}>{bar.name}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function HatchFill({ id }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <Pattern id={id} patternUnits="userSpaceOnUse" width="6" height="6">
          <Line x1="0" y1="6" x2="6" y2="0" stroke="#C9D3D4" strokeWidth="1.4" />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

function SplitFill({ left, right }) {
  const width = 48;
  const height = 62;
  const leftPoly = halfPlane(width, height, SPLIT_ANGLE, 2.5, -1);
  const rightPoly = halfPlane(width, height, SPLIT_ANGLE, 2.5, 1);
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <Polygon points={leftPoly} fill={left} />
      <Polygon points={rightPoly} fill={right} />
    </Svg>
  );
}

function halfPlane(width, height, angleDeg, gap, sign) {
  const rad = (angleDeg * Math.PI) / 180;
  const nx = -Math.sin(rad);
  const ny = Math.cos(rad);
  const ox = width / 2 + nx * gap * sign;
  const oy = height / 2 + ny * gap * sign;
  const f = (x, y) => ((x - ox) * nx + (y - oy) * ny) * sign;
  const poly = [[0, 0], [width, 0], [width, height], [0, height]];
  const out = [];
  for (let i = 0; i < poly.length; i += 1) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const curIn = f(cur[0], cur[1]) >= 0;
    const prevIn = f(prev[0], prev[1]) >= 0;
    if (curIn) {
      if (!prevIn) out.push(cross(prev, cur, f));
      out.push(cur);
    } else if (prevIn) {
      out.push(cross(prev, cur, f));
    }
  }
  return out.map((point) => point.join(',')).join(' ');
}

function cross(p, q, f) {
  const fp = f(p[0], p[1]);
  const fq = f(q[0], q[1]);
  const t = fp / (fp - fq || 1);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
}

function shadeTrips(trips) {
  return [...trips]
    .sort((a, b) => (a.start < b.start ? -1 : 1))
    .map((trip, index) => ({ ...trip, shade: index % 2 }));
}

function splitOn(date, trips) {
  const returning = trips.find((trip) => trip.end === date);
  const next = trips.find((trip) => trip.start === date && trip !== returning);
  if (!returning || !next) return null;
  return {
    returning: TRIP_SHADES[returning.shade % TRIP_SHADES.length],
    next: TRIP_SHADES[next.shade % TRIP_SHADES.length],
    nextName: next.guestFirstName,
  };
}

function isSplitDay(date, trips) {
  return Boolean(splitOn(date, trips));
}

function dateKey(year, monthIndex, day) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  wrap: {
    gap: 4,
  },
  weekdays: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.heavy,
    fontSize: 11,
  },
  week: {
    flexDirection: 'row',
    position: 'relative',
  },
  cell: {
    flex: 1,
    margin: 1,
  },
  cellClip: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  faded: {
    opacity: 0.4,
  },
  cellFace: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 4,
    overflow: 'hidden',
  },
  blockedFace: {
    backgroundColor: 'transparent',
  },
  number: {
    fontFamily: fonts.heavy,
    fontSize: 13,
  },
  numberSmall: {
    fontSize: 11,
  },
  struck: {
    textDecorationLine: 'line-through',
  },
  price: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    marginTop: 1,
  },
  blockedLabel: {
    fontFamily: fonts.heavy,
    fontSize: 9,
    marginTop: 1,
  },
  badge: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: palette.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: fonts.heavy,
    fontSize: 10,
    color: palette.nightRoad,
  },
  splitName: {
    position: 'absolute',
    left: 2,
    right: 2,
    bottom: 3,
    textAlign: 'center',
    fontFamily: fonts.heavy,
    fontSize: 9,
    color: palette.white,
  },
  bars: {
    ...StyleSheet.absoluteFillObject,
  },
  bar: {
    position: 'absolute',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  barName: {
    fontFamily: fonts.heavy,
    fontSize: 11,
    color: palette.white,
  },
});
