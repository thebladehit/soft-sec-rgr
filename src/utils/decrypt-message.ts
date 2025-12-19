import crypto from 'node:crypto';


export const decryptMessage = (sessionKey: Buffer, encryptedMessage: string): string => {
  const decipher = crypto.createDecipheriv('aes-256-ecb', sessionKey, null);
  decipher.setAutoPadding(true);
  const decrypted = Buffer.concat([decipher.update(Buffer.from(encryptedMessage, 'base64')), decipher.final()]);
  return decrypted.toString('utf8');
};
