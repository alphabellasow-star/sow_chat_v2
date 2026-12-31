import type { Timestamp } from 'firebase/firestore';

export type SupportedLang = 'fr' | 'en' | 'ar' | 'es' | 'pt';
export type ThemeMode = 'light' | 'dark';
export type MessageType = 'text' | 'voice' | 'image' | 'video' | 'file' | 'sticker' | 'system';
export type StatusVisibility = 'everyone' | 'contacts' | 'nobody';
export type ReportTargetType = 'user' | 'message' | 'group' | 'content';
export type ReportStatus = 'pending' | 'reviewed' | 'resolved' | 'dismissed';
export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed';
export type NotificationType = 'message' | 'group' | 'call' | 'invite' | 'mention' | 'announcement';

export type AppView =
  | 'chats'
  | 'search'
  | 'statuses'
  | 'calls'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'privacy'
  | 'blocked'
  | 'reports'
  | 'help'
  | 'terms'
  | 'admin';

export interface UserPublic {
  uid: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  username: string;
  usernameLower: string;
  bio?: string;
  country?: string;
  countryCode?: string;
  photoUrl?: string;
  phoneVisible: boolean;
  publicPhone?: string;
  isVerified: boolean;
  isSuspended: boolean;
  deletionRequested?: boolean;
  language: SupportedLang;
  theme: ThemeMode;
  isOnline?: boolean;
  presenceHidden?: boolean;
  lastSeenAt?: Timestamp | Date | string;
  createdAt: Timestamp | Date | string;
  updatedAt: Timestamp | Date | string;
}

export interface UserPrivate {
  uid: string;
  email?: string;
  phone?: string;
  birthDate?: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  notificationsMessages?: boolean;
  notificationsGroups?: boolean;
  notificationsCalls?: boolean;
  notificationsAnnouncements?: boolean;
  statusVisibility?: StatusVisibility;
  showReadReceipts?: boolean;
  showOnlineStatus?: boolean;
  blockedUserIds?: string[];
  updatedAt: Timestamp | Date | string;
}

export interface Conversation {
  id: string;
  type: 'direct' | 'group';
  participantIds: string[];
  groupId?: string;
  title?: string;
  photoUrl?: string;
  adminOnlySend?: boolean;
  closed?: boolean;
  lastMessageText?: string;
  lastMessageType?: MessageType;
  lastSenderId?: string;
  lastMessageAt?: Timestamp | Date | string;
  unreadBy?: string[];
  pinnedMessageId?: string;
  pinnedMessageText?: string;
  pinnedMessageSender?: string;
  pinnedBy?: string;
  createdBy: string;
  createdAt: Timestamp | Date | string;
  updatedAt: Timestamp | Date | string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  type: MessageType;
  text: string;
  replyToId?: string;
  replyToText?: string;
  replyToSender?: string;
  forwardedFrom?: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaMime?: string;
  mediaSize?: number;
  durationSec?: number;
  reactions?: Record<string, string[]>;
  edited: boolean;
  deleted: boolean;
  readBy: string[];
  createdAt: Timestamp | Date | string;
  updatedAt: Timestamp | Date | string;
}

export interface TypingState {
  uid: string;
  name: string;
  isTyping: boolean;
  updatedAt: Timestamp | Date | string;
}

export interface GroupDoc {
  id: string;
  conversationId: string;
  name: string;
  description?: string;
  photoUrl?: string;
  createdBy: string;
  adminOnlySend: boolean;
  closed?: boolean;
  closedAt?: Timestamp | Date | string;
  memberCount: number;
  createdAt: Timestamp | Date | string;
  updatedAt: Timestamp | Date | string;
}

export interface GroupMember {
  id: string;
  groupId: string;
  uid: string;
  fullName?: string;
  username?: string;
  role: 'admin' | 'member';
  joinedAt: Timestamp | Date | string;
}

export interface StatusPost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhoto?: string;
  type: 'text' | 'image' | 'video';
  content?: string;
  bgGradient?: string;
  mediaUrl?: string;
  clipStartSec?: number;
  clipEndSec?: number;
  visibility: StatusVisibility;
  allowedViewerIds?: string[];
  expiresAt: Timestamp | Date | string;
  viewCount: number;
  createdAt: Timestamp | Date | string;
}

export interface StatusView {
  viewerId: string;
  viewerName: string;
  viewedAt: Timestamp | Date | string;
}

export interface CallRecord {
  id: string;
  callerId: string;
  callerName: string;
  callerPhoto?: string;
  calleeIds: string[];
  conversationId?: string;
  type: CallType;
  isGroup: boolean;
  status: CallStatus;
  offerSdp?: string;
  answerSdp?: string;
  durationSec: number;
  createdAt: Timestamp | Date | string;
  updatedAt: Timestamp | Date | string;
}

export interface ReportDoc {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel?: string;
  reason: string;
  details?: string;
  status: ReportStatus;
  adminNote?: string;
  createdAt: Timestamp | Date | string;
  updatedAt: Timestamp | Date | string;
}

export interface NotificationDoc {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkConversationId?: string;
  read: boolean;
  createdAt: Timestamp | Date | string;
}

export interface AnnouncementDoc {
  id: string;
  title: string;
  body: string;
  priority: 'normal' | 'important';
  authorId: string;
  authorName: string;
  published: boolean;
  createdAt: Timestamp | Date | string;
  updatedAt: Timestamp | Date | string;
}

export interface PlatformSettings {
  id: string;
  appName: string;
  slogan: string;
  allowRegistrations: boolean;
  maintenanceMode: boolean;
  supportEmail?: string;
  updatedAt: Timestamp | Date | string;
}

export type SupportTicketStatus = 'open' | 'answered' | 'resolved';

export interface SupportTicketDoc {
  id: string;
  userId: string;
  userName: string;
  userCountry?: string;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminReply?: string;
  createdAt: Timestamp | Date | string;
  updatedAt: Timestamp | Date | string;
}

export type SecurityAlertType = 'blocked_file' | 'auth_bruteforce' | 'suspicious_activity';
export type SecurityAlertSeverity = 'low' | 'medium' | 'high';
export type SecurityAlertStatus = 'new' | 'reviewed' | 'resolved';

export interface SecurityAlertDoc {
  id: string;
  type: SecurityAlertType;
  severity: SecurityAlertSeverity;
  actorId: string;
  actorName: string;
  detail: string;
  status: SecurityAlertStatus;
  createdAt: Timestamp | Date | string;
}

export interface AiHistoryMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  seq: number;
  favorite?: boolean;
  feedback?: '' | 'up' | 'down';
  createdAt: Timestamp | Date | string;
}
