import { Message } from './message.interface';
import { MessageType } from './message-type.enum';

export interface PremasterMessage extends Message {
  type: MessageType.PREMASTER;
  payload: {
    premaster: string;
  };
}
