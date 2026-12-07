import { useMemo } from 'react';
import { useAuth } from './useAuth';
import { usePlatformAccessStore } from '../store/platformAccess.store';

const FEATURE_ADVANCED_REPORTS = 'advanced_reports';
const FEATURE_AI_CREDITS = 'ai_credits';
const FEATURE_WHATSAPP = 'whatsapp_enabled';
const FEATURE_CHAT = 'chat';

export interface StudentReportAccess {
  canView: boolean;
  canCreate: boolean;
  canUseAi: boolean;
  canAnalyze: boolean;
  canDelete: boolean;
  canSendWhatsApp: boolean;
  canSendChat: boolean;
}

export function useStudentReportAccess(): StudentReportAccess {
  const { canModule } = useAuth();
  const features = usePlatformAccessStore((s) => s.features);
  return useMemo(() => {
    const on = (key: string) => features[key] !== false;
    const enabled = on(FEATURE_ADVANCED_REPORTS);
    const canCreate = enabled && canModule('Reports', 'create');
    const canUseAi = on(FEATURE_AI_CREDITS);
    return {
      canView: enabled && canModule('Reports', 'view'),
      canCreate,
      canUseAi,
      canAnalyze: canCreate && canUseAi,
      canDelete: enabled && canModule('Reports', 'delete'),
      canSendWhatsApp: canModule('WhatsApp', 'create') && on(FEATURE_WHATSAPP),
      canSendChat: canModule('Chat', 'create') && on(FEATURE_CHAT),
    };
  }, [features, canModule]);
}
