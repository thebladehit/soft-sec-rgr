import { MessageType } from './message-type.enum';

export interface Message {
  type: MessageType;
  payload?: Object;
}
