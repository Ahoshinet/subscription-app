import { Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MenuView } from '@expo/ui/community/menu';
import { showMenuActionSheet } from '@/components/ExpoGoMenu';
import { isIosExpoGo } from '@/lib/runtime';
import type { SubscriptionCardMenuProps } from './SubscriptionCardMenu.types';

export function SubscriptionCardMenu({
    actions,
    onSelectAction,
    onPress,
    accessibilityHint,
    testID,
    children,
}: SubscriptionCardMenuProps) {
    const { t } = useTranslation();

    // Expo Go's MenuView lays this card out at zero size (see ExpoGoMenu).
    if (isIosExpoGo) {
        return (
            <Pressable
                onPress={onPress}
                onLongPress={() => showMenuActionSheet(actions, onSelectAction, t('common.cancel'))}
                accessibilityRole="button"
                accessibilityHint={accessibilityHint}
                testID={testID}
            >
                {children}
            </Pressable>
        );
    }

    return (
        <MenuView
            actions={actions}
            onPressAction={(event) => onSelectAction(event.nativeEvent.event)}
            shouldOpenOnLongPress
            testID={testID}
        >
            <Pressable
                onPress={onPress}
                accessibilityRole="button"
                accessibilityHint={accessibilityHint}
            >
                {children}
            </Pressable>
        </MenuView>
    );
}
