import crypto from "node:crypto";

export const generateSessionKey = (clientRandom: Buffer, serverRandom: Buffer, premasterSecret: Buffer): Buffer => {
  const seed = Buffer.concat([clientRandom, serverRandom]);
  return crypto.createHmac('sha256', premasterSecret).update(seed).digest();
};
