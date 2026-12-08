import { useEffect } from 'react';
import { Alert } from 'react-native';
import { useRTL } from '../i18n/RTLProvider';
import {
  biometricMethodKey,
  getBiometricKind,
  resolveCandidate,
  saveLogin,
  setPreference,
} from '../services/auth/biometricLogin';

export function useBiometricOffer() {
  const { t } = useRTL();

  useEffect(() => {
    let active = true;
    (async () => {
      const { action, login } = await resolveCandidate();
      if (!active || !login || action === 'none') return;
      const method = t(biometricMethodKey(await getBiometricKind()));
      if (action === 'saved') {
        Alert.alert(t('biometric.offerTitle'), t('biometric.enabled', { method }));
        return;
      }
      Alert.alert(t('biometric.offerTitle'), t('biometric.offerBody', { method }), [
        { text: t('biometric.notNow'), style: 'cancel', onPress: () => setPreference('declined') },
        {
          text: t('biometric.enable'),
          onPress: () => {
            saveLogin(login)
              .then(() => Alert.alert(t('biometric.offerTitle'), t('biometric.enabled', { method })))
              .catch(() => {});
          },
        },
      ]);
    })().catch(() => {});
    return () => {
      active = false;
    };
  }, [t]);
}
