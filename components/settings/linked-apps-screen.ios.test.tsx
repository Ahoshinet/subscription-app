import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import React from 'react';
import { Alert, Linking, StyleSheet } from 'react-native';

import { ApiError, linkedAppApi, type LinkedApp } from '@/lib/api';

import LinkedAppsScreen from './linked-apps-screen.ios';
import { LINK_CODE_LIFETIME_MS, LINK_POLL_INTERVAL_MS } from './use-linked-apps';

// Without the extension Jest would resolve this to the iOS screen as well.
const { default: DefaultLinkedAppsScreen } = jest.requireActual<{ default: React.ComponentType }>(
  './linked-apps-screen.tsx',
);

let mockScreenOptions: Record<string, unknown> | undefined;

jest.mock('expo-router', () => ({
  Stack: {
    Screen: ({ options }: { options: Record<string, unknown> }) => {
      mockScreenOptions = options;
      return null;
    },
  },
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('react-i18next', () => {
  const t = (key: string, values?: Record<string, string>) =>
    values ? `${key}:${Object.values(values).join(',')}` : key;
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) };
});
jest.mock('@/hooks/use-color-scheme', () => ({ useColorScheme: () => 'dark' }));
jest.mock('@/lib/api', () => {
  class MockApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  }
  return {
    ApiError: MockApiError,
    linkedAppApi: { getAll: jest.fn(), createCode: jest.fn(), delete: jest.fn() },
  };
});

const api = jest.mocked(linkedAppApi);
const bot: LinkedApp = {
  id: 'app-1',
  name: 'Bot',
  created_at: '2026-12-01T00:00:00Z',
  last_used_at: null,
};
const other: LinkedApp = { ...bot, id: 'app-2', name: 'Other' };

const advance = (ms: number) => act(async () => {
  await jest.advanceTimersByTimeAsync(ms);
});
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await advance(0);
};
const confirmUnlink = async () => {
  await press('linked_apps.unlink_label:Bot');
  const buttons = jest.mocked(Alert.alert).mock.calls[0][2];
  await act(async () => buttons?.[1].onPress?.());
  await advance(0);
};

describe.each([
  ['iOS', LinkedAppsScreen],
  ['default', DefaultLinkedAppsScreen],
])('linked apps screen (%s)', (_platform, Screen) => {
  const open = async () => {
    await render(<Screen />);
    await advance(0);
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    api.getAll.mockReset().mockResolvedValue([bot]);
    api.createCode.mockReset().mockResolvedValue({
      code: 'ABCDE-FGH23',
      expires_at: '2000-01-01T00:00:00Z',
    });
    api.delete.mockReset().mockResolvedValue();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('counts a code down independently of the device clock and expires it', async () => {
    await open();
    await press('linked_apps.issue_code');

    expect(screen.getByText('ABCDE-FGH23')).toBeTruthy();
    expect(screen.getByText('linked_apps.expires_in:5:00')).toBeTruthy();
    await advance(61_000);
    expect(screen.getByText('linked_apps.expires_in:3:59')).toBeTruthy();
    await advance(LINK_CODE_LIFETIME_MS);
    expect(screen.queryByText('ABCDE-FGH23')).toBeNull();

    // Polling stops together with the code.
    const calls = api.getAll.mock.calls.length;
    await advance(LINK_POLL_INTERVAL_MS * 3);
    expect(api.getAll).toHaveBeenCalledTimes(calls);
  });

  test('copies the code', async () => {
    jest.mocked(Clipboard.setStringAsync).mockResolvedValue(true);
    await open();
    await press('linked_apps.issue_code');
    await press('linked_apps.copy');

    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('ABCDE-FGH23');
    expect(screen.getByText('linked_apps.copied')).toBeTruthy();
  });

  test('shows a newly linked app and hides its used code', async () => {
    api.getAll.mockResolvedValue([]);
    await open();
    expect(screen.getByText('linked_apps.empty')).toBeTruthy();
    await press('linked_apps.issue_code');

    api.getAll.mockResolvedValue([bot]);
    await advance(LINK_POLL_INTERVAL_MS);

    expect(screen.getByText('Bot')).toBeTruthy();
    expect(screen.queryByText('ABCDE-FGH23')).toBeNull();
  });

  test('explains rate limiting when a code cannot be issued', async () => {
    api.createCode.mockRejectedValue(new ApiError('busy', 429));
    await open();
    await press('linked_apps.issue_code');

    expect(Alert.alert).toHaveBeenCalledWith('common.error', 'linked_apps.error_rate_limited');
  });

  test.each([
    ['succeeds', null, true],
    ['finds it already unlinked', new ApiError('missing', 404), true],
    ['fails', new Error('offline'), false],
  ])('unlinks only after confirmation: %s', async (_name, error, removed) => {
    if (error) api.delete.mockRejectedValue(error);
    await open();
    await press('linked_apps.unlink_label:Bot');
    expect(api.delete).not.toHaveBeenCalled();
    jest.mocked(Alert.alert).mockClear();
    await confirmUnlink();

    expect(api.delete).toHaveBeenCalledWith('app-1');
    expect(screen.queryByText('Bot') === null).toBe(removed);
  });

  test('links to What is bot and its legal documents', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();
    await open();
    for (const name of ['about_bot', 'bot_terms', 'bot_privacy']) {
      await fireEvent.press(screen.getByRole('link', { name: `linked_apps.${name}` }));
    }
    expect(openURL.mock.calls.flat()).toEqual([
      'https://labs.ahoshi.net/projects/whatisbot',
      'https://bot.ahoshi.net/legal/whatisbot/terms-of-service',
      'https://bot.ahoshi.net/legal/whatisbot/privacy-policy',
    ]);

    openURL.mockRejectedValueOnce(new Error('no browser'));
    await fireEvent.press(screen.getByRole('link', { name: 'linked_apps.about_bot' }));
    await advance(0);
    expect(Alert.alert).toHaveBeenCalledWith('common.error', 'linked_apps.error_open_link');
  });

  test('offers a retry when the list cannot be loaded', async () => {
    api.getAll.mockRejectedValueOnce(new Error('offline'));
    await open();
    expect(screen.queryByText('linked_apps.empty')).toBeNull();
    await press('linked_apps.retry');

    expect(screen.getByText('Bot')).toBeTruthy();
    expect(screen.queryByText('linked_apps.error_load')).toBeNull();
  });
});

test('covers the default screen separately from the iOS one', () => {
  expect(DefaultLinkedAppsScreen).not.toBe(LinkedAppsScreen);
});

test('follows the iOS settings surface and separator rules', async () => {
  api.getAll.mockReset().mockResolvedValue([bot, other]);
  await render(<LinkedAppsScreen />);

  const list = StyleSheet.flatten((await screen.findByTestId('ios-linked-apps-list')).props.style);
  expect(list).toEqual(expect.objectContaining({ backgroundColor: '#1C1C1E', borderRadius: 16 }));
  expect(list.borderWidth).toBeUndefined();
  expect(mockScreenOptions?.headerShadowVisible).toBe(false);
  expect(screen.queryByText('linked_apps.list_title')).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('ios-linked-apps-separator-app-1').props.style))
    .toEqual(expect.objectContaining({ left: 16, right: 16 }));
  expect(screen.queryByTestId('ios-linked-apps-separator-app-2')).toBeNull();
});
