#!/usr/bin/env node
// Creates a small, dependency-free ZIP writer for acceptance tests. It is not
// part of the runtime tool; the browser never needs Node.js.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const source = path.join(ROOT, '2027', 'deepseek_data-2027-01-01');
const target = path.join(HERE, 'test-artifacts', 'deepseek_data-2027-01-01.zip');

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buffer) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buffer.length; i++) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function u16(value) { const b = Buffer.alloc(2); b.writeUInt16LE(value); return b; }
function u32(value) { const b = Buffer.alloc(4); b.writeUInt32LE(value >>> 0); return b; }

function walk(dir, prefix = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const absolute = path.join(dir, entry.name);
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(absolute, relative));
    else if (entry.isFile()) out.push({ absolute, relative });
  }
  return out;
}

const files = walk(source, path.basename(source));
fs.mkdirSync(path.dirname(target), { recursive: true });
const fd = fs.openSync(target, 'w');
const central = [];
let offset = 0;
let totalUncompressed = 0;
for (const file of files) {
  const data = fs.readFileSync(file.absolute);
  const compressed = zlib.deflateRawSync(data, { level: 1 });
  const name = Buffer.from(file.relative, 'utf8');
  const crc = crc32(data);
  const local = Buffer.concat([
    u32(0x04034b50), u16(20), u16(0x0800), u16(8), u16(0), u16(0),
    u32(crc), u32(compressed.length), u32(data.length), u16(name.length), u16(0),
    name,
  ]);
  fs.writeSync(fd, local);
  fs.writeSync(fd, compressed);
  central.push(Buffer.concat([
    u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(8), u16(0), u16(0),
    u32(crc), u32(compressed.length), u32(data.length), u16(name.length), u16(0), u16(0),
    u16(0), u16(0), u32(0), u32(offset), name,
  ]));
  offset += local.length + compressed.length;
  totalUncompressed += data.length;
}
const centralStart = offset;
for (const record of central) { fs.writeSync(fd, record); offset += record.length; }
const eocd = Buffer.concat([
  u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
  u32(offset - centralStart), u32(centralStart), u16(0),
]);
fs.writeSync(fd, eocd);
fs.closeSync(fd);
const stat = fs.statSync(target);
console.log('ZIP created', {
  target,
  files: files.length,
  uncompressedMB: (totalUncompressed / 1048576).toFixed(1),
  zipMB: (stat.size / 1048576).toFixed(1),
});
