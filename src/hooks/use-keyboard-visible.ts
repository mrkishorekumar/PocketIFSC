import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/**
 * Whether the software keyboard is on screen.
 *
 * `keyboardDidShow` / `keyboardDidHide` rather than the `Will` events on purpose: this gates an ad
 * banner, so it should react to where the keyboard *is*, not where it is about to be.
 */
export function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setVisible(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setVisible(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return visible;
}
