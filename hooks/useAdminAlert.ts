import { useState } from 'react';

type AlertType = 'success' | 'error' | 'warning' | 'info';

interface AlertState {
  visible: boolean;
  type: AlertType;
  title: string;
  message: string;
  showCancel?: boolean;
  confirmText?: string;
  onConfirm?: () => void;
}

interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  type?: AlertType;
  onConfirm: () => void;
}

export function useAdminAlert() {
  const [alert, setAlert] = useState<AlertState>({
    visible: false,
    type: 'info',
    title: '',
    message: '',
  });

  const showAlert = (type: AlertType, title: string, message: string) => {
    setAlert({ visible: true, type, title, message });
  };

  const showConfirm = ({
    title,
    message,
    confirmText = 'Confirmar',
    type = 'warning',
    onConfirm,
  }: ConfirmOptions) => {
    setAlert({
      visible: true,
      type,
      title,
      message,
      showCancel: true,
      confirmText,
      onConfirm,
    });
  };

  const closeAlert = () =>
    setAlert(previous => ({
      ...previous,
      visible: false,
      showCancel: false,
      onConfirm: undefined,
    }));

  const confirmAlert = () => {
    const action = alert.onConfirm;
    setAlert(previous => ({
      ...previous,
      visible: false,
      showCancel: false,
      onConfirm: undefined,
    }));
    action?.();
  };

  return { alert, showAlert, showConfirm, closeAlert, confirmAlert };
}
