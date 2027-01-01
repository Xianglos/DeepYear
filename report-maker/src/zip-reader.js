// Minimal read-only ZIP support for the offline report maker.
// It reads the central directory, then inflates only the session JSON files
// that are needed. Nothing is written to disk. ZIP64 and stored/deflate
// entries are supported; encrypted and multi-disk archives are rejected.

const ZIP_EOCD_SIGNATURE = 0x06054b50;
const ZIP64_EOCD_SIGNATURE = 0x06064b50;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
const ZIP_CENTRAL_SIGNATURE = 0x02014b50;
const ZIP_LOCAL_SIGNATURE = 0x04034b50;

function zipU64(view, offset) {
  const value = view.getBigUint64(offset, true);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('ZIP 文件过大，超出浏览器可处理的范围。');
  return Number(value);
}

function zipIsMetadata(path) {
  const parts = path.split('/');
  if (parts.some((part) => part === '__MACOSX')) return true;
  const base = parts[parts.length - 1] || '';
  return base === '.DS_Store' || base.startsWith('._');
}

function zipRootLabel(rootKey, archiveName) {
  if (rootKey) return rootKey.split('/').pop();
  return String(archiveName || '导出的 ZIP').replace(/\.zip$/i, '') || '导出的 ZIP';
}

async function zipReadDirectory(file) {
  if (!file || typeof file.slice !== 'function') throw new Error('没有可读取的 ZIP 文件。');
  const size = Number(file.size) || 0;
  if (size < 22) throw new Error('这个文件不是有效的 ZIP，或文件不完整。');

  const tailLength = Math.min(size, 22 + 65535);
  const tailStart = size - tailLength;
  const tailBuffer = await file.slice(tailStart).arrayBuffer();
  const tail = new DataView(tailBuffer);
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) !== ZIP_EOCD_SIGNATURE) continue;
    const commentLength = tail.getUint16(i + 20, true);
    if (i + 22 + commentLength <= tail.byteLength) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('没有找到 ZIP 的目录信息，文件可能损坏，或不是 ZIP 格式。');

  let disk = tail.getUint16(eocd + 4, true);
  let centralDisk = tail.getUint16(eocd + 6, true);
  let entriesOnDisk = tail.getUint16(eocd + 8, true);
  let entriesTotal = tail.getUint16(eocd + 10, true);
  let centralSize = tail.getUint32(eocd + 12, true);
  let centralOffset = tail.getUint32(eocd + 16, true);
  const eocdAbsolute = tailStart + eocd;

  if (entriesTotal === 0xFFFF || entriesOnDisk === 0xFFFF || centralSize === 0xFFFFFFFF || centralOffset === 0xFFFFFFFF) {
    if (eocdAbsolute < 20) throw new Error('ZIP64 目录信息不完整。');
    const locatorBuffer = await file.slice(eocdAbsolute - 20, eocdAbsolute).arrayBuffer();
    const locator = new DataView(locatorBuffer);
    if (locator.getUint32(0, true) !== ZIP64_LOCATOR_SIGNATURE) throw new Error('ZIP 使用了 ZIP64，但缺少定位信息。');
    const zip64Offset = zipU64(locator, 8);
    if (zip64Offset + 56 > size) throw new Error('ZIP64 目录偏移超出文件范围。');
    const zip64Buffer = await file.slice(zip64Offset, zip64Offset + 56).arrayBuffer();
    const zip64 = new DataView(zip64Buffer);
    if (zip64.getUint32(0, true) !== ZIP64_EOCD_SIGNATURE) throw new Error('ZIP64 目录签名无效。');
    disk = zip64.getUint32(16, true);
    centralDisk = zip64.getUint32(20, true);
    entriesOnDisk = zipU64(zip64, 24);
    entriesTotal = zipU64(zip64, 32);
    centralSize = zipU64(zip64, 40);
    centralOffset = zipU64(zip64, 48);
  }
  if (disk !== 0 || centralDisk !== 0 || entriesOnDisk !== entriesTotal) {
    throw new Error('不支持分卷 ZIP。请使用普通的单文件 ZIP，或解压后选择文件夹。');
  }
  if (centralOffset + centralSize > size) throw new Error('ZIP 中央目录超出文件范围，文件可能不完整。');

  const directoryBuffer = await file.slice(centralOffset, centralOffset + centralSize).arrayBuffer();
  const directory = new DataView(directoryBuffer);
  const entries = [];
  let position = 0;
  for (let index = 0; index < entriesTotal; index++) {
    if (position + 46 > directory.byteLength || directory.getUint32(position, true) !== ZIP_CENTRAL_SIGNATURE) {
      throw new Error('ZIP 中央目录格式异常，文件可能损坏。');
    }
    const flags = directory.getUint16(position + 8, true);
    const method = directory.getUint16(position + 10, true);
    let compressedSize = directory.getUint32(position + 20, true);
    let uncompressedSize = directory.getUint32(position + 24, true);
    const nameLength = directory.getUint16(position + 28, true);
    const extraLength = directory.getUint16(position + 30, true);
    const commentLength = directory.getUint16(position + 32, true);
    let localHeaderOffset = directory.getUint32(position + 42, true);
    const entryEnd = position + 46 + nameLength + extraLength + commentLength;
    if (entryEnd > directory.byteLength) throw new Error('ZIP 中央目录条目超出范围。');

    if (uncompressedSize === 0xFFFFFFFF || compressedSize === 0xFFFFFFFF || localHeaderOffset === 0xFFFFFFFF) {
      let extraPosition = position + 46 + nameLength;
      const extraEnd = extraPosition + extraLength;
      let foundZip64 = false;
      while (extraPosition + 4 <= extraEnd) {
        const extraId = directory.getUint16(extraPosition, true);
        const extraSize = directory.getUint16(extraPosition + 2, true);
        let fieldPosition = extraPosition + 4;
        const fieldEnd = fieldPosition + extraSize;
        if (fieldEnd > extraEnd) break;
        if (extraId === 0x0001) {
          foundZip64 = true;
          if (uncompressedSize === 0xFFFFFFFF) {
            if (fieldPosition + 8 > fieldEnd) throw new Error('ZIP64 条目信息不完整。');
            uncompressedSize = zipU64(directory, fieldPosition);
            fieldPosition += 8;
          }
          if (compressedSize === 0xFFFFFFFF) {
            if (fieldPosition + 8 > fieldEnd) throw new Error('ZIP64 条目信息不完整。');
            compressedSize = zipU64(directory, fieldPosition);
            fieldPosition += 8;
          }
          if (localHeaderOffset === 0xFFFFFFFF) {
            if (fieldPosition + 8 > fieldEnd) throw new Error('ZIP64 条目信息不完整。');
            localHeaderOffset = zipU64(directory, fieldPosition);
            fieldPosition += 8;
          }
        }
        extraPosition = fieldEnd;
      }
      if (!foundZip64) throw new Error('ZIP64 条目的扩展信息缺失。');
    }

    const nameBytes = new Uint8Array(directoryBuffer, position + 46, nameLength);
    let path = new TextDecoder('utf-8').decode(nameBytes).replace(/\\/g, '/');
    while (path.startsWith('./')) path = path.slice(2);
    path = path.replace(/^\/+/, '');
    const isDirectory = path.endsWith('/');
    const baseName = isDirectory ? path.replace(/\/+$/, '').split('/').pop() : path.split('/').pop();
    if (!zipIsMetadata(path)) {
      entries.push({
        path,
        baseName,
        isDirectory,
        flags,
        method,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      });
    }
    position = entryEnd;
  }
  return entries;
}

