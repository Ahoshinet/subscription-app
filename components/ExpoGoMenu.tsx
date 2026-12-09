import { ActionSheetIOS, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { MenuAction, MenuComponentProps } from '@expo/ui/community/menu';

// Stand-in for @expo/ui's MenuView when the app runs in Expo Go on iOS (see
// `isIosExpoGo`). MenuView hosts its trigger in a SwiftUI RNHostView whose
// native sizing props changed in @expo/ui 57.0.24; an Expo Go built with an
// older @expo/ui ignores them and lays the trigger out at zero size, so the
// trigger (and a card inside it) disappears. This shows the same actions in a
// native action sheet instead.

function flattenActions(actions: MenuAction[]): MenuAction[] {
  return actions
    .flatMap((action) => (action.subactions?.length ? flattenActions(action.subactions) : [action]))
    .filter((action) => action.id && !action.attributes?.hidden);
}

export function showMenuActionSheet(
  actions: MenuAction[],
  onSelect: (id: string) => void,
  cancelLabel: string,
) {
  const items = flattenActions(actions);
  const indicesWhere = (test: (action: MenuAction) => boolean) =>
    items.flatMap((action, index) => (test(action) ? [index] : []));

  ActionSheetIOS.showActionSheetWithOptions(
    {
      options: [
        ...items.map((action) => (action.state === 'on' ? `✓ ${action.title}` : action.title)),
        cancelLabel,
      ],
      cancelButtonIndex: items.length,
      destructiveButtonIndex: indicesWhere((action) => Boolean(action.attributes?.destructive)),
      disabledButtonIndices: indicesWhere((action) => Boolean(action.attributes?.disabled)),
    },
    (index) => {
      const id = items[index]?.id;
      if (id) onSelect(id);
    },
  );
}

export function ExpoGoMenu({
  actions,
  onPressAction,
  shouldOpenOnLongPress,
  style,
  testID,
  children,
}: MenuComponentProps) {
  const { t } = useTranslation();
  const show = () =>
    showMenuActionSheet(
      actions,
      (id) => onPressAction?.({ nativeEvent: { event: id } }),
      t('common.cancel'),
    );

  return (
    <Pressable
      style={style}
      testID={testID}
      accessibilityRole="button"
      onPress={shouldOpenOnLongPress ? undefined : show}
      onLongPress={shouldOpenOnLongPress ? show : undefined}
    >
      {children}
    </Pressable>
  );
}
