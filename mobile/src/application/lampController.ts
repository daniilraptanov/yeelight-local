import { createStore } from 'zustand/vanilla';

import {
  brightnessCommand, parseStatus, powerCommand, statusCommand,
} from '../domain/lamp.ts';
import type { LampCommand, LampController, LampStatus } from '../domain/lamp.ts';
import type { LightTransition } from '../domain/lighting.ts';
import { untilNextMinute } from '../domain/schedule.ts';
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
    setBrightness: (value, duration) => acknowledge(brightnessCommand(value, duration)),
  };

  return {
    address,
    run: <T>(action: (client: LampController) => Promise<T>) => serial(() => action(lamp)),
    close: () => transport.close(),
  };
}

const controllerStore = createStore<{ active: ReturnType<typeof makeController> | null; manualChanges: number }>()(
  () => ({ active: null, manualChanges: 0 }),
);

export const readManualChanges = () => controllerStore.getState().manualChanges;
export const recordManualChange = () => controllerStore.setState(({ manualChanges }) => ({
  manualChanges: manualChanges + 1,
}));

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

export async function applyTarget(
  lamp: LampController, target: LightTarget, fade: LightTransition['fade'], stillActive: () => boolean,
): Promise<LampStatus | undefined> {
  const current = await lamp.readStatus();
  if (!stillActive()) {
    return undefined;
  }
  if (target.power === 'off') {
    if (current.power !== 'off') {
      await lamp.setPower(false);
    }
    return { ...current, power: 'off' };
  }
  if (current.power !== 'on') {
    await lamp.setPower(true);
    if (!stillActive()) {
      return undefined;
    }
  }
  if (current.power !== 'on' || (!fade && current.brightness !== target.brightness)) {
    await lamp.setBrightness(target.brightness);
    if (!stillActive()) {
      return undefined;
    }
  }
  if (fade && (current.power !== 'on' || current.brightness !== fade.brightness)) {
    const duration = Math.max(30, Math.min(fade.duration, untilNextMinute(Date.now())));
    await lamp.setBrightness(fade.brightness, duration);
  }
  return target;
}
