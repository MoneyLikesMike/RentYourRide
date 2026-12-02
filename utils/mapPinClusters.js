/** Group price pins that sit on top of each other at the current zoom. */

function hypot(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function projectToMap(latitude, longitude, region, width, height) {
  const left = region.longitude - region.longitudeDelta / 2;
  const top = region.latitude + region.latitudeDelta / 2;
  return {
    x: ((longitude - left) / region.longitudeDelta) * width,
    y: ((top - latitude) / region.latitudeDelta) * height,
  };
}

export function clusterMapPins(pins, region, width, height, { selectedId = null, threshold = 52 } = {}) {
  if (!Array.isArray(pins) || pins.length === 0) return [];
  if (!region || !(width > 0) || !(height > 0) || !(region.longitudeDelta > 0) || !(region.latitudeDelta > 0)) {
    return pins.map((pin) => ({ kind: 'pin', pin, id: pin.id }));
  }

  const placed = pins.map((pin) => ({
    pin,
    ...projectToMap(pin.latitude, pin.longitude, region, width, height),
  }));
  const groups = placed.map((item) => ({ items: [item] }));
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < groups.length; i += 1) {
      for (let j = i + 1; j < groups.length; j += 1) {
        const close = groups[i].items.some((a) => groups[j].items.some((b) => hypot(a, b) <= threshold));
        if (!close) continue;
        groups[i].items.push(...groups[j].items);
        groups.splice(j, 1);
        changed = true;
        break;
      }
      if (changed) break;
    }
  }

  const markers = [];
  groups.forEach((group) => {
    const selected = selectedId
      ? group.items.find((item) => item.pin.id === selectedId)
      : null;
    const rest = selected ? group.items.filter((item) => item !== selected) : group.items;
    if (selected) markers.push({ kind: 'pin', pin: selected.pin, id: selected.pin.id });
    if (rest.length === 1) {
      markers.push({ kind: 'pin', pin: rest[0].pin, id: rest[0].pin.id });
    } else if (rest.length > 1) {
      const latitude = rest.reduce((sum, item) => sum + item.pin.latitude, 0) / rest.length;
      const longitude = rest.reduce((sum, item) => sum + item.pin.longitude, 0) / rest.length;
      markers.push({
        kind: 'cluster',
        id: `cluster-${rest.map((item) => item.pin.id).sort().join('-')}`,
        count: rest.length,
        latitude,
        longitude,
        pins: rest.map((item) => item.pin),
      });
    }
  });
  return markers;
}

export function radiusKmForRegion(region) {
  if (!region) return 25;
  const latKm = (Math.abs(region.latitudeDelta) / 2) * 111;
  const lngScale = Math.cos((Number(region.latitude) * Math.PI) / 180);
  const lngKm = (Math.abs(region.longitudeDelta) / 2) * 111 * Math.max(0.2, Math.abs(lngScale));
  const radius = Math.max(latKm, lngKm);
  return Math.round(Math.min(500, Math.max(2, radius)));
}
