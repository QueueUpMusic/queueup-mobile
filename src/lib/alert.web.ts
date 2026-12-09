import type { AlertButton } from 'react-native';

export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    const text = message ? `${title}\n\n${message}` : title;
    const [cancel, confirm] = [
      buttons?.find((button) => button.style === 'cancel' || button.text?.toLowerCase() === 'cancel'),
      buttons?.find((button) => button.style !== 'cancel' && button.text?.toLowerCase() !== 'cancel'),
    ];
    if (cancel && confirm) {
      const selected = window.confirm(text) ? confirm : cancel;
      selected.onPress?.();
      return;
    }
    window.alert(text);
    confirm?.onPress?.();
  },
};
