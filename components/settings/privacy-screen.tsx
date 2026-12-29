import React from 'react';
import { View, Text, ScrollView, Linking, Pressable } from 'react-native';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SETTINGS_DARK_BACKGROUND } from '@/constants/settings-theme';

const SECTIONS = [
    { title: 'privacy.s1_title', body: 'privacy.s1_body' },
    { title: 'privacy.s2_title', body: 'privacy.s2_body' },
    { title: 'privacy.s3_title', body: 'privacy.s3_body' },
    { title: 'privacy.s4_title', body: 'privacy.s4_body' },
    { title: 'privacy.s5_title', body: 'privacy.s5_body' },
    { title: 'privacy.s6_title', body: 'privacy.s6_body' },
    { title: 'privacy.s7_title', body: 'privacy.s7_body' },
    { title: 'privacy.s8_title', body: 'privacy.s8_body' },
    { title: 'privacy.s9_title', body: 'privacy.s9_body' },
    { title: 'privacy.s10_title', body: 'privacy.s10_body' },
    { title: 'privacy.s11_title', body: 'privacy.s11_body' },
    { title: 'privacy.s12_title', body: 'privacy.s12_body' },
    { title: 'privacy.s13_title', body: 'privacy.s13_body' },
] as const;

const CONTACT_URL = 'https://corp.daruks.com/contact';

export default function PrivacyScreen() {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const { t } = useTranslation();

    return (
        <>
            <Stack.Screen
                options={{
                    title: t('privacy.title'),
                    headerBackTitle: ' ',
                    headerStyle: { backgroundColor: isDark ? SETTINGS_DARK_BACKGROUND : '#ffffff' },
                    headerTintColor: isDark ? '#ffffff' : '#000000',
                }}
            />
            <View
                className="flex-1 bg-neutral-50 dark:bg-neutral-950 pt-6"
                style={{ backgroundColor: isDark ? SETTINGS_DARK_BACKGROUND : '#FAFAFA' }}
            >
                <ScrollView className="flex-1 px-6">
                    <Text className="text-2xl font-bold text-neutral-900 dark:text-white mb-1">
                        {t('privacy.title')}
                    </Text>
                    <Text className="text-xs text-neutral-400 dark:text-neutral-500 mb-6">
                        {t('privacy.effective_date')}
                    </Text>

                    <View className="bg-white dark:bg-[#1C1C1E] rounded-2xl shadow-sm shadow-neutral-200/50 dark:shadow-none border border-neutral-200/50 dark:border-white/10 mb-8 overflow-hidden">
                        {SECTIONS.map((section, index) => (
                            <View
                                key={section.title}
                                className={`px-6 py-5 ${index < SECTIONS.length - 1 ? 'border-b border-neutral-100 dark:border-white/5' : ''}`}
                            >
                                <Text className="text-sm font-bold text-neutral-900 dark:text-white mb-2">
                                    {t(section.title)}
                                </Text>
                                {section.title === 'privacy.s11_title' ? (
                                    <View>
                                        <Text className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed mb-2">
                                            {t(section.body).split(CONTACT_URL)[0]}
                                        </Text>
                                        <Pressable onPress={() => Linking.openURL(CONTACT_URL)}>
                                            <Text className="text-sm text-blue-500 dark:text-blue-400 leading-relaxed">
                                                {CONTACT_URL}
                                            </Text>
                                        </Pressable>
                                    </View>
                                ) : (
                                    <Text className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                                        {t(section.body)}
                                    </Text>
                                )}
                            </View>
                        ))}
                    </View>
                </ScrollView>
            </View>
        </>
    );
}

// Claude: 正解だと思います笑
// と絶賛する神コード！