function zipFindExportRoots(entries) {
  const roots = new Map();
  for (const entry of entries) {
    if (entry.isDirectory || !/\.json$/i.test(entry.baseName)) continue;
    const parts = entry.path.split('/');
    if (parts.length < 2 || parts[parts.length - 2] !== 'chat_sessions') continue;
    const rootKey = parts.slice(0, -2).join('/');
    let bucket = roots.get(rootKey);
    if (!bucket) {
      bucket = { rootKey, entries: [] };
      roots.set(rootKey, bucket);
    }
    bucket.entries.push(entry);
  }
  for (const bucket of roots.values()) bucket.entries.sort((a, b) => a.baseName.localeCompare(b.baseName));
  return [...roots.values()];
}

function zipManifestEntry(entries, rootKey) {
  const target = rootKey ? `${rootKey}/manifest.json` : 'manifest.json';
  return entries.find((entry) => !entry.isDirectory && entry.path === target) || null;
}

async function zipReadEntryBytes(file, entry) {
  if (entry.flags & 0x0001) throw new Error(`ZIP 内的 ${entry.path} 已加密，无法读取。请先解压后再选择文件夹。`);
  if (entry.isDirectory) throw new Error('不能按文件读取 ZIP 目录条目。');
  if (entry.localHeaderOffset + 30 > file.size) throw new Error(`ZIP 内 ${entry.path} 的本地头超出文件范围。`);
  const localBuffer = await file.slice(entry.localHeaderOffset, entry.localHeaderOffset + 30).arrayBuffer();
  const local = new DataView(localBuffer);
  if (local.getUint32(0, true) !== ZIP_LOCAL_SIGNATURE) throw new Error(`ZIP 内 ${entry.path} 的本地头签名无效。`);
  const nameLength = local.getUint16(26, true);
  const extraLength = local.getUint16(28, true);
  const dataStart = entry.localHeaderOffset + 30 + nameLength + extraLength;
  if (dataStart + entry.compressedSize > file.size) throw new Error(`ZIP 内 ${entry.path} 的数据超出文件范围。`);
  const compressed = await file.slice(dataStart, dataStart + entry.compressedSize).arrayBuffer();

  if (entry.method === 0) {
    if (compressed.byteLength !== entry.uncompressedSize) throw new Error(`ZIP 内 ${entry.path} 的大小校验失败。`);
    return compressed;
  }
  if (entry.method !== 8) {
    throw new Error(`ZIP 使用了不支持的压缩方式（method ${entry.method}）。请用最新版 Edge / Chrome 重试，或解压后选择文件夹。`);
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器不能直接解压 ZIP。请换用最新版 Edge / Chrome，或解压后选择文件夹。');
  }
  try {
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const inflated = await new Response(stream).arrayBuffer();
    if (inflated.byteLength !== entry.uncompressedSize) throw new Error('解压后的大小与目录记录不一致');
    return inflated;
  } catch (error) {
    throw new Error(`无法解压 ZIP 内的 ${entry.path}：${error && error.message ? error.message : '数据可能已损坏'}`);
  }
}

async function zipReadEntryText(file, entry) {
  const bytes = await zipReadEntryBytes(file, entry);
  return new TextDecoder('utf-8').decode(bytes);
}
