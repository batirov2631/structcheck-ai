import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** Открыта ли экранная клавиатура. На iOS — заранее (willShow), чтобы панель ввода двигалась вместе с ней. */
export function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const a = Keyboard.addListener(showEvent, () => setShown(true));
    const b = Keyboard.addListener(hideEvent, () => setShown(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return shown;
}
