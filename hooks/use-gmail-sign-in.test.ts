import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, renderHook } from '@testing-library/react-native';

const mockPromptAsync = jest.fn(async () => ({ type: 'dismiss' }));
const mockOpenAuthSessionAsync = jest.fn<(url: string, redirectUrl: string) => Promise<{ type: string; url?: string }>>();

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { executionEnvironment: 'storeClient' },
  ExecutionEnvironment: { Bare: 'bare', Standalone: 'standalone', StoreClient: 'storeClient' },
}));

jest.mock('expo-auth-session/providers/google', () => ({
  useAuthRequest: () => [null, null, mockPromptAsync],
  discovery: { authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth' },
}));

jest.mock('expo-auth-session', () => {
  class MockAuthRequest {
    state = 'expected-state';
    redirectUri: string;
    constructor(mockConfig: { redirectUri: string }) {
      this.redirectUri = mockConfig.redirectUri;
    }
    async makeAuthUrlAsync() {
      return `https://accounts.google.com/auth?redirect_uri=${this.redirectUri}`;
    }
    parseReturnUrl(url: string) {
      const params = new URLSearchParams(url.split('#')[1] ?? '');
      if (params.get('state') !== this.state) return { type: 'error', authentication: null };
      const token = params.get('access_token');
      return { type: 'success', authentication: token ? { accessToken: token } : null };
    }
  }
  return { AuthRequest: MockAuthRequest, ResponseType: { Token: 'token' } };
});

jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: (url: string, redirectUrl: string) => mockOpenAuthSessionAsync(url, redirectUrl),
}));

import { GOOGLE_EXPO_GO_CALLBACK_URL, GOOGLE_EXPO_GO_RELAY_URI } from '@/constants/googleConfig';

import { useGmailSignIn } from './use-gmail-sign-in';

async function setup() {
  const onAccessToken = jest.fn();
  const onError = jest.fn();
  const { result } = await renderHook(() => useGmailSignIn({ onAccessToken, onError }));
  return { result, onAccessToken, onError };
}

describe('useGmailSignIn in Expo Go on iOS', () => {
  beforeEach(() => {
    mockPromptAsync.mockClear();
    mockOpenAuthSessionAsync.mockReset();
  });

  test('goes through the relay page and hands back the token from the fragment', async () => {
    mockOpenAuthSessionAsync.mockResolvedValue({
      type: 'success',
      url: `${GOOGLE_EXPO_GO_CALLBACK_URL}#access_token=tok123&state=expected-state`,
    });
    const { result, onAccessToken, onError } = await setup();

    expect(result.current.ready).toBe(true);
    await act(() => result.current.signIn());

    expect(mockPromptAsync).not.toHaveBeenCalled();
    const [authUrl, callbackUrl] = mockOpenAuthSessionAsync.mock.calls[0];
    expect(authUrl).toContain(GOOGLE_EXPO_GO_RELAY_URI);
    expect(callbackUrl).toBe(GOOGLE_EXPO_GO_CALLBACK_URL);
    expect(onAccessToken).toHaveBeenCalledWith('tok123');
    expect(onError).not.toHaveBeenCalled();
  });

  test('rejects a response whose state does not match', async () => {
    mockOpenAuthSessionAsync.mockResolvedValue({
      type: 'success',
      url: `${GOOGLE_EXPO_GO_CALLBACK_URL}#access_token=tok123&state=forged`,
    });
    const { result, onAccessToken, onError } = await setup();

    await act(() => result.current.signIn());

    expect(onAccessToken).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  test('does nothing when the user closes the sign-in sheet', async () => {
    mockOpenAuthSessionAsync.mockResolvedValue({ type: 'cancel' });
    const { result, onAccessToken, onError } = await setup();

    await act(() => result.current.signIn());

    expect(onAccessToken).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});
