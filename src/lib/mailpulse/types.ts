export const TEMPLATE_VARS = [
  "first_name",
  "last_name",
  "company",
  "position",
  "email",
  "custom_message",
  "sender_name",
] as const;

export type TemplateVar = (typeof TEMPLATE_VARS)[number];

export type Direction = "INBOUND" | "OUTBOUND";

export type CampaignStatus =
  | "DRAFT"
  | "SCHEDULED"
  | "RUNNING"
  | "PAUSED"
  | "COMPLETED"
  | "CANCELLED"
  | "FAILED";

export type RecipientStatus =
  | "PENDING"
  | "PROCESSING"
  | "SENT"
  | "FAILED"
  | "SKIPPED"
  | "REPLIED"
  | "DRAFTED";

export type SendMode = "send" | "draft" | "dry_run";

export type SyncDepth = "30d" | "90d" | "365d" | "all";

export type ConnectorUiState =
  | { kind: "ok" }
  | { kind: "pending"; message: string }
  | { kind: "login"; message: string; loginUrl?: string }
  | { kind: "not_connected"; message: string }
  | { kind: "error"; message: string; detail?: string };

export type EmailAddress = {
  email: string;
  name: string | null;
};

export type EmailMessage = {
  id: string;
  gmailMessageId: string;
  threadId: string;
  internalDate: string | null;
  fromEmail: string | null;
  fromName: string | null;
  toEmails: string[];
  ccEmails: string[];
  subject: string | null;
  snippet: string | null;
  bodyText: string | null;
  bodyHtml: string | null;
  direction: Direction;
  isRead: boolean;
  isStarred: boolean;
  isImportant: boolean;
  hasAttachments: boolean;
  labelIds: string[];
};

export type EmailThread = {
  id: string;
  gmailThreadId: string;
  subject: string | null;
  participants: string[];
  snippet: string | null;
  messageCount: number;
  firstMessageAt: string | null;
  lastMessageAt: string | null;
  isInbox: boolean;
  isRead: boolean;
};

export type LabelRow = {
  id: string;
  gmailLabelId: string;
  name: string;
  type: string | null;
  messagesTotal: number | null;
  messagesUnread: number | null;
};

export type Contact = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  position: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  website: string | null;
  notes: string | null;
  customMessage: string | null;
  source: string;
  lastInteractionAt: string | null;
  messagesReceived: number;
  messagesSent: number;
};

export type ContactList = {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  createdAt: string;
};

export type EmailTemplate = {
  id: string;
  name: string;
  subjectTemplate: string;
  bodyTemplate: string;
  isHtml: boolean;
  signatureId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Signature = {
  id: string;
  name: string;
  body: string;
  isDefault: boolean;
};

export type SendAsIdentity = {
  email: string;
  displayName: string | null;
  isDefault: boolean;
};

export type Campaign = {
  id: string;
  name: string;
  templateId: string | null;
  listId: string | null;
  status: CampaignStatus;
  sendMode: SendMode;
  fromIdentity: string | null;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  delayMs: number;
  maxRecipients: number;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  repliedCount: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CampaignRecipient = {
  id: string;
  campaignId: string;
  contactId: string | null;
  email: string;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  position: string | null;
  customMessage: string | null;
  personalizedSubject: string | null;
  personalizedBody: string | null;
  gmailMessageId: string | null;
  gmailThreadId: string | null;
  status: RecipientStatus;
  errorMessage: string | null;
  sentAt: string | null;
  replyDetectedAt: string | null;
};

export type DashboardSummary = {
  totalEmails: number;
  received: number;
  sent: number;
  unread: number;
  threads: number;
  contacts: number;
  starred: number;
  inbox: number;
  sentToday: number;
  sentWeek: number;
  sentMonth: number;
  receivedToday: number;
  receivedWeek: number;
  receivedMonth: number;
  avgReceivedPerDay: number;
  uniqueSenders: number;
  uniqueRecipients: number;
  avgMessagesPerThread: number;
};

export type ActivityPoint = {
  date: string;
  received: number;
  sent: number;
  total: number;
};

export type NamedCount = {
  name: string;
  email?: string;
  count: number;
};

export type WeekdayPoint = {
  weekday: string;
  count: number;
};

export type HourPoint = {
  hour: number;
  count: number;
};

export type ResponseStats = {
  outbound: number;
  conversationsWithReply: number;
  replyRate: number;
  avgReplyDelayHours: number | null;
  inferred: true;
};

export type Insight = {
  id: string;
  title: string;
  body: string;
};

export type AccountStatus = {
  connected: boolean;
  googleEmail: string | null;
  displayName: string | null;
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  lastSyncError: string | null;
  lastGmailOkAt: string | null;
  messagesSynced: number;
  connector: ConnectorUiState;
};

export type AppSettings = {
  timezone: string;
  sendDelayMs: number;
  maxCampaignSize: number;
  retryCount: number;
  senderName: string | null;
  senderEmail: string | null;
  autoSync: boolean;
  syncIntervalMin: number;
  syncDepth: SyncDepth;
  theme: string;
  aiOptIn: boolean;
};

export type SyncJob = {
  id: string;
  kind: string;
  status: string;
  messagesSynced: number;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
};

export type SystemHealth = {
  gmail: "ok" | "disconnected" | "error";
  database: "ok" | "error";
  lastSyncAt: string | null;
  lastGmailOkAt: string | null;
  lastError: string | null;
  campaignJobs: number;
  queuedRecipients: number;
};

export type GlobalSearchHit = {
  kind: "email" | "thread" | "contact" | "campaign" | "template";
  id: string;
  title: string;
  subtitle: string;
  href: string;
};
