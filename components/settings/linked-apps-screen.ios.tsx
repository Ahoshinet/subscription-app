import { Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { SETTINGS_DARK_BACKGROUND } from '@/constants/settings-theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

import { RELATED_LINKS, useLinkedApps } from './use-linked-apps';

export default function LinkedAppsScreen() {
  const isDark = useColorScheme() === 'dark';
  const { t } = useTranslation();
  const linked = useLinkedApps();

  const backgroundColor = isDark ? SETTINGS_DARK_BACKGROUND : '#F2F2F7';
  const card = { backgroundColor: isDark ? '#1C1C1E' : '#FFFFFF' };
  const primary = { color: isDark ? '#FFFFFF' : '#000000' };
  const accent = isDark ? '#0A84FF' : '#007AFF';
  const destructive = { color: isDark ? '#FF453A' : '#FF3B30' };
  const separatorColor = isDark ? 'rgba(84, 84, 88, 0.65)' : 'rgba(60, 60, 67, 0.29)';

  return (
    <View style={[styles.screen, { backgroundColor }]} testID="ios-linked-apps-screen">
      <Stack.Screen
        options={{
          title: t('linked_apps.title'),
          headerShown: true,
          headerBackTitle: ' ',
          headerShadowVisible: false,
          headerStyle: { backgroundColor },
          headerTintColor: isDark ? '#FFFFFF' : '#000000',
        }}
      />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={linked.refreshing} onRefresh={() => void linked.refresh()} />}
      >
        <View style={[styles.card, styles.codeCard, card]} testID="ios-linked-apps-code-card">
          <Text style={[styles.body, styles.secondary]}>{t('linked_apps.description')}</Text>
          {linked.code ? (
            <View style={styles.code}>
              <Text adjustsFontSizeToFit numberOfLines={1} selectable style={[styles.codeText, primary]}>
                {linked.code}
              </Text>
              <Text style={[styles.body, styles.secondary]}>
                {t('linked_apps.expires_in', { time: linked.remaining })}
              </Text>
              <Text style={[styles.body, styles.secondary, styles.centered]}>
                {t('linked_apps.code_warning')}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void linked.copyCode()}
                style={styles.copyButton}
              >
                <SymbolView
                  name={linked.copied ? 'checkmark' : 'doc.on.doc'}
                  resizeMode="scaleAspectFit"
                  style={styles.copyIcon}
                  tintColor={accent}
                />
                <Text style={[styles.action, { color: accent }]}>
                  {linked.copied ? t('linked_apps.copied') : t('linked_apps.copy')}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={linked.issuing}
          onPress={() => void linked.issueCode()}
          style={[styles.card, styles.issueButton, card]}
        >
          {linked.issuing ? (
            <ActivityIndicator />
          ) : (
            <Text style={[styles.action, { color: accent }]}>
              {linked.code ? t('linked_apps.reissue_code') : t('linked_apps.issue_code')}
            </Text>
          )}
        </Pressable>

        <View style={styles.listSection}>
          {linked.loadFailed ? (
            <View style={styles.message}>
              <Text style={[styles.body, styles.secondary, styles.centered]}>{t('linked_apps.error_load')}</Text>
              <Pressable accessibilityRole="button" onPress={() => void linked.refresh()} style={styles.retry}>
                <Text style={[styles.action, { color: accent }]}>{t('linked_apps.retry')}</Text>
              </Pressable>
            </View>
          ) : null}
          {!linked.apps && !linked.loadFailed ? <ActivityIndicator /> : null}
          {linked.apps?.length === 0 ? (
            <Text style={[styles.body, styles.secondary, styles.centered]}>{t('linked_apps.empty')}</Text>
          ) : null}
          {linked.apps?.length ? (
            <View style={[styles.card, card]} testID="ios-linked-apps-list">
              {linked.apps.map((app, index) => (
                <View key={app.id} style={styles.row}>
                  <View style={styles.labels}>
                    <Text numberOfLines={2} style={[styles.name, primary]}>{app.name}</Text>
                    <Text style={[styles.detail, styles.secondary]}>{linked.describe(app)}</Text>
                  </View>
                  <Pressable
                    accessibilityLabel={t('linked_apps.unlink_label', { name: app.name })}
                    accessibilityRole="button"
                    disabled={linked.unlinkingId !== null}
                    onPress={() => linked.confirmUnlink(app)}
                    style={styles.unlink}
                  >
                    {linked.unlinkingId === app.id ? (
                      <ActivityIndicator />
                    ) : (
                      <Text style={[styles.unlinkText, destructive]}>{t('linked_apps.unlink')}</Text>
                    )}
                  </Pressable>
                  {index < linked.apps!.length - 1 ? (
                    <View
                      pointerEvents="none"
                      style={[styles.separator, { backgroundColor: separatorColor }]}
                      testID={`ios-linked-apps-separator-${app.id}`}
                    />
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
        </View>
        <Text style={[styles.note, styles.secondary]}>{t('linked_apps.password_note')}</Text>

        <View style={[styles.card, styles.links, card]} testID="ios-linked-apps-links">
          {RELATED_LINKS.map(({ key, url }, index) => (
            <Pressable
              accessibilityRole="link"
              key={key}
              onPress={() => linked.openLink(url)}
              style={styles.linkRow}
            >
              <Text numberOfLines={1} style={[styles.linkText, primary]}>{t(`linked_apps.${key}`)}</Text>
              <SymbolView
                name="chevron.right"
                resizeMode="scaleAspectFit"
                style={styles.chevron}
                tintColor={isDark ? 'rgba(235, 235, 245, 0.30)' : 'rgba(60, 60, 67, 0.30)'}
                weight="semibold"
              />
              {index < RELATED_LINKS.length - 1 ? (
                <View pointerEvents="none" style={[styles.separator, { backgroundColor: separatorColor }]} />
              ) : null}
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: { paddingBottom: 60, paddingHorizontal: 16, paddingTop: 28 },
  card: { borderRadius: 16, overflow: 'hidden' },
  codeCard: { padding: 16 },
  code: { alignItems: 'center', gap: 6, marginTop: 20 },
  codeText: { fontSize: 32, fontVariant: ['tabular-nums'], fontWeight: '700', letterSpacing: 2 },
  body: { fontSize: 15, lineHeight: 20 },
  secondary: { color: '#8E8E93' },
  centered: { textAlign: 'center' },
  action: { fontSize: 17, fontWeight: '600' },
  copyButton: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 16,
  },
  copyIcon: { height: 18, marginRight: 6, width: 18 },
  issueButton: { alignItems: 'center', justifyContent: 'center', marginTop: 12, minHeight: 50 },
  listSection: { marginTop: 32 },
  message: { alignItems: 'center', marginBottom: 12 },
  retry: { justifyContent: 'center', minHeight: 44, paddingHorizontal: 16 },
  row: { alignItems: 'center', flexDirection: 'row', minHeight: 64, paddingLeft: 16, paddingVertical: 10 },
  labels: { flex: 1, minWidth: 0 },
  name: { fontSize: 17, fontWeight: '500', lineHeight: 22 },
  detail: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  unlink: { justifyContent: 'center', minHeight: 44, paddingHorizontal: 16 },
  unlinkText: { fontSize: 16 },
  separator: { bottom: 0, height: StyleSheet.hairlineWidth, left: 16, position: 'absolute', right: 16 },
  links: { marginTop: 32 },
  linkRow: { alignItems: 'center', flexDirection: 'row', minHeight: 50, paddingHorizontal: 16 },
  linkText: { flex: 1, fontSize: 17, fontWeight: '500' },
  chevron: { height: 18, marginLeft: 10, width: 10 },
  note: { fontSize: 13, lineHeight: 18, marginHorizontal: 16, marginTop: 12 },
});
