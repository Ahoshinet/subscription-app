import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { SETTINGS_DARK_BACKGROUND } from '@/constants/settings-theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

import { RELATED_LINKS, useLinkedApps } from './use-linked-apps';

const CARD = 'bg-white dark:bg-[#1C1C1E] rounded-2xl overflow-hidden border border-neutral-200/50 dark:border-white/10';

export default function LinkedAppsScreen() {
  const isDark = useColorScheme() === 'dark';
  const { t } = useTranslation();
  const linked = useLinkedApps();

  return (
    <View style={{ flex: 1, backgroundColor: isDark ? SETTINGS_DARK_BACKGROUND : '#FAFAFA' }}>
      <Stack.Screen
        options={{
          title: t('linked_apps.title'),
          headerShown: true,
          headerBackTitle: ' ',
          headerStyle: { backgroundColor: isDark ? SETTINGS_DARK_BACKGROUND : '#ffffff' },
          headerTintColor: isDark ? '#ffffff' : '#000000',
        }}
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 24, paddingBottom: 60 }}
        refreshControl={<RefreshControl refreshing={linked.refreshing} onRefresh={() => void linked.refresh()} />}
      >
        <View className={`${CARD} p-4`}>
          <Text className="text-sm text-neutral-600 dark:text-neutral-400">
            {t('linked_apps.description')}
          </Text>

          {linked.code ? (
            <View key="code" className="items-center mt-5">
              <Text
                selectable
                adjustsFontSizeToFit
                numberOfLines={1}
                className="text-3xl font-bold text-neutral-900 dark:text-white"
                style={{ letterSpacing: 2 }}
              >
                {linked.code}
              </Text>
              <Text className="text-sm text-neutral-500 dark:text-neutral-400 mt-2">
                {t('linked_apps.expires_in', { time: linked.remaining })}
              </Text>
              <Text className="text-sm text-neutral-500 dark:text-neutral-400 mt-1 text-center">
                {t('linked_apps.code_warning')}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void linked.copyCode()}
                className="flex-row items-center justify-center min-h-12 mt-2 px-4"
              >
                <Ionicons
                  name={linked.copied ? 'checkmark' : 'copy-outline'}
                  size={18}
                  color="#3B82F6"
                  style={{ marginRight: 6 }}
                />
                <Text className="text-blue-500 font-bold text-base">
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
          className={`${CARD} items-center py-4 mt-3`}
        >
          {linked.issuing ? (
            <ActivityIndicator color="#3B82F6" />
          ) : (
            <Text className="text-blue-500 font-bold text-base">
              {linked.code ? t('linked_apps.reissue_code') : t('linked_apps.issue_code')}
            </Text>
          )}
        </Pressable>

        <Text className="text-base font-bold text-neutral-500 dark:text-neutral-400 ml-4 mb-2 mt-8">
          {t('linked_apps.list_title')}
        </Text>
        {linked.loadFailed ? (
          <View key="error" className="items-center py-4">
            <Text className="text-neutral-500 dark:text-neutral-400 text-center">
              {t('linked_apps.error_load')}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void linked.refresh()}
              className="min-h-12 justify-center px-4"
            >
              <Text className="text-blue-500 font-bold">{t('linked_apps.retry')}</Text>
            </Pressable>
          </View>
        ) : null}
        {!linked.apps && !linked.loadFailed ? <ActivityIndicator key="loading" style={{ marginTop: 24 }} /> : null}
        {linked.apps?.length === 0 ? (
          <Text key="empty" className="text-neutral-500 dark:text-neutral-400 text-center py-6">
            {t('linked_apps.empty')}
          </Text>
        ) : null}
        {linked.apps?.length ? (
          <View key="list" className={CARD}>
            {linked.apps.map((app, index) => (
              <View
                key={app.id}
                className={`flex-row items-center pl-4 py-2 ${index > 0 ? 'border-t border-neutral-100 dark:border-white/5' : ''}`}
              >
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={2} className="text-base font-medium text-neutral-900 dark:text-white">
                    {app.name}
                  </Text>
                  <Text className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {linked.describe(app)}
                  </Text>
                </View>
                <Pressable
                  accessibilityLabel={t('linked_apps.unlink_label', { name: app.name })}
                  accessibilityRole="button"
                  disabled={linked.unlinkingId !== null}
                  onPress={() => linked.confirmUnlink(app)}
                  className="min-h-12 justify-center px-4"
                >
                  {linked.unlinkingId === app.id ? (
                    <ActivityIndicator />
                  ) : (
                    <Text className="text-red-600 dark:text-red-400 font-semibold">{t('linked_apps.unlink')}</Text>
                  )}
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        <Text className="text-sm text-neutral-500 dark:text-neutral-400 mt-4 mx-4">
          {t('linked_apps.password_note')}
        </Text>

        <Text className="text-base font-bold text-neutral-500 dark:text-neutral-400 ml-4 mb-2 mt-8">
          {t('linked_apps.related_title')}
        </Text>
        <View className={CARD}>
          {RELATED_LINKS.map(({ key, url }, index) => (
            <Pressable
              key={key}
              accessibilityRole="link"
              onPress={() => linked.openLink(url)}
              className={`flex-row items-center justify-between min-h-14 px-4 ${index > 0 ? 'border-t border-neutral-100 dark:border-white/5' : ''}`}
            >
              <Text className="flex-1 text-base font-medium text-neutral-900 dark:text-white">
                {t(`linked_apps.${key}`)}
              </Text>
              <Ionicons name="open-outline" size={18} color="#9CA3AF" />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
