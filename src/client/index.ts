import net from 'node:net';
import crypto from 'node:crypto';

import { HelloMessage } from '../types/hello-message.interface';
import { MessageType } from '../types/message-type.enum';
import { prepareMessage } from '../utils/send-message';
import { Message } from '../types/message.interface';

const client = net.createConnection(3000, '127.0.0.1', () => {
  console.log('Connected to server...');
  console.log('Starting handshake...');
  console.log('Sent HELLO message to server');
  sendHelloMessage();
});

let buffer = Buffer.alloc(0);

client.on('data', (chunk) => {
  const bufChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
  buffer = Buffer.concat([buffer, bufChunk]);

  while (buffer.length >= 4) {
    const len = buffer.readUInt32BE(0);
    if (buffer.length < 4 + len) break;

    const message = buffer.subarray(4, 4 + len);
    buffer = buffer.subarray(4 + len);

    const data = JSON.parse(message.toString());
    handleMessage(client, data as Message);
  }
});

const handleMessage = (s: net.Socket, data: Message): void => {
  console.log(data);
};

const sendHelloMessage = (): void => {
  const clientRandom = crypto.randomBytes(32);
  const message: HelloMessage = {
    type: MessageType.HELLO,
    payload: { random: clientRandom.toString('base64') },
  };
  const buffer = prepareMessage(JSON.stringify(message));

  client.write(buffer);
};
