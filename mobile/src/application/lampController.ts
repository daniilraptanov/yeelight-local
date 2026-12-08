import { createStore } from 'zustand/vanilla';

import {
  brightnessCommand, parseStatus, powerCommand, statusCommand,
} from '../domain/lamp.ts';
import type { LampCommand, LampController, LampStatus } from '../domain/lamp.ts';
import type { LightTarget } from '../domain/schedule.ts';
import { createTcpTransport } from '../network/tcpTransport.ts';

function makeController(address: string) {
  const transport = createTcpTransport(address);
  const queue: { tail: Promise<unknown> } = { tail: Promise.resolve() };

  function serial<T>(action: () => Promise<T>): Promise<T> {
    const next = queue.tail.then(action);
    queue.tail = next.catch(() => undefined);
    return next;
  }

  async function acknowledge(command: LampCommand): Promise<void> {
    const result = await transport.request(command);
    if (!Array.isArray(result) || result.length !== 1 || result[0] !== 'ok') {
      throw new Error('Лампа не підтвердила команду');
    }
  }

  const lamp: LampController = {
    readStatus: async () => parseStatus(await transport.request(statusCommand)),
    setPower: on => acknowledge(powerCommand(on)),
    setBrightness: value => acknowledge(brightnessCommand(value)),
  };

  return {
    address,
    run: <T>(action: (client: LampController) => Promise<T>) => serial(() => action(lamp)),
    close: () => transport.close(),
  };
}

const controllerStore = createStore<{ active: ReturnType<typeof makeController> | null }>()(
  () => ({ active: null }),
);

export function withLamp<T>(address: string, action: (lamp: LampController) => Promise<T>): Promise<T> {
  const { active } = controllerStore.getState();
  if (active?.address === address) {
    return active.run(action);
  }
  active?.close();
  const controller = makeController(address);
  controllerStore.setState({ active: controller });
  return controller.run(action);
}

export function closeLamp(): void {
  const { active } = controllerStore.getState();
  controllerStore.setState({ active: null });
  active?.close();
}

export async function applyTarget(lamp: LampController, target: LightTarget): Promise<LampStatus> {
  const current = await lamp.readStatus();
  if (target.power === 'off') {
    if (current.power !== 'off') {
      await lamp.setPower(false);
    }
    return { ...current, power: 'off' };
  }
  if (current.power !== 'on') {
    await lamp.setPower(true);
  }
  if (current.power !== 'on' || current.brightness !== target.brightness) {
    await lamp.setBrightness(target.brightness);
  }
  return target;
}
