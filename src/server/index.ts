import fs from 'node:fs';
import net from 'node:net';
import crypto from 'node:crypto';

import { Message } from '../types/message.interface';
import { MessageType } from '../types/message-type.enum';
import { HelloServerMessage } from '../types/hello-server-message.interface';
import { prepareMessage } from '../utils/send-message';

const serverCert = fs.readFileSync('certificates/server.crt');

const server = net.createServer((s: net.Socket) => {
  let buffer = Buffer.alloc(0);

  console.log(`Client connected: ${s.remoteAddress}:${s.remotePort}`);

  s.on('data', (chunk) => {
    const bufChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    buffer = Buffer.concat([buffer, bufChunk]);

    while (buffer.length >= 4) {
      const len = buffer.readUInt32BE(0);
      if (buffer.length < 4 + len) break;

      const message = buffer.subarray(4, 4 + len);
      buffer = buffer.subarray(4 + len);

      const data = JSON.parse(message.toString());
      handleMessage(s, data as Message);
    }
  });
});

const handleMessage = (s: net.Socket, data: Message): void => {
  if (data.type === MessageType.HELLO) {
    sendHelloMessage(s);
  }
};

const sendHelloMessage = (s: net.Socket) => {
  const serverRandom = crypto.randomBytes(32);
  const message: HelloServerMessage = {
    type: MessageType.HELLO_SERVER,
    payload: {
      ssl_certificate: serverCert.toString('base64'),
      random: serverRandom.toString('base64'),
    },
  };
  const buffer = prepareMessage(JSON.stringify(message));

  s.write(buffer);
};

server.listen(3000);
