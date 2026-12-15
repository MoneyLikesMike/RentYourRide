import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  PHOTO_KINDS,
  PHOTO_OR_VIDEO_KINDS,
  kindFromMime,
  safeUploadFilename,
  sniffKind,
  uploadFileFilter,
  uploadsSecurityMiddleware,
  verifyStoredUpload,
} from './upload-security';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const HTML = Buffer.from('<html><script>alert(1)</script></html>');
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const HEIC = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(8)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(8)]);
const MOV = Buffer.concat([Buffer.from([0, 0, 0, 0x14]), Buffer.from('ftypqt  '), Buffer.alloc(8)]);
const PDF = Buffer.from('%PDF-1.7\n...');

function stored(name: string, bytes: Buffer, mimetype: string) {
  const dir = mkdtempSync(join(tmpdir(), 'ryr-upload-'));
  const path = join(dir, name);
  writeFileSync(path, bytes);
  return { path, filename: name, mimetype, originalname: 'evil.html', size: bytes.length };
}

describe('upload file names', () => {
  it('takes the extension from the MIME type, never the original name', () => {
    const names: string[] = [];
    const cb = (err: Error | null, name: string) => {
      assert.equal(err, null);
      names.push(name);
    };
    const pick = safeUploadFilename(PHOTO_OR_VIDEO_KINDS);
    pick(null, { mimetype: 'image/png', originalname: 'a.html' }, cb);
    pick(null, { mimetype: 'image/jpeg', originalname: 'a.svg' }, cb);
    pick(null, { mimetype: 'video/quicktime', originalname: 'a.php' }, cb);
    assert.match(names[0], /\.png$/);
    assert.match(names[1], /\.jpg$/);
    assert.match(names[2], /\.mov$/);
  });

  it('rejects svg, html, and video where only photos are allowed', () => {
    for (const mime of ['image/svg+xml', 'text/html', 'application/javascript', 'video/mp4', 'image/gif']) {
      let accepted: boolean | null = null;
      uploadFileFilter(PHOTO_KINDS, 'no')(null, { mimetype: mime }, (_e, ok) => (accepted = ok));
      assert.equal(accepted, false, mime);
      let nameErr: Error | null = null;
      safeUploadFilename(PHOTO_KINDS)(null, { mimetype: mime }, (e) => (nameErr = e));
      assert.ok(nameErr, mime);
    }
  });

  it('maps the allowed types', () => {
    assert.equal(kindFromMime('image/heif'), 'heic');
    assert.equal(kindFromMime('IMAGE/JPG'), 'jpeg');
    assert.equal(kindFromMime('application/pdf'), 'pdf');
    assert.equal(kindFromMime('image/svg+xml'), null);
  });
});

describe('magic bytes', () => {
  it('recognises each allowed type', () => {
    assert.equal(sniffKind(JPEG), 'jpeg');
    assert.equal(sniffKind(PNG), 'png');
    assert.equal(sniffKind(HEIC), 'heic');
    assert.equal(sniffKind(MP4), 'mp4');
    assert.equal(sniffKind(MOV), 'mov');
    assert.equal(sniffKind(PDF), 'pdf');
    assert.equal(sniffKind(HTML), null);
    assert.equal(sniffKind(SVG), null);
  });

  it('deletes html or svg sent with an image MIME type', () => {
    for (const bytes of [HTML, SVG]) {
      const file = stored('1.png', bytes, 'image/png');
      assert.throws(() => verifyStoredUpload(file, PHOTO_KINDS), /not a supported type|Only|supported/i);
      assert.equal(existsSync(file.path), false, 'file removed');
    }
  });

  it('accepts a real photo', () => {
    const file = stored('1.jpg', JPEG, 'image/jpeg');
    assert.equal(verifyStoredUpload(file, PHOTO_KINDS), 'jpeg');
    assert.equal(existsSync(file.path), true);
  });

  it('renames when the content is a different allowed type than the label', () => {
    const file = stored('1.jpg', PNG, 'image/jpeg');
    assert.equal(verifyStoredUpload(file, PHOTO_KINDS), 'png');
    assert.match(file.filename, /\.png$/);
    assert.match(file.path, /\.png$/);
    assert.equal(existsSync(file.path), true);
  });

  it('refuses a video where only photos are allowed, and a photo labelled as video', () => {
    const video = stored('1.mp4', MP4, 'video/mp4');
    assert.throws(() => verifyStoredUpload(video, PHOTO_KINDS));
    assert.equal(existsSync(video.path), false);
    const lie = stored('1.mp4', JPEG, 'video/mp4');
    assert.throws(() => verifyStoredUpload(lie, PHOTO_OR_VIDEO_KINDS));
  });
});

describe('serving /v1/uploads', () => {
  const run = (path: string) => {
    const headers: Record<string, string> = {};
    let status = 200;
    let passed = false;
    uploadsSecurityMiddleware(
      { path },
      {
        setHeader: (k, v) => (headers[k.toLowerCase()] = v),
        status: (code) => {
          status = code;
          return { end: () => undefined };
        },
      },
      () => (passed = true),
    );
    return { headers, status, passed };
  };

  it('never serves html, svg, js or unknown types', () => {
    for (const p of ['/chat/a.html', '/chat/a.SVG', '/x/a.js', '/x/a.php', '/x/noext', '/x/a.htm', '/x/a.xml']) {
      const r = run(p);
      assert.equal(r.passed, false, p);
      assert.equal(r.status, 404, p);
    }
  });

  it('sets nosniff on everything and a disposition on non-images', () => {
    const img = run('/chat/a.jpg');
    assert.equal(img.passed, true);
    assert.equal(img.headers['x-content-type-options'], 'nosniff');
    assert.equal(img.headers['content-disposition'], undefined);
    const pdf = run('/x/a.pdf');
    assert.match(pdf.headers['content-disposition'], /^attachment; filename="a\.pdf"$/);
    const mov = run('/x/a.mov');
    assert.match(mov.headers['content-disposition'], /^inline; filename="a\.mov"$/);
  });
});
