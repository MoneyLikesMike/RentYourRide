import { BadRequestException } from '@nestjs/common';
import { closeSync, openSync, readSync, renameSync, unlinkSync } from 'fs';
import { dirname, extname, join } from 'path';

/**
 * Uploaded files are stored under a name we choose. The extension comes from a
 * MIME type we have checked, never from the client's file name, and the first
 * bytes of the file must really be that kind of file.
 */

export type UploadKind =
  | 'jpeg'
  | 'png'
  | 'webp'
  | 'heic'
  | 'mp4'
  | 'mov'
  | 'pdf';

const EXT_BY_KIND: Record<UploadKind, string> = {
  jpeg: 'jpg',
  png: 'png',
  webp: 'webp',
  heic: 'heic',
  mp4: 'mp4',
  mov: 'mov',
  pdf: 'pdf',
};

const KIND_BY_MIME: Record<string, UploadKind> = {
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/pjpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heic',
  'image/heic-sequence': 'heic',
  'image/heif-sequence': 'heic',
  'video/mp4': 'mp4',
  'video/x-m4v': 'mp4',
  'video/quicktime': 'mov',
  'application/pdf': 'pdf',
};

export const IMAGE_KINDS: ReadonlySet<UploadKind> = new Set(['jpeg', 'png', 'webp', 'heic']);
export const PHOTO_KINDS: ReadonlySet<UploadKind> = new Set(['jpeg', 'png', 'webp', 'heic']);
export const VIDEO_KINDS: ReadonlySet<UploadKind> = new Set(['mp4', 'mov']);
export const PHOTO_OR_VIDEO_KINDS: ReadonlySet<UploadKind> = new Set([
  'jpeg',
  'png',
  'webp',
  'heic',
  'mp4',
  'mov',
]);

/** Extensions the API will serve from /v1/uploads. Everything else is a 404. */
export const SERVABLE_EXTENSIONS: ReadonlySet<string> = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'heic',
  'heif',
  'mp4',
  'mov',
  'pdf',
]);
const IMAGE_EXTENSIONS: ReadonlySet<string> = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif']);
const VIDEO_EXTENSIONS: ReadonlySet<string> = new Set(['mp4', 'mov']);

export function kindFromMime(mime: string | null | undefined): UploadKind | null {
  const key = String(mime || '').split(';')[0].trim().toLowerCase();
  return KIND_BY_MIME[key] ?? null;
}

export function extensionForKind(kind: UploadKind): string {
  return EXT_BY_KIND[kind];
}

