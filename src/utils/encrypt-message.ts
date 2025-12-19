import crypto from "node:crypto";

export const encryptMessage = (sessionKey: Buffer, message: string): string => {
  const cipher = crypto.createCipheriv('aes-256-ecb', sessionKey, null);
  cipher.setAutoPadding(true);
  const encrypted = Buffer.concat([cipher.update(message, 'utf8'), cipher.final()]);
  return encrypted.toString('base64');
}