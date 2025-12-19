import { Message } from './message.interface';
import { MessageType } from './message-type.enum';

export interface HelloMessage extends Message {
  type: MessageType.HELLO;
  payload: {
    random: string;
  };
}
