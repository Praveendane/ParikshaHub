let overrideTime: Date | null = null;

export function now(): Date {
  return overrideTime ? new Date(overrideTime) : new Date();
}

export function setTime(date: Date | null): void {
  overrideTime = date;
}