import { screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { mockApi } from '../test/api';
import { picks } from '../test/fixtures';
import { renderApp } from '../test/renderApp';

it('has the name in the title, and a logo that leads to the start page', async () => {
  mockApi({ '/picks': () => picks([]) });
  const { user, url } = renderApp('/city/가상시/saved');
  await waitFor(() => {
    expect(document.title).toBe('저장한 곳 - 오로라');
  });
  await user.click(screen.getByRole('link', { name: '오로라 첫 화면' }));
  await waitFor(() => {
    expect(document.title).toBe('오로라 - 당신의 여행 나침반');
  });
  expect(url()).toBe('/city/타이베이');
});
