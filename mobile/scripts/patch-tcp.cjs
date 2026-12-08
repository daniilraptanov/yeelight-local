// Keep the 6.4.3 Android client usable across reconnects (upstream #241 and #248).
const fs = require('node:fs');
const path = require('node:path');

const directory = path.join(__dirname, '..', 'node_modules', 'react-native-tcp-socket',
  'android', 'src', 'main', 'java', 'com', 'asterinet', 'react', 'tcpsocket');

function replaceOnce(source, before, after) {
  if (source.includes(after)) {
    return source;
  }
  const position = source.indexOf(before);
  if (position === -1 || source.indexOf(before, position + before.length) !== -1) {
    throw new Error('Unexpected react-native-tcp-socket source. Review the Android client fixes.');
  }
  return source.slice(0, position) + after + source.slice(position + before.length);
}

const fixes = {
  'TcpSocketClient.java': [
    ['    public void startListening() {\n',
      '    public synchronized void startListening() {\n        if (listenExecutor.isShutdown()) return;\n'],
    ['    public void write(final int msgId, final byte[] data) {\n',
      '    public synchronized void write(final int msgId, final byte[] data) {\n' +
      '        if (writeExecutor.isShutdown()) {\n' +
      '            receiverListener.onError(getId(), new IOException("Attempted to write to closed socket"));\n' +
      '            return;\n        }\n'],
    ['    public void destroy() {\n', '    public synchronized void destroy() {\n'],
    ['            receiverListener.onClose(getId(), e);\n        }\n    }',
      '            receiverListener.onClose(getId(), e);\n        } finally {\n' +
      '            listenExecutor.shutdown();\n            writeExecutor.shutdown();\n        }\n    }'],
  ],
  'TcpSocketModule.java': [
    ['        TcpSocketClient socketClient = getTcpClient(cId);\n        byte[] data',
      '        TcpSocket socket = socketMap.get(cId);\n' +
      '        if (!(socket instanceof TcpSocketClient)) {\n' +
      '            tcpEvtListener.onError(cId, new IOException("Attempted to write to closed socket"));\n' +
      '            return;\n        }\n        TcpSocketClient socketClient = (TcpSocketClient) socket;\n' +
      '        byte[] data'],
    ['                TcpSocketClient socketClient = getTcpClient(cId);\n                socketClient.destroy();',
      '                TcpSocket socket = socketMap.get(cId);\n' +
      '                if (socket instanceof TcpSocketClient && socketMap.remove(cId, socket)) {\n' +
      '                    ((TcpSocketClient) socket).destroy();\n                }'],
  ],
};

const sources = Object.entries(fixes).map(([name, replacements]) => {
  const file = path.join(directory, name);
  const original = fs.readFileSync(file, 'utf8');
  const normalized = original.replace(/\r\n/g, '\n');
  return [file, original, replacements.reduce(
    (source, [before, after]) => replaceOnce(source, before, after), normalized,
  )];
});

for (const [file, original, fixed] of sources) {
  if (original !== fixed) {
    fs.writeFileSync(file, fixed);
  }
}
