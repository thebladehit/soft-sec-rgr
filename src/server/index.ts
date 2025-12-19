import fs from 'node:fs';
import net from 'node:net';
import crypto from 'node:crypto';

import { Message } from '../types/message.interface';
import { MessageType } from '../types/message-type.enum';
import { HelloMessage } from '../types/hello-message.interface';
import { PremasterMessage } from '../types/premaster-message.interface';
import { HelloServerMessage } from '../types/hello-server-message.interface';

import { prepareMessage } from '../utils/send-message';
import { generateSessionKey } from '../utils/generate-session-key';
import { decryptMessage } from '../utils/decrypt-message';
import { EncryptedMessage } from '../types/encrypted-message.interface';
import { encryptMessage } from '../utils/encrypt-message';

const serverCert = fs.readFileSync('certificates/server.crt', 'utf-8');
const serverPrivateKeyPem = fs.readFileSync('certificates/server.key', 'utf-8');

const clients = new Map<net.Socket, Object>();

const server = net.createServer((s: net.Socket) => {
  let buffer = Buffer.alloc(0);

  console.log(`Client connected: ${s.remoteAddress}:${s.remotePort}`);

  s.on('data', (chunk) => {
    console.log();

    const bufChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    buffer = Buffer.concat([buffer, bufChunk]);

    while (buffer.length >= 4) {
      const len = buffer.readUInt32BE(0);
      if (buffer.length < 4 + len) break;

      const message = buffer.subarray(4, 4 + len);
      buffer = buffer.subarray(4 + len);

      try {
        const data = JSON.parse(message.toString());
        handleMessage(s, data as Message);
      } catch (err) {
        while (!clients.get(s)!['sessionKey']) {}
        console.log(`Message from ${s.remoteAddress}:${s.remotePort}: ${message}`);
        const decrypted = decryptMessage(clients.get(s)!['sessionKey'], message.toString());
        handleMessage(s, JSON.parse(decrypted));
      }
    }
  });

  s.on('error', (err) => {
    console.log('Error: ', err);
  });
});

const handleMessage = (s: net.Socket, data: Message): void => {
  if (data.type === MessageType.HELLO) {
    console.log(`Get HELLO message from: ${s.remoteAddress}:${s.remotePort}`);
    sendHelloMessage(s, data as HelloMessage);
    console.log(`Sent HELLO_SERVER to: ${s.remoteAddress}:${s.remotePort}`);
  } else if (data.type === MessageType.PREMASTER) {
    console.log(`Get encrypted premaster from client: ${s.remoteAddress}:${s.remotePort}`);
    handlePremaster(s, data as PremasterMessage);
  } else if (data.payload!['data'] === 'READY') {
    console.log('Sent to client READY');
    sendEncryptedServerReady(s);
  } else {
    console.log(data.payload!['data']);
  }
};

const sendHelloMessage = (s: net.Socket, data: HelloMessage) => {
  const serverRandom = crypto.randomBytes(32);
  clients.set(s, { serverRandom: serverRandom, clientRandom: Buffer.from(data.payload.random, 'base64') });

  const message: HelloServerMessage = {
    type: MessageType.HELLO_SERVER,
    payload: {
      ssl_certificate: serverCert.toString(),
      random: serverRandom.toString('base64'),
    },
  };
  const buffer = prepareMessage(JSON.stringify(message));

  s.write(buffer);
};

const handlePremaster = (s: net.Socket, data: PremasterMessage): void => {
  const encryptedPremaster = Buffer.from(data.payload.premaster, 'base64');
  const premaster = crypto.privateDecrypt(
    {
      key: serverPrivateKeyPem,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    encryptedPremaster,
  );
  const client = clients.get(s);
  console.log(`Generating session key for: ${s.remoteAddress}:${s.remotePort}`);
  const sessionKey = generateSessionKey(client!['clientRandom'], client!['serverRandom'], premaster);
  console.log(`Session key generated for: ${s.remoteAddress}:${s.remotePort}`);
  clients.set(s, { ...client!, sessionKey });
};

const sendEncryptedServerReady = (s: net.Socket): void => {
  const message: EncryptedMessage = {
    type: MessageType.ENCRYPTED_MESSAGE,
    payload: {
      data: 'READY',
    },
  };
  const encryptedMessage = encryptMessage(clients.get(s)!['sessionKey'], JSON.stringify(message));
  const buffer = prepareMessage(encryptedMessage);

  s.write(buffer);
};

server.listen(3000);
