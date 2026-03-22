import { MAX_PAYLOAD_BYTES } from './graph.js';

const H = 4; // dest u8 + src u8 + len u16

export type Frame = { dest: number; src: number; payload: Buffer };

export const encodeFrame = (dest: number, src: number, payload: Buffer): Buffer => {
  if (payload.length > MAX_PAYLOAD_BYTES) {
    throw new Error(`Пакет ${payload.length} B > ліміт ${MAX_PAYLOAD_BYTES} B`);
  }
  const out = Buffer.allocUnsafe(H + payload.length);
  out.writeUInt8(dest & 0xff, 0);
  out.writeUInt8(src & 0xff, 1);
  out.writeUInt16BE(payload.length, 2);
  payload.copy(out, H);
  return out;
};

export const tryParseFrames = (buffer: Buffer): { frames: Frame[]; rest: Buffer } => {
  const frames: Frame[] = [];
  let o = 0;
  while (o + H <= buffer.length) {
    const dest = buffer.readUInt8(o);
    const src = buffer.readUInt8(o + 1);
    const len = buffer.readUInt16BE(o + 2);
    if (len > MAX_PAYLOAD_BYTES) {
      throw new Error(`length ${len} > ${MAX_PAYLOAD_BYTES}`);
    }
    const total = H + len;
    if (o + total > buffer.length) break;
    frames.push({ dest, src, payload: Buffer.from(buffer.subarray(o + H, o + total)) });
    o += total;
  }
  return { frames, rest: buffer.subarray(o) };
};
