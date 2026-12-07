/**
 * Check-in and return photos, kept in IndexedDB until the flow is submitted so a weak signal or a reload
 * never loses a shot. Each record holds the resized JPEG and, once uploaded, the server URI.
 */

const DB_NAME = 'ryr-trip-photos';
const STORE = 'shots';

export type QueuedShot = {
  id: string;
  bookingId: string;
  flow: string;
  /** Step index, or `extra-<n>` for close-ups added on the done screen. */
  step: number | string;
  blob: Blob;
  uri: string | null;
  takenAt: number;
};

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('flow', ['bookingId', 'flow']);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(req ? req.result : undefined);
    };
    t.onerror = () => {
      db.close();
      reject(t.error);
    };
  });
}

export function shotId(bookingId: string, flow: string, step: number | string): string {
  return `${bookingId}:${flow}:${step}`;
}

export async function putShot(shot: QueuedShot): Promise<void> {
  await tx('readwrite', (s) => s.put(shot));
}

export async function listShots(bookingId: string, flow: string): Promise<QueuedShot[]> {
  try {
    const rows = await tx<QueuedShot[]>('readonly', (s) => s.index('flow').getAll([bookingId, flow]));
    return rows || [];
  } catch {
    return [];
  }
}

export async function clearShots(bookingId: string, flow: string): Promise<void> {
  const rows = await listShots(bookingId, flow);
  if (!rows.length) return;
  await tx('readwrite', (s) => {
    rows.forEach((r) => s.delete(r.id));
  });
}

/** Readings and the damage note survive a reload too. */
export type FlowDraft = { fuel?: string | null; odo?: string; damage?: string };

function draftKey(bookingId: string, flow: string) {
  return `ryr_trip_flow_v1:${bookingId}:${flow}`;
}

export function loadDraft(bookingId: string, flow: string): FlowDraft {
  try {
    return JSON.parse(localStorage.getItem(draftKey(bookingId, flow)) || '{}') as FlowDraft;
  } catch {
    return {};
  }
}

export function saveDraft(bookingId: string, flow: string, draft: FlowDraft): void {
  try {
    localStorage.setItem(draftKey(bookingId, flow), JSON.stringify(draft));
  } catch {
    /* private mode */
  }
}

export function clearDraft(bookingId: string, flow: string): void {
  try {
    localStorage.removeItem(draftKey(bookingId, flow));
  } catch {
    /* private mode */
  }
}

const LONG_EDGE = 2048;

/** Resize to a 2048 px long edge, JPEG at 0.85, with the photo's EXIF rotation applied. */
export async function resizePhoto(source: Blob | HTMLCanvasElement): Promise<Blob> {
  let width: number;
  let height: number;
  let draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  if (source instanceof HTMLCanvasElement) {
    width = source.width;
    height = source.height;
    draw = (ctx, w, h) => ctx.drawImage(source, 0, 0, w, h);
  } else {
    const bitmap = await loadBitmap(source);
    width = bitmap.width;
    height = bitmap.height;
    draw = (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h);
  }
  const ratio = Math.min(1, LONG_EDGE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser can’t prepare photos.');
  draw(ctx, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The photo didn’t save. Take it again.'))), 'image/jpeg', 0.85);
  });
}

async function loadBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch {
      /* Safari < 17 — fall through */
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
