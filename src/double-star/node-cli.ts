import * as readline from 'node:readline';
import { NODE_COUNT, assertValidNodeId } from './graph.js';
import { DoubleStarNode } from './star-node.js';

const parseArgs = (): number => {
  const argv = process.argv.slice(2);
  let id: number | undefined;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith('--id=')) id = parseInt(a.slice(5), 10);
    else if (a === '--id') id = parseInt(argv[++i]!, 10);
  }
  if (id === undefined || Number.isNaN(id)) throw new Error('Вкажіть --id=<0..7>');
  assertValidNodeId(id);
  return id;
};

const parseSendLine = (line: string): { dest: number; text: string } | null => {
  const t = line.trim();
  if (!t) return null;
  const sp = t.indexOf(' ');
  if (sp < 0) return null;
  const ds = t.slice(0, sp);
  const dest = parseInt(ds, 10);
  if (!Number.isInteger(dest) || ds !== String(dest)) return null;
  if (dest < 0 || dest >= NODE_COUNT) {
    throw new Error(`одержувач 0..${NODE_COUNT - 1}`);
  }
  return { dest, text: t.slice(sp + 1) };
};

const interactive = (node: DoubleStarNode, nodeId: number) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const p = `[node ${nodeId}] `;
  process.once('SIGINT', () => {
    console.log('');
    rl.close();
  });
  const ask = (): void => {
    rl.question(p, (line) => {
      const c = line.trim().toLowerCase();
      if (c === 'quit' || c === 'exit') {
        rl.close();
        return;
      }
      if (c === 'help' || c === '?') {
        console.log(`\n${p}<id> <текст> — надіслати; help; quit\n`);
        ask();
        return;
      }
      try {
        const parsed = parseSendLine(line);
        if (!parsed) {
          console.log('Формат: <id> <текст>  (наприклад: 5 Привіт)');
        } else {
          node.sendTo(parsed.dest, parsed.text);
        }
      } catch (e) {
        console.error(e instanceof Error ? e.message : e);
      }
      ask();
    });
  };
  rl.on('close', () => void node.stop().then(() => process.exit(0)));
  console.log(`Інтерактив: ${p}<id> <текст> | help | quit`);
  ask();
};

void (async () => {
  const id = parseArgs();
  const node = new DoubleStarNode(id);
  await node.start();
  if (!process.stdin.isTTY) {
    console.log('Не TTY: нода працює до SIGINT');
    process.on('SIGINT', () => void node.stop().then(() => process.exit(0)));
    return;
  }
  interactive(node, id);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
