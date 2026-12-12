export type CaffeineOffsets = Readonly<{
  startMinutes: number;
  endMinutes: number;
}>;

export const defaultCaffeineOffsets: CaffeineOffsets = { startMinutes: 90, endMinutes: 360 };

export function validateCaffeineOffsets(offsets: CaffeineOffsets): CaffeineOffsets {
  const { startMinutes, endMinutes } = offsets;
  if (!Number.isInteger(startMinutes) || !Number.isInteger(endMinutes) ||
      startMinutes < 0 || endMinutes <= startMinutes || endMinutes > 1_440) {
    throw new Error('Вкажи цілі хвилини від 0 до 1440. Дедлайн має бути пізніше за початок.');
  }
  return offsets;
}

export function caffeineWindow(wakeAt: number | null, offsets: CaffeineOffsets) {
  if (wakeAt === null || !Number.isFinite(wakeAt)) {
    return null;
  }
  return {
    startsAt: wakeAt + offsets.startMinutes * 60_000,
    endsAt: wakeAt + offsets.endMinutes * 60_000,
  };
}
