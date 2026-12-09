import { describe, expect, jest, test } from '@jest/globals';
import { ActionSheetIOS } from 'react-native';
import { showMenuActionSheet } from './ExpoGoMenu';

describe('showMenuActionSheet', () => {
  test('lists every action, flattening submenus, and maps the choice back to its id', () => {
    const show = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
    const onSelect = jest.fn();

    showMenuActionSheet(
      [
        { id: 'date', title: 'Date', state: 'on' },
        { id: 'hidden', title: 'Hidden', attributes: { hidden: true } },
        {
          id: 'filters',
          title: '',
          displayInline: true,
          subactions: [{ id: 'toggle-inactive', title: 'Show inactive' }],
        },
        { id: 'delete', title: 'Delete', attributes: { destructive: true, disabled: true } },
      ],
      onSelect,
      'Cancel',
    );

    const [options, callback] = show.mock.calls[0];
    expect(options).toEqual({
      options: ['✓ Date', 'Show inactive', 'Delete', 'Cancel'],
      cancelButtonIndex: 3,
      destructiveButtonIndex: [2],
      disabledButtonIndices: [2],
    });

    callback(1);
    callback(3); // cancel
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('toggle-inactive');
    show.mockRestore();
  });
});
