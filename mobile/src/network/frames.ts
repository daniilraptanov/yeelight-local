import type { LampCommand } from '../domain/lamp.ts';

const delimiter = '\r\n';
const maxFrameLength = 8192;
const receiveWindowMs = 1000;
const maxWindowBytes = 64 * 1024;
const maxWindowFrames = 128;

type ReceiveWindow = Readonly<{ startedAt: number; bytes: number; frames: number; rest: string }>;

export const emptyReceiveWindow: ReceiveWindow = { startedAt: 0, bytes: 0, frames: 0, rest: '' };

export function appendFrames(buffer: string, chunk: string): { lines: string[]; rest: string } {
  const lines = (buffer + chunk).split(delimiter);
  const rest = lines.pop() ?? '';
  if (rest.length > maxFrameLength || lines.some(line => line.length > maxFrameLength)) {
    throw new Error('Відповідь лампи завелика');
  }
  return { lines, rest };
}

export function receiveFrames(previous: ReceiveWindow, chunk: string, byteLength: number, now: number) {
  const window = now - previous.startedAt < receiveWindowMs
    ? previous
    : { ...emptyReceiveWindow, startedAt: now };
  const bytes = window.bytes + byteLength;
  if (bytes > maxWindowBytes) {
    throw new Error('Забагато даних від лампи');
  }
  const { lines, rest } = appendFrames(previous.rest, chunk);
  const frames = window.frames + lines.length;
  if (frames > maxWindowFrames) {
    throw new Error('Забагато повідомлень від лампи');
  }
  return { lines, window: { startedAt: window.startedAt, bytes, frames, rest } };
}

export function encodeCommand(id: number, command: LampCommand): string {
  return JSON.stringify({ id, ...command }) + delimiter;
}

export function parseReply(line: string): { id: number; result?: unknown; error?: unknown } | null {
  const value: unknown = JSON.parse(line);
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Некоректна відповідь лампи');
  }
  if ('method' in value && value.method === 'props' && !('id' in value)) {
    return null;
  }
  if (!('id' in value) || typeof value.id !== 'number' || !Number.isSafeInteger(value.id)) {
    throw new Error('У відповіді лампи відсутній номер команди');
  }
  if ('error' in value) {
    return { id: value.id, error: value.error };
  }
  if ('result' in value) {
    return { id: value.id, result: value.result };
  }
  throw new Error('У відповіді лампи відсутній результат');
}
