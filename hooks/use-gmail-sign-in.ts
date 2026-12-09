import { AuthRequest, ResponseType } from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import {
  GOOGLE_ANDROID_CLIENT_ID,
  GOOGLE_DEV_REDIRECT_URI,
  GOOGLE_EXPO_GO_CALLBACK_URL,
  GOOGLE_EXPO_GO_RELAY_URI,
  GOOGLE_IOS_CLIENT_ID,
  GOOGLE_IOS_REDIRECT_URI,
  GOOGLE_WEB_CLIENT_ID,
} from '@/constants/googleConfig';

const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.readonly'];

// Running inside Expo Go on iOS, opened from a dev server or an exported bundle.
const usesExpoGoRelay =
  Platform.OS === 'ios' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

type GmailSignInHandlers = {
  onAccessToken: (accessToken: string) => void;
  onError: () => void;
};

/**
 * Google sign-in for the Gmail integration.
 *
 * A native build uses the platform OAuth clients and their app redirect schemes. Expo Go on iOS
 * cannot receive those schemes, so it uses the web client's token flow instead: Google redirects
 * to a static relay page, which forwards the response (token in the URL fragment) to
 * exp://oauth-callback, where the auth session started here picks it up. The token never reaches
 * any server.
 */
export function useGmailSignIn({ onAccessToken, onError }: GmailSignInHandlers) {
  const handlers = useRef({ onAccessToken, onError });
  useEffect(() => {
    handlers.current = { onAccessToken, onError };
  }, [onAccessToken, onError]);

  const redirectUri = __DEV__
    ? GOOGLE_DEV_REDIRECT_URI
    : Platform.OS === 'ios'
      ? GOOGLE_IOS_REDIRECT_URI
      : 'com.darui3018823.subscriptionapp:/oauth2redirect';

  const [request, response, promptAsync] = Google.useAuthRequest({
    // In dev, use webClientId for all platforms so the HTTPS proxy redirect URI is accepted.
    // In production, use platform-specific client IDs with their native redirect URIs.
    iosClientId: __DEV__ ? GOOGLE_WEB_CLIENT_ID : GOOGLE_IOS_CLIENT_ID,
    androidClientId: __DEV__ ? GOOGLE_WEB_CLIENT_ID : GOOGLE_ANDROID_CLIENT_ID,
    webClientId: GOOGLE_WEB_CLIENT_ID,
    scopes: GMAIL_SCOPES,
    redirectUri,
  });

  useEffect(() => {
    if (response?.type !== 'success') return;
    const accessToken = response.authentication?.accessToken;
    if (accessToken) handlers.current.onAccessToken(accessToken);
  }, [response]);

  const signIn = useCallback(async () => {
    if (!usesExpoGoRelay) {
      await promptAsync();
      return;
    }
    try {
      const relayRequest = new AuthRequest({
        clientId: GOOGLE_WEB_CLIENT_ID,
        redirectUri: GOOGLE_EXPO_GO_RELAY_URI,
        scopes: GMAIL_SCOPES,
        responseType: ResponseType.Token,
        usePKCE: false,
      });
      const authUrl = await relayRequest.makeAuthUrlAsync(Google.discovery);
      const result = await WebBrowser.openAuthSessionAsync(authUrl, GOOGLE_EXPO_GO_CALLBACK_URL);
      if (result.type !== 'success') return; // dismissed or cancelled
      // Checks the returned state against the request's, and reads the fragment.
      const parsed = relayRequest.parseReturnUrl(result.url);
      const accessToken = parsed.type === 'success' ? parsed.authentication?.accessToken : undefined;
      if (accessToken) handlers.current.onAccessToken(accessToken);
      else handlers.current.onError();
    } catch {
      handlers.current.onError();
    }
  }, [promptAsync]);

  return { ready: usesExpoGoRelay || request !== null, signIn };
}
