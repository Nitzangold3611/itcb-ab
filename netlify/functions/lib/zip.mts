// Minimal ZIP writer (no compression): enough to hand over a request with its files in one download.
import { crc32 } from "node:zlib";
export function zip(files: { name: string; bytes: Uint8Array }[]): Uint8Array {
  const parts: Buffer[] = [], dir: Buffer[] = []; let at = 0;
  const seen = new Set<string>();
  for (const f of files) {
    let n = f.name; for (let i = 2; seen.has(n); i++) n = f.name.replace(/(\.[^.]*)?$/, ` (${i})$1`); seen.add(n);
    const name = Buffer.from(n, "utf8"), crc = crc32(f.bytes), h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt32LE(0x00210000, 10); // UTF-8 names; fixed date
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(f.bytes.length, 18); h.writeUInt32LE(f.bytes.length, 22); h.writeUInt16LE(name.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); h.copy(c, 8, 6, 30); c.writeUInt32LE(at, 42);
    parts.push(h, name, Buffer.from(f.bytes)); dir.push(c, name); at += 30 + name.length + f.bytes.length;
  }
  const d = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(d.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, d, end]));
}
