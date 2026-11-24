import React from 'react';
import { Text, TextStyle, StyleProp } from 'react-native';
import { useTheme } from '@theme/ThemeProvider';
import { useRTL } from '../../i18n/RTLProvider';
import { usePresence } from '../../services/presence/presence';
import { getTimeAgo } from '../../utils/timeAgo';

interface PresenceTextProps {
  userId?: string | null;
  style?: StyleProp<TextStyle>;
}

export function PresenceText({ userId, style }: PresenceTextProps) {
  const { theme } = useTheme();
  const { t } = useRTL();
  const presence = usePresence(userId);

  if (presence?.online) {
    return <Text style={[style, { color: theme.colors.success }]} numberOfLines={1}>● {t('presence.online')}</Text>;
  }
  if (presence?.lastSeenAt) {
    return (
      <Text style={style} numberOfLines={1}>
        {t('presence.lastSeen', { time: getTimeAgo(new Date(presence.lastSeenAt), t) })}
      </Text>
    );
  }
  return null;
}

export default PresenceText;
