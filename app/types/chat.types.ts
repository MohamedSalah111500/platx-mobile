export interface ChatVoice {
  url: string;
  durationMs: number;
  waveform: string | null;
}

export type VoiceRoute =
  | 'staffToStudent'
  | 'studentToStaff'
  | 'staffToGroup'
  | 'studentToGroup'
  | 'staffToSubGroup'
  | 'studentToSubGroup';

export interface SendVoicePayload {
  route: VoiceRoute;
  targetId: number;
  groupId?: number;
  uri: string;
  durationMs: number;
  waveform: string;
}

export interface ChatMessage {
  id: number;
  content: string;
  senderId: number;
  senderName: string;
  senderImage?: string;
  groupId: number;
  subGroupId?: number;
  createdAt: string;
  isRead?: boolean;
  attachmentUrl?: string;
  attachmentType?: string;
  // Fields from the staff/student message response format
  senderStudentId?: number;
  senderStudent?: { id?: number; firstName?: string; lastName?: string; profileImage?: string | null; groupId?: number };
  senderStaffId?: number;
  senderStaff?: { id?: number; firstName?: string; lastName?: string; profileImage?: string | null; staffId?: number };
  sentAt?: string;
  editedAt?: string | null;
  deletedAt?: string | null;
  isSendToGroup?: boolean;
  voice?: ChatVoice | null;
}

export interface ChatConversation {
  groupId: number;
  groupName: string;
  lastMessage?: string;
  lastMessageDate?: string;
  unreadCount: number;
  participants?: ChatParticipant[];
}

export interface ChatParticipant {
  id: number;
  name: string;
  profileImage?: string;
  isOnline?: boolean;
}

export interface SendMessagePayload {
  content: string;
  groupId: number;
  studentId?: number;
  attachmentUrl?: string;
}

// Staff contact returned by GetStaffHasMessages
export interface StaffChatContact {
  id: number;
  firstName: string;
  lastName: string;
  profileImage?: string | null;
  groupId: number;
  staffId?: number;
  userId?: string | null;
}

export interface StudentChatContact {
  id: number;
  firstName: string;
  lastName: string;
  profileImage?: string | null;
  groupId?: number | null;
  userId?: string | null;
}

export interface SendMessageToStaffPayload {
  staffId: number;
  groupId: number;
  content: string;
}
