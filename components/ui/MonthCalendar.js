import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, Line, LinearGradient, Pattern, Rect, Stop } from 'react-native-svg';
import { fonts, palette, useThemeColors } from '../../constants/theme';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
// Second trip in the Section 4 sample is #1F6F68. deepTeal (#2B7A78) is a different token.
const SECOND_LIGHT = '#1F6F68';
const SECOND_DARK = '#7FD3CC';

function tripPaint(shade, night) {
  if (shade % 2 === 0) return { fill: palette.teal, ink: palette.white };
  if (night) return { fill: SECOND_DARK, ink: palette.nightRoad };
  return { fill: SECOND_LIGHT, ink: palette.white };
}
const JOIN = -2;
const GAP = 1;
const RADIUS = 14;

/**
 * Host month. `size="full"` is the calendar screen (62pt cells).
 * `size="small"` is the read-only month on step 6 (30pt cells).
 *
 * `trips` are inclusive YYYY-MM-DD ranges. A day that ends one trip and
 * starts the next is a same-day split. `blocked` dates hatch.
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
  const lead = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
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
  const night = colors.background === palette.nightRoad;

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
              col={col}
              colors={colors}
              night={night}
              full={full}
              past={Boolean(date && today && date < today)}
              blocked={Boolean(date && blocked.includes(date))}
              price={date ? prices[date] : undefined}
              trip={date ? solidTrip(date, shaded) : null}
              split={date ? splitOn(date, shaded, night) : null}
              joinLeft={date ? joins(date, col, shaded, -1) : false}
              joinRight={date ? joins(date, col, shaded, 1) : false}
              onPress={date && onDayPress ? () => onDayPress(date) : undefined}
            />
          ))}
          {full ? <SplitNames week={week} trips={shaded} night={night} /> : null}
        </View>
      ))}
    </View>
  );
}

function dayAccessibilityLabel(date, { blocked, price, trip, split, past }) {
  const [year, month, day] = date.split('-').map(Number);
  const when = new Date(year, month - 1, day);
  const weekday = when.toLocaleDateString('en-CA', { weekday: 'long' });
  const monthLong = when.toLocaleDateString('en-CA', { month: 'long' });
  const head = `${weekday}, ${monthLong} ${day}`;
  if (past) return `${head}, past`;
  if (split) {
    const names = [split.returningName, split.nextName].filter(Boolean).join(' and ');
    return names ? `${head}, booked by ${names}` : `${head}, booked`;
  }
  if (trip) {
    const name = trip.guestFirstName || 'a guest';
    return `${head}, booked by ${name}`;
  }
  if (blocked) return `${head}, blocked`;
  if (price != null) return `${head}, $${price}, open`;
  return `${head}, open`;
}

function DayCell({
  date,
  col,
  colors,
  night,
  full,
  past,
  blocked,
  price,
  trip,
  split,
  joinLeft,
  joinRight,
  onPress,
}) {
  if (!date) return <View style={styles.cell} />;
  const day = Number(date.slice(-2));
  const booked = Boolean(trip) && !split;
  const roundLeft = split ? col === 0 : booked ? (col === 0 || date === trip.start) : true;
  const roundRight = split ? col === 6 : booked ? (col === 6 || date === trip.end) : true;
  const showName = full && booked && date === trip.start;
  const paint = booked ? tripPaint(trip.shade, night) : null;

  const cellHeight = full ? 62 : 30;
  const face = {
    height: cellHeight,
    borderTopLeftRadius: roundLeft ? RADIUS : 0,
    borderBottomLeftRadius: roundLeft ? RADIUS : 0,
    borderTopRightRadius: roundRight ? RADIUS : 0,
    borderBottomRightRadius: roundRight ? RADIUS : 0,
    backgroundColor: paint?.fill || (blocked ? colors.surface2 : colors.surface),
    borderWidth: booked || split ? 0 : 1,
    borderColor: colors.separator,
  };

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={dayAccessibilityLabel(date, { blocked, price, trip, split, past })}
      disabled={!onPress}
      onPress={onPress}
      style={[
        styles.cell,
        past ? styles.faded : null,
        {
          zIndex: col,
          height: cellHeight,
          marginLeft: joinLeft ? JOIN : GAP,
          marginRight: joinRight ? JOIN : GAP,
        },
      ]}
    >
      <View style={[styles.face, face]}>
      {split ? (
        <SplitFill
          id={`split-${date}`}
          left={split.returning}
          right={split.next}
        />
      ) : null}
      {blocked && !split && !booked ? <HatchFill id={`hatch-${date}`} night={night} /> : null}
      <Text
        style={[
          styles.number,
          split ? styles.splitNumber : null,
          { color: paint ? paint.ink : split ? split.returningInk : blocked ? colors.textSecondary : colors.text },
          blocked && !split && !booked ? styles.struck : null,
          !full && styles.numberSmall,
          !full && !split && styles.numberCentered,
        ]}
      >
        {day}
      </Text>
      {full && !split && !booked && !blocked && price != null ? (
        <Text style={[styles.price, { color: colors.textSecondary }]}>{`$${price}`}</Text>
      ) : null}
      {full && blocked && !split && !booked ? (
        <Text style={[styles.blockedLabel, { color: colors.textSecondary }]}>Blocked</Text>
      ) : null}
      {split ? (
        <View style={[styles.badge, !full && styles.badgeSmall]}>
          <Text style={[styles.badgeText, !full && styles.badgeTextSmall]}>2</Text>
        </View>
      ) : null}
      {showName ? (
        <Text style={[styles.guestName, { color: paint.ink }]} numberOfLines={1}>{trip.guestFirstName}</Text>
      ) : null}
      </View>
    </Pressable>
  );
}

function SplitNames({ week, trips, night }) {
  return week.map((date, col) => {
    const split = date ? splitOn(date, trips, night) : null;
    if (!split) return null;
    let end = col;
    while (end < 6 && week[end + 1] && week[end + 1] <= split.nextEnd) end += 1;
    const span = Math.max(1, end - col + 0.15);
    return (
      <Text
        key={date}
        style={[
          styles.splitName,
          {
            color: split.nextInk,
            zIndex: 20,
            left: `${((col + 0.38) / 7) * 100}%`,
            width: `${(Math.max(span, 1.4) / 7) * 100}%`,
          },
        ]}
        numberOfLines={1}
        ellipsizeMode="tail"
      >
        {split.nextName}
      </Text>
    );
  });
}

function MeasuredSvg({ children }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setBox((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
      }}
    >
      {box.w > 0 ? (
        <Svg width={box.w} height={box.h}>
          {children(box.w, box.h)}
        </Svg>
      ) : null}
    </View>
  );
}

function HatchFill({ id, night }) {
  const stripe = night ? 'rgba(255,255,255,0.09)' : '#D5DEDE';
  return (
    <MeasuredSvg>
      {(width, height) => [
        <Defs key="defs">
          <Pattern id={id} patternUnits="userSpaceOnUse" width="6" height="6">
            <Line x1="0" y1="6" x2="6" y2="0" stroke={stripe} strokeWidth={night ? 1.5 : 1.2} />
          </Pattern>
        </Defs>,
        <Rect key="fill" width={width} height={height} fill={`url(#${id})`} />,
      ]}
    </MeasuredSvg>
  );
}

function SplitFill({ id, left, right }) {
  const points = cssGradientPoints(112);
  return (
    <MeasuredSvg>
      {(width, height) => [
        <Defs key="defs">
          <LinearGradient id={id} x1={points.x1} y1={points.y1} x2={points.x2} y2={points.y2}>
            <Stop offset="0" stopColor={left} />
            <Stop offset="0.44" stopColor={left} />
            <Stop offset="0.44" stopColor={palette.white} />
            <Stop offset="0.56" stopColor={palette.white} />
            <Stop offset="0.56" stopColor={right} />
            <Stop offset="1" stopColor={right} />
          </LinearGradient>
        </Defs>,
        <Rect key="fill" width={width} height={height} fill={`url(#${id})`} />,
      ]}
    </MeasuredSvg>
  );
}

function cssGradientPoints(angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  return {
    x1: 0.5 - dx / 2,
    y1: 0.5 - dy / 2,
    x2: 0.5 + dx / 2,
    y2: 0.5 + dy / 2,
  };
}

function shadeTrips(trips) {
  return [...trips]
    .sort((a, b) => (a.start < b.start ? -1 : 1))
    .map((trip, index) => ({ ...trip, shade: index % 2 }));
}

function solidTrip(date, trips) {
  if (splitOn(date, trips)) return null;
  return trips.find((trip) => date >= trip.start && date <= trip.end) || null;
}

function splitOn(date, trips, night = false) {
  const returning = trips.find((trip) => trip.end === date);
  const next = trips.find((trip) => trip.start === date && trip !== returning);
  if (!returning || !next) return null;
  const back = tripPaint(returning.shade, night);
  const onward = tripPaint(next.shade, night);
  return {
    returning: back.fill,
    returningInk: back.ink,
    returningName: returning.guestFirstName,
    next: onward.fill,
    nextInk: onward.ink,
    nextName: next.guestFirstName,
    nextEnd: next.end,
  };
}

function joins(date, col, trips, direction) {
  if ((direction < 0 && col === 0) || (direction > 0 && col === 6)) return false;
  const neighbor = shiftDate(date, direction);
  const here = covering(date, trips);
  const there = covering(neighbor, trips);
  if (!here.length || !there.length) return false;
  return here.some((trip) => there.includes(trip));
}

function covering(date, trips) {
  return trips.filter((trip) => date >= trip.start && date <= trip.end);
}

function shiftDate(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  const next = new Date(year, month - 1, day + days);
  return dateKey(next.getFullYear(), next.getMonth(), next.getDate());
}

function dateKey(year, monthIndex, day) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  wrap: {
    gap: 2,
  },
  weekdays: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.heavy,
    fontSize: 11,
  },
  week: {
    flexDirection: 'row',
    overflow: 'visible',
  },
  cell: {
    flex: 1,
  },
  face: {
    overflow: 'hidden',
    alignItems: 'center',
    paddingTop: 4,
  },
  faded: {
    opacity: 0.4,
  },
  number: {
    fontFamily: fonts.heavy,
    fontSize: 13,
  },
  numberSmall: {
    fontSize: 11,
  },
  numberCentered: {
    marginTop: 2,
  },
  splitNumber: {
    alignSelf: 'flex-start',
    marginLeft: 6,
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
  badgeSmall: {
    width: 12,
    height: 12,
    borderRadius: 6,
    top: 1,
    right: 1,
  },
  badgeText: {
    fontFamily: fonts.heavy,
    fontSize: 10,
    color: palette.nightRoad,
  },
  badgeTextSmall: {
    fontSize: 8,
  },
  guestName: {
    position: 'absolute',
    left: 2,
    right: 2,
    bottom: 4,
    textAlign: 'center',
    fontFamily: fonts.heavy,
    fontSize: 10,
    color: palette.white,
  },
  splitName: {
    position: 'absolute',
    bottom: 7,
    textAlign: 'left',
    fontFamily: fonts.heavy,
    fontSize: 10,
    lineHeight: 12,
    color: palette.white,
  },
});
