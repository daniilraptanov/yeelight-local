import { isBrightness } from './schedule.ts';

export type LampStatus = {
  readonly power: 'on' | 'off' | null;
  readonly brightness: number | null;
};

export type LampCommand = {
  readonly method: 'get_prop' | 'set_power' | 'set_bright';
  readonly params: readonly (string | number)[];
};

export type LampController = {
  readStatus(): Promise<LampStatus>;
  setPower(on: boolean): Promise<void>;
  setBrightness(value: number, duration?: number): Promise<void>;
};

export const statusCommand: LampCommand = { method: 'get_prop', params: ['power', 'bright'] };

export function powerCommand(on: boolean): LampCommand {
  return { method: 'set_power', params: [on ? 'on' : 'off', 'sudden', 0] };
}

export function brightnessCommand(value: number, duration = 0): LampCommand {
  if (!isBrightness(value)) {
    throw new Error('Яскравість має бути цілим числом від 1 до 100%');
  }
  if (!Number.isInteger(duration) || (duration !== 0 && duration < 30)) {
    throw new Error('Плавний перехід має тривати щонайменше 30 мс');
  }
  return { method: 'set_bright', params: [value, duration ? 'smooth' : 'sudden', duration] };
}

export function parseStatus(result: unknown): LampStatus {
  if (!Array.isArray(result) || result.length !== 2) {
    throw new Error('Неповна відповідь лампи');
  }
  const [power, brightness] = result;
  if (power !== 'on' && power !== 'off' && power !== '') {
    throw new Error('Лампа повернула невідомий стан живлення');
  }
  if (brightness === '') {
    return { power: power || null, brightness: null };
  }
  if (typeof brightness !== 'string' || !/^\d{1,3}$/.test(brightness) ||
      !isBrightness(Number(brightness))) {
    throw new Error('Лампа повернула некоректну яскравість');
  }
  return { power: power || null, brightness: Number(brightness) };
}

const ipv4Octet = /^(?:0|[1-9]\d?|1\d{2}|2[0-4]\d|25[0-5])$/;
const privateIpv4Prefix = /^(?:10\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.168\.)/;

export function parseLocalAddress(input: unknown): string | null {
  if (typeof input !== 'string') {
    return null;
  }
  const address = input.trim();
  const octets = address.split('.');
  return privateIpv4Prefix.test(address) && octets.length === 4 &&
    octets.every(octet => ipv4Octet.test(octet)) ? address : null;
}

export function validateAddress(input: string): string {
  const address = parseLocalAddress(input);
  if (address === null) {
    throw new Error('Введи приватну IPv4-адресу лампи, наприклад 192.168.1.50');
  }
  return address;
}
