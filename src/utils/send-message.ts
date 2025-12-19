export const prepareMessage = (message: string): Buffer => {
  const frame = Buffer.alloc(4 + Buffer.byteLength(message));
  frame.writeUInt32BE(Buffer.byteLength(message), 0);
  frame.write(message, 4);

  return frame;
}