import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { vi } from 'vitest';

/** Until the end of the test. Timers go on as they do. */
export function setToday(date: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${date}T12:00:00`) });
}

/** In the calendar that is open. The month must be one that follows the one it shows. */
export async function pressDay(user: UserEvent, date: string) {
  const find = () =>
    within(screen.getByRole('grid'))
      .getAllByRole('button')
      .find((button) => button.dataset['date'] === date);
  for (let months = 0; !find() && months < 12; months++) {
    await user.click(screen.getByRole('button', { name: '다음 달' }));
  }
  const day = find();
  if (!day) throw new Error(`No ${date} in the calendar`);
  await user.click(day);
}

export async function chooseDates(user: UserEvent, first: string, last: string) {
  await pressDay(user, first);
  await pressDay(user, last);
  await user.click(screen.getByRole('button', { name: '이 날짜로 정하기' }));
}
