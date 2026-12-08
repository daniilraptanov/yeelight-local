import TcpSocket from 'react-native-tcp-socket';

import { validateAddress } from '../domain/lamp.ts';
import type { LampCommand } from '../domain/lamp.ts';
import { emptyReceiveWindow, encodeCommand, parseReply, receiveFrames } from './frames.ts';

const port = 55443;
const connectTimeout = 3_000;
const replyTimeout = 3_000;

type Socket = InstanceType<typeof TcpSocket.Socket>;
type Pending = {
  id: number;
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

type Connection = {
  socket: Socket;
  ready: Promise<void>;
  stop: (error: Error) => void;
};

export class ReplyTimeout extends Error {
  constructor() {
    super('Лампа не підтвердила команду');
    this.name = 'ReplyTimeout';
  }
}

export function createTcpTransport(address: string) {
  const host = validateAddress(address);
  const transport: {
    connection?: Connection;
    closed: boolean;
    requestId: number;
    pending?: Pending;
  } = { closed: false, requestId: 0 };

  function takePending(): Pending | undefined {
    const active = transport.pending;
    transport.pending = undefined;
    if (active) {
      clearTimeout(active.timer);
    }
    return active;
  }

  function openConnection(): Connection {
    const socket = new TcpSocket.Socket();
    const stream = { window: emptyReceiveWindow, connected: false };
    const handshake: { resolve?: () => void; reject?: (error: Error) => void } = {};
    const ready = new Promise<void>((resolve, reject) => {
      handshake.resolve = resolve;
      handshake.reject = reject;
    });
    const connectTimer = setTimeout(
      () => stop(new Error('Не вдалося підключитися до лампи вчасно')),
      connectTimeout + 1_000,
    );
    const current: Connection = { socket, ready, stop };
    transport.connection = current;

    function stop(error: Error) {
      if (transport.connection !== current) {
        return;
      }
      transport.connection = undefined;
      clearTimeout(connectTimer);
      handshake.reject?.(error);
      takePending()?.reject(error);
      socket.destroy();
    }

    socket.on('error', () => stop(new Error(stream.connected
      ? 'З’єднання з лампою перервано'
      : 'Не вдалося підключитися до лампи')));
    socket.on('close', () => stop(new Error('Лампа закрила з’єднання')));
    socket.on('data', (chunk) => {
      if (transport.connection !== current) {
        return;
      }
      try {
        const frames = receiveFrames(stream.window, chunk.toString(), chunk.length, performance.now());
        stream.window = frames.window;
        for (const line of frames.lines) {
          const reply = parseReply(line);
          if (!reply || reply.id !== transport.pending?.id) {
            continue;
          }
          const active = takePending();
          if ('error' in reply) {
            active?.reject(new Error('Лампа відхилила команду'));
          } else {
            active?.resolve(reply.result);
          }
        }
      } catch {
        stop(new Error('Некоректна відповідь лампи'));
      }
    });
    socket.connect({ host, port, connectTimeout }, () => {
      if (transport.connection === current) {
        stream.connected = true;
        clearTimeout(connectTimer);
        handshake.resolve?.();
      }
    });
    return current;
  }

  async function request(command: LampCommand): Promise<unknown> {
    if (transport.closed) {
      throw new Error('З’єднання з лампою закрито');
    }
    const current = transport.connection ?? openConnection();
    await current.ready;
    if (transport.connection !== current || current.socket.destroyed) {
      throw new Error('З’єднання з лампою закрито');
    }
    if (transport.pending) {
      throw new Error('Попередня команда ще очікує відповіді');
    }
    const id = ++transport.requestId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => current.stop(new ReplyTimeout()), replyTimeout);
      transport.pending = { id, resolve, reject, timer };
      try {
        current.socket.write(encodeCommand(id, command), 'utf8');
      } catch {
        current.stop(new Error('Не вдалося надіслати команду лампі'));
      }
    });
  }

  return {
    request,
    close: () => {
      transport.closed = true;
      transport.connection?.stop(new Error('З’єднання з лампою закрито'));
    },
  };
}
