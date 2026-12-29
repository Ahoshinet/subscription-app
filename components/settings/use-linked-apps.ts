import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AppState, Linking } from 'react-native';

import { ApiError, linkedAppApi, type LinkedApp } from '@/lib/api';

// Codes are valid for five minutes. The countdown runs from when the code was
// requested, not from `expires_at`, so a wrong device clock cannot skew it.
export const LINK_CODE_LIFETIME_MS = 5 * 60 * 1000;
// The code is often typed on another device, so watch for the new link.
export const LINK_POLL_INTERVAL_MS = 5000;

export const RELATED_LINKS = [
  { key: 'about_bot', url: 'https://labs.ahoshi.net/projects/whatisbot' },
  { key: 'bot_terms', url: 'https://bot.ahoshi.net/legal/whatisbot/terms-of-service' },
  { key: 'bot_privacy', url: 'https://bot.ahoshi.net/legal/whatisbot/privacy-policy' },
] as const;

interface ActiveCode {
  value: string;
  deadline: number;
}

export function formatRemaining(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function useLinkedApps() {
  const { t, i18n } = useTranslation();
  const [apps, setApps] = useState<LinkedApp[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [code, setCode] = useState<ActiveCode | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [issuing, setIssuing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);
  const latestRequest = useRef(0);
  const knownIds = useRef<Set<string> | null>(null);

  const load = useCallback((): Promise<void> => {
    const request = ++latestRequest.current;
    return linkedAppApi.getAll().then((next) => {
      // A newer load or an unlink has made this response stale.
      if (request !== latestRequest.current) return;
      const known = knownIds.current;
      if (known && next.some((app) => !known.has(app.id))) setCode(null);
      knownIds.current = new Set(next.map((app) => app.id));
      setApps(next);
      setLoadFailed(false);
    }, () => {
      if (request === latestRequest.current) setLoadFailed(true);
    });
  }, []);

  useEffect(() => {
    void load();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load();
    });
    return () => {
      latestRequest.current += 1;
      subscription.remove();
    };
  }, [load]);

  useEffect(() => {
    if (!code) return;
    const tick = setInterval(() => {
      const left = Math.max(0, Math.ceil((code.deadline - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) setCode(null);
    }, 1000);
    const poll = setInterval(() => {
      if (AppState.currentState !== 'background') void load();
    }, LINK_POLL_INTERVAL_MS);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [code, load]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const showError = (error: unknown, fallback: string) => {
    const rateLimited = error instanceof ApiError && error.status === 429;
    Alert.alert(t('common.error'), rateLimited ? t('linked_apps.error_rate_limited') : fallback);
  };

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const issueCode = async () => {
    if (issuing) return;
    setIssuing(true);
    const requestedAt = Date.now();
    try {
      const issued = await linkedAppApi.createCode();
      setCopied(false);
      setSecondsLeft(LINK_CODE_LIFETIME_MS / 1000);
      setCode({ value: issued.code, deadline: requestedAt + LINK_CODE_LIFETIME_MS });
    } catch (error: unknown) {
      showError(error, t('linked_apps.error_code'));
    } finally {
      setIssuing(false);
    }
  };

  const copyCode = async () => {
    if (!code) return;
    try {
      setCopied(await Clipboard.setStringAsync(code.value));
    } catch {
      Alert.alert(t('common.error'), t('linked_apps.error_copy'));
    }
  };

  const unlink = async (app: LinkedApp) => {
    setUnlinkingId(app.id);
    try {
      await linkedAppApi.delete(app.id);
    } catch (error: unknown) {
      // 404: it was already unlinked from the other side.
      if (!(error instanceof ApiError && error.status === 404)) {
        setUnlinkingId(null);
        showError(error, t('linked_apps.error_unlink'));
        return;
      }
    }
    latestRequest.current += 1;
    setApps((current) => current?.filter(({ id }) => id !== app.id) ?? null);
    setUnlinkingId(null);
  };

  const confirmUnlink = (app: LinkedApp) => {
    Alert.alert(
      t('linked_apps.unlink_title'),
      t('linked_apps.unlink_message', { name: app.name }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('linked_apps.unlink'), style: 'destructive', onPress: () => void unlink(app) },
      ],
    );
  };

  const openLink = (url: string) => {
    Linking.openURL(url).catch(() => Alert.alert(t('common.error'), t('linked_apps.error_open_link')));
  };

  const formatDate = (value: string) => new Date(value).toLocaleDateString(i18n.language);

  const describe = (app: LinkedApp) => [
    t('linked_apps.linked_on', { date: formatDate(app.created_at) }),
    app.last_used_at
      ? t('linked_apps.last_used', { date: formatDate(app.last_used_at) })
      : t('linked_apps.never_used'),
  ].join(' · ');

  return {
    apps,
    code: code?.value ?? null,
    confirmUnlink,
    copied,
    copyCode,
    describe,
    issueCode,
    issuing,
    loadFailed,
    openLink,
    refresh,
    refreshing,
    remaining: formatRemaining(secondsLeft),
    unlinkingId,
  };
}
