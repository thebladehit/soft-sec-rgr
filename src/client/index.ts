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
import { EncryptedMessage } from '../types/encrypted-message.interface';
import { encryptMessage } from '../utils/encrypt-message';
import { decryptMessage } from '../utils/decrypt-message';

const rootCert = fs.readFileSync('certificates/root.crt', 'utf8');

let clientRandom: Buffer;
let premasterSecret: Buffer;
let serverRandom: Buffer;
let sessionKey: Buffer;

const client = net.createConnection(3000, '127.0.0.1', () => {
  console.log('Connected to server...');
  console.log('Starting handshake...');
  console.log('Sent HELLO message to server');
  sendHelloMessage();
});

let buffer = Buffer.alloc(0);

client.on('data', (chunk) => {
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
      handleMessage(client, data as Message);
    } catch (err) {
      console.log(`Message from server: ${message}`);
      const decrypted = decryptMessage(sessionKey, message.toString());
      handleMessage(client, JSON.parse(decrypted));
    }
  }
});

const handleMessage = (s: net.Socket, data: Message): void => {
  console.log(data);
  if (data.type === MessageType.HELLO_SERVER) {
    console.log('Get HELLO_SERVER message from server');
    return void handleHelloServerMessage(s, data as HelloServerMessage);
  } else if (data.payload!['data'] === 'READY') {
    console.log('Secure connection established!');
    process.stdin.on('data', (chunk) => {
      const message: EncryptedMessage = {
        type: MessageType.ENCRYPTED_MESSAGE,
        payload: {
          data: chunk.toString(),
        },
      };
      console.log('message', JSON.stringify(message));
      const encryptedMessage = encryptMessage(sessionKey, JSON.stringify(message));
      console.log(encryptedMessage);
      const buffer = prepareMessage(encryptedMessage);

      s.write(buffer);
    });
  }
};

const sendHelloMessage = (): void => {
  clientRandom = crypto.randomBytes(32);
  const message: HelloMessage = {
    type: MessageType.HELLO,
    payload: { random: clientRandom.toString('base64') },
  };
  const buffer = prepareMessage(JSON.stringify(message));

  client.write(buffer);
};

const handleHelloServerMessage = (s: net.Socket, data: HelloServerMessage): void => {
  if (isValidSSLCertificate(data.payload.ssl_certificate, rootCert)) {
    console.log('Server SSL certificate is valid');
    serverRandom = Buffer.from(data.payload.random, 'base64');
    console.log('Send encrypted premaster to server...');
    sendEncryptedPremaster(s, data as HelloServerMessage);
    console.log('Generating session key...');
    sessionKey = generateSessionKey(clientRandom, serverRandom, premasterSecret);
    console.log('Session key generated');
    console.log('Send encrypted READY message');
    sendEncryptedReadyMessage(s);
  } else {
    console.log('Server SSL certificate is invalid');
    console.log('Terminating connection...');
  }
};

const isValidSSLCertificate = (sslCertificate: string, rootCertificate: string): boolean => {
  try {
    const serverCert = new crypto.X509Certificate(sslCertificate);
    const rootCert = new crypto.X509Certificate(rootCertificate);

    const now = new Date();

    const serverValid = now >= new Date(serverCert.validFrom) && now <= new Date(serverCert.validTo);
    const rootValid = now >= new Date(rootCert.validFrom) && now <= new Date(rootCert.validTo);

    if (!serverValid || !rootValid) {
      return false;
    }

    return serverCert.verify(rootCert.publicKey);
  } catch (error) {
    return false;
  }
};

const sendEncryptedPremaster = (s: net.Socket, data: HelloServerMessage): void => {
  const serverCert = new crypto.X509Certificate(data.payload.ssl_certificate);
  const publicKey = serverCert.publicKey;

  premasterSecret = crypto.randomBytes(48);
  const encryptedPremaster = crypto.publicEncrypt(
    {
      key: publicKey,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    premasterSecret,
  );

  const message: PremasterMessage = {
    type: MessageType.PREMASTER,
    payload: {
      premaster: encryptedPremaster.toString('base64'),
    },
  };
  const buffer = prepareMessage(JSON.stringify(message));

  s.write(buffer);
};

const sendEncryptedReadyMessage = (s: net.Socket): void => {
  const message: EncryptedMessage = {
    type: MessageType.ENCRYPTED_MESSAGE,
    payload: {
      data: 'READY',
    },
  };
  const encryptedMessage = encryptMessage(sessionKey, JSON.stringify(message));
  const buffer = prepareMessage(encryptedMessage);

  s.write(buffer);
};
