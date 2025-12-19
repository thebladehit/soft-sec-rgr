import {Message} from "./message.interface";
import {MessageType} from "./message-type.enum";

export interface EncryptedMessage extends Message {
  type: MessageType.ENCRYPTED_MESSAGE;
  payload: {
    data: string;
  }
}