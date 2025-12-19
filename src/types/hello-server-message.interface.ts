import { Message } from './message.interface';
import { MessageType } from './message-type.enum';

export interface HelloServerMessage extends Message {
  type: MessageType.HELLO_SERVER;
  payload: {
    random: string;
    ssl_certificate: string;
  };
}
