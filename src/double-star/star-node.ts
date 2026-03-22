import * as net from 'node:net';
import {
  assertValidNodeId,
  neighborsOf,
  nextHop,
  shouldInitiateConnection,
  BASE_LISTEN_PORT,
  MAX_PAYLOAD_BYTES,
  type RouteFn,
} from './graph.js';
import { encodeFrame, tryParseFrames, type Frame } from './protocol.js';

const listen = (id: number) => BASE_LISTEN_PORT + id;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const buf = (c: Buffer | string) => (typeof c === 'string' ? Buffer.from(c, 'utf8') : c);

export class DoubleStarNode {
  private readonly sockets = new Map<number, net.Socket>();
  private readonly inbound = new Map<net.Socket, Buffer>();

  private readonly log = (m: string) => {
    console.log(`[node ${this.nodeId}] ${m}`);
  };

  private readonly drop = (sock: net.Socket) => {
    this.inbound.delete(sock);
    for (const [k, v] of this.sockets) {
      if (v === sock) this.sockets.delete(k);
    }
  };

  private readonly dispatch = (frame: Frame) => {
    if (frame.dest === this.nodeId) {
      this.log(
        `отримано від ${frame.src} (${frame.payload.length} B): ${frame.payload.toString('utf8')}`,
      );
      return;
    }
    const hop = this.route(this.nodeId, frame.dest);
    if (hop == null) return;
    const s = this.sockets.get(hop);
    if (!s?.writable) {
      this.log(`немає каналу до ${hop}`);
      return;
    }
    s.write(encodeFrame(frame.dest, frame.src, frame.payload));
    this.log(`переслано → ${hop} (dest=${frame.dest})`);
  };

  private readonly feed = (sock: net.Socket, chunk: Buffer) => {
    const prev = this.inbound.get(sock) ?? Buffer.alloc(0);
    const { frames, rest } = tryParseFrames(Buffer.concat([prev, chunk]));
    this.inbound.set(sock, rest);
    frames.forEach((f) => this.dispatch(f));
  };

  private readonly attachReader = (sock: net.Socket) => {
    this.inbound.set(sock, Buffer.alloc(0));
    sock.on('data', (d) => this.feed(sock, buf(d)));
    sock.once('close', () => this.drop(sock));
    sock.once('error', () => this.drop(sock));
  };

  private readonly register = (nid: number, sock: net.Socket) => {
    const old = this.sockets.get(nid);
    if (old && old !== sock) old.destroy();
    this.sockets.set(nid, sock);
  };

  private readonly connectOut = (nid: number, p: number) =>
    new Promise<void>((resolve, reject) => {
      const s = net.createConnection({ host: '127.0.0.1', port: p }, () => {
        s.write(Buffer.from([this.nodeId & 0xff]));
        this.register(nid, s);
        this.attachReader(s);
        this.log(`з'єднано з нодою ${nid} (outbound)`);
        resolve();
      });
      s.once('error', reject);
    });

  private readonly onInbound = (socket: net.Socket) => {
    const q: Buffer[] = [];
    let done = false;
    const onData = (data: Buffer | string) => {
      if (done) return;
      q.push(buf(data));
      const b = Buffer.concat(q);
      if (b.length < 1) return;
      const nid = b.readUInt8(0);
      const tail = b.length > 1 ? b.subarray(1) : Buffer.alloc(0);
      q.length = 0;
      done = true;
      socket.off('data', onData);
      this.register(nid, socket);
      this.attachReader(socket);
      this.log(`з'єднано з нодою ${nid} (inbound)`);
      if (tail.length) this.feed(socket, tail);
    };
    socket.on('data', onData);
  };

  private readonly server = net.createServer((s) => this.onInbound(s));

  constructor(
    private readonly nodeId: number,
    private readonly route: RouteFn = nextHop,
  ) {
    assertValidNodeId(nodeId);
  }

  async start(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(listen(this.nodeId), '127.0.0.1', () => {
        this.server.off('error', reject);
        this.log(`слухаю 127.0.0.1:${listen(this.nodeId)}`);
        resolve();
      });
    });
    await sleep(300);
    const outs = neighborsOf(this.nodeId).filter((n) => shouldInitiateConnection(this.nodeId, n));
    await Promise.all(
      outs.map(async (nid) => {
        for (let i = 0; i < 40; i++) {
          try {
            await this.connectOut(nid, listen(nid));
            return;
          } catch {
            await sleep(150);
          }
        }
        throw new Error(`[node ${this.nodeId}] не вдалося підключитися до ${nid}`);
      }),
    );
  }

  sendTo(dest: number, text: string): void {
    assertValidNodeId(dest);
    const payload = Buffer.from(text, 'utf8');
    if (payload.length > MAX_PAYLOAD_BYTES) {
      throw new Error(`Повідомлення > ${MAX_PAYLOAD_BYTES} B`);
    }
    const hop = this.route(this.nodeId, dest);
    if (hop == null) {
      this.dispatch({ dest, src: this.nodeId, payload });
      return;
    }
    const s = this.sockets.get(hop);
    if (!s?.writable) throw new Error(`Немає з'єднання з next-hop ${hop}`);
    s.write(encodeFrame(dest, this.nodeId, payload));
    this.log(`відправлено до ${dest} через ${hop} (${payload.length} B)`);
  }

  async stop(): Promise<void> {
    this.sockets.forEach((s) => s.destroy());
    this.sockets.clear();
    await new Promise<void>((r) => this.server.close(() => r()));
  }
}
