/**
 * Reads a ZIP central directory WITHOUT decompressing anything.
 * Used to identify DOCX files and to refuse zip bombs before mammoth inflates them.
 */
export interface ZipEntry {
  name: string;
  uncompressedSize: number;
}

const EOCD_SIG = 0x06054b50;
const CDIR_SIG = 0x02014b50;

/** Returns entries, or null if the buffer is not a readable (non-zip64) ZIP. */
export function listZipEntries(buf: Buffer): ZipEntry[] | null {
  if (buf.length < 22) return null;
  // EOCD is in the last 22 + 65535 (max comment) bytes.
  const min = Math.max(0, buf.length - 22 - 0xffff);
  let eocd = -1;
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;

  const count = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || cdOffset === 0xffffffff) return null; // zip64: not expected for a resume
  const entries: ZipEntry[] = [];
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== CDIR_SIG) return null;
    const uncompressedSize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    if (p + 46 + nameLen > buf.length) return null;
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    entries.push({ name, uncompressedSize });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
