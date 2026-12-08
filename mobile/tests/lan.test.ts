import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { parseStatus, statusCommand, validateAddress } from '../src/domain/lamp.ts';
import {
  appendFrames, emptyReceiveWindow, encodeCommand, parseReply, receiveFrames,
} from '../src/network/frames.ts';

test('joins partial TCP frames and accepts a notification before the command reply', () => {
  const first = appendFrames('', '{"method":"props","params":{"power":"on"}}\r');
  assert.deepEqual(first.lines, []);
  const second = appendFrames(first.rest, '\n{"id":1,"result":["on","50"]}\r\n');
  assert.equal(second.rest, '');
  assert.equal(parseReply(second.lines[0]), null);
  assert.deepEqual(parseReply(second.lines[1]), { id: 1, result: ['on', '50'] });
  assert.equal(encodeCommand(1, statusCommand),
    '{"id":1,"method":"get_prop","params":["power","bright"]}\r\n');
});

test('bounds unfinished messages and validates lamp data', () => {
  assert.throws(() => appendFrames('', 'x'.repeat(8193)));
  assert.throws(() => parseReply('{"result":["ok"]}'));
  assert.throws(() => parseStatus(['on', '0']));
  assert.deepEqual(parseStatus(['off', '']), { power: 'off', brightness: null });
  assert.equal(validateAddress(' 192.168.1.50 '), '192.168.1.50');
  assert.throws(() => validateAddress('https://example.org'));
});

test('accepts only canonical private IPv4 addresses', () => {
  for (const address of ['10.0.0.1', '172.16.1.1', '172.31.255.254', '192.168.1.50']) {
    assert.equal(validateAddress(address), address);
  }
  for (const address of [
    '172.15.1.1', '172.32.1.1', '192.169.1.1', '127.0.0.1', '192.168.1.256',
    '192.168.1.001', '192.168.1.50:55443', '::1', 'example.org',
  ]) {
    assert.throws(() => validateAddress(address));
  }
});

test('counts incoming bytes and frames per window and keeps split frames across windows', () => {
  const notification = '{"method":"props"}\r\n';
  const batch = notification.repeat(80);
  const first = receiveFrames(emptyReceiveWindow, batch, batch.length, 900);
  assert.throws(() => receiveFrames(first.window, batch, batch.length, 950), /повідомлень/);
  assert.equal(receiveFrames(first.window, batch, batch.length, 1000).lines.length, 80);

  const largeFrame = notification.trimEnd().padEnd(8190) + '\r\n';
  const fullWindow = Array.from({ length: 8 }, () => largeFrame).reduce(
    (window, frame) => receiveFrames(window, frame, frame.length, 900).window,
    emptyReceiveWindow,
  );
  assert.throws(
    () => receiveFrames(fullWindow, notification, notification.length, 950),
    /даних/,
  );

  const start = '{"id":1,';
  const end = '"result":["ok"]}\r\n';
  const partial = receiveFrames(first.window, start, start.length, 990);
  const reply = receiveFrames(partial.window, end, end.length, 1000);
  assert.deepEqual(parseReply(reply.lines[0]), { id: 1, result: ['ok'] });
});