/** Reads what the first bytes say the file is. */
export function sniffKind(head: Buffer): UploadKind | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'jpeg';
  if (
    head.length >= 8 &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47 &&
    head[4] === 0x0d &&
    head[5] === 0x0a &&
    head[6] === 0x1a &&
    head[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    head.length >= 12 &&
    head.toString('latin1', 0, 4) === 'RIFF' &&
    head.toString('latin1', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  if (head.length >= 5 && head.toString('latin1', 0, 5) === '%PDF-') return 'pdf';
  if (head.length >= 12 && head.toString('latin1', 4, 8) === 'ftyp') {
    const brand = head.toString('latin1', 8, 12);
    if (/^(heic|heix|hevc|hevx|heim|heis|hevm|hevs|mif1|msf1|heif)$/.test(brand)) return 'heic';
    if (brand === 'qt  ') return 'mov';
    return 'mp4';
  }
  return null;
}

function sameFamily(declared: UploadKind, sniffed: UploadKind): boolean {
  if (declared === sniffed) return true;
  // Phones mislabel photos (HEIC called JPEG) and mp4/mov share a container.
  // The real type decides the extension; a photo can never pass as a video or pdf.
  if (IMAGE_KINDS.has(declared) && IMAGE_KINDS.has(sniffed)) return true;
  return VIDEO_KINDS.has(declared) && VIDEO_KINDS.has(sniffed);
}

type MulterFileLike = {
  mimetype?: string;
  originalname?: string;
  path?: string;
  filename?: string;
  size?: number;
};

/** multer `fileFilter`: only the listed kinds, judged by MIME type. */
export function uploadFileFilter(allowed: ReadonlySet<UploadKind>, message: string) {
  return (
    _req: unknown,
    file: MulterFileLike,
    cb: (error: Error | null, accept: boolean) => void,
  ) => {
    const kind = kindFromMime(file.mimetype);
    if (kind && allowed.has(kind)) {
      cb(null, true);
      return;
    }
    cb(new BadRequestException(message) as Error, false);
  };
}

/** multer `filename`: random name, extension from the validated MIME type. */
export function safeUploadFilename(allowed: ReadonlySet<UploadKind>) {
  return (
    _req: unknown,
    file: MulterFileLike,
    cb: (error: Error | null, filename: string) => void,
  ) => {
    const kind = kindFromMime(file.mimetype);
    if (!kind || !allowed.has(kind)) {
      cb(new BadRequestException('That file type is not allowed.') as Error, '');
      return;
    }
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}.${extensionForKind(kind)}`);
  };
}

function readHead(path: string, length = 32): Buffer {
  const fd = openSync(path, 'r');
  try {
    const buf = Buffer.alloc(length);
    const read = readSync(fd, buf, 0, length, 0);
    return buf.subarray(0, read);
  } finally {
    closeSync(fd);
  }
}

function unlinkQuietly(path: string | undefined) {
  if (!path) return;
  try {
    unlinkSync(path);
  } catch {
    // already gone
  }
}

/**
 * After multer has written the file: check the first bytes match an allowed
 * kind and the declared MIME type. On failure the file is deleted. If the
 * content is a different allowed kind than the label said, the file is renamed
 * so the extension always matches the real content. Mutates `file.filename` and
 * `file.path` when it renames.
 */
export function verifyStoredUpload(
  file: MulterFileLike | undefined,
  allowed: ReadonlySet<UploadKind>,
  message = 'That file is not a supported type.',
): UploadKind {
  if (!file?.path) throw new BadRequestException(message);
  let sniffed: UploadKind | null = null;
  try {
    sniffed = sniffKind(readHead(file.path));
  } catch {
    sniffed = null;
  }
  const declared = kindFromMime(file.mimetype);
  if (!sniffed || !allowed.has(sniffed) || !declared || !sameFamily(declared, sniffed)) {
    unlinkQuietly(file.path);
    throw new BadRequestException(message);
  }
  const wanted = extensionForKind(sniffed);
  const current = extname(file.path).slice(1).toLowerCase();
  if (current !== wanted) {
    const next = join(dirname(file.path), `${(file.filename || '').replace(/\.[^.]*$/, '')}.${wanted}`);
    renameSync(file.path, next);
    file.path = next;
    file.filename = `${(file.filename || '').replace(/\.[^.]*$/, '')}.${wanted}`;
  }
  return sniffed;
}

type Req = { path?: string; url?: string };
type Res = {
  setHeader: (k: string, v: string) => void;
  status: (code: number) => { end: () => void };
};

/**
 * Express middleware for /v1/uploads: only known file types are served, never
 * sniffed, never run as a page. Mount it before the static handler.
 */
export function uploadsSecurityMiddleware(req: Req, res: Res, next: () => void) {
  const pathname = String(req.path || req.url || '').split('?')[0];
  const ext = pathname.includes('.') ? pathname.split('.').pop()!.toLowerCase() : '';
  if (!SERVABLE_EXTENSIONS.has(ext)) {
    res.status(404).end();
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  if (!IMAGE_EXTENSIONS.has(ext)) {
    const name = pathname.split('/').pop() || 'file';
    const disposition = VIDEO_EXTENSIONS.has(ext) ? 'inline' : 'attachment';
    res.setHeader('Content-Disposition', `${disposition}; filename="${name.replace(/[^\w.\-]/g, '_')}"`);
  }
  next();
}
