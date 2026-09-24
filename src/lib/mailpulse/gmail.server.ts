import {
  classifyCallToolError,
  type CallToolErrorState,
} from "@/lib/app-data/errors";
import { ConnectorType, type CallToolResult } from "@/lib/app-data/types";
import type { ConnectorUiState, Direction } from "./types";
import { parseSendAsIdentities } from "./send-as.ts";

export { parseSendAsIdentities };

export const GmailTools = {
  getProfile: "gmail_get_profile",
  search: "gmail_search",
  listMessages: "gmail_list_messages",
  getMessage: "gmail_get_message",
  getThread: "gmail_get_thread",
  listLabels: "gmail_list_labels",
  sendEmail: "gmail_send_email",
  createDraft: "gmail_create_draft",
  reply: "gmail_reply_to_email",
} as const;

const PROFILE_TOOLS = ["gmail_get_profile", "gmail_profile", "gmail_get_user"];
const SEARCH_TOOLS = ["gmail_search", "gmail_list_messages", "gmail_messages_list"];
const GET_MESSAGE_TOOLS = ["gmail_get_message", "gmail_messages_get", "gmail_read_message"];
const GET_THREAD_TOOLS = ["gmail_get_thread", "gmail_threads_get"];
const LABEL_TOOLS = ["gmail_list_labels", "gmail_labels_list", "gmail_get_labels"];
const SEND_TOOLS = ["gmail_send_email", "gmail_send", "gmail_send_new_email"];
const DRAFT_TOOLS = ["gmail_create_draft", "gmail_draft_create", "gmail_create_email_draft"];
const SENDAS_TOOLS = ["gmail_list_send_as", "gmail_send_as_list", "gmail_get_send_as"];

export type GmailCall = {
  ok: true;
  data: unknown;
  tool: string;
} | {
  ok: false;
  connector: ConnectorUiState;
  tool?: string;
};

function toConnectorState(result: CallToolResult): ConnectorUiState {
  const classified: CallToolErrorState | null = classifyCallToolError(result);
  if (!classified) return { kind: "ok" };
  if (classified.kind === "pending") {
    return { kind: "pending", message: classified.message };
  }
  if (classified.kind === "login") {
    return {
      kind: "login",
      message: classified.message,
      loginUrl: result.loginUrl,
    };
  }
  if (classified.kind === "not_connected" || classified.kind === "scope_denied") {
    return { kind: "not_connected", message: classified.message };
  }
  return {
    kind: "error",
    message: classified.message,
    detail: classified.detail,
  };
}

function unwrapData(data: unknown): unknown {
  if (data == null) return data;
  if (typeof data === "string") {
    try {
      return JSON.parse(data);
    } catch {
      return data;
    }
  }
  if (typeof data !== "object") return data;
  const rec = data as Record<string, unknown>;
  if (Array.isArray(rec.content)) {
    const textPart = rec.content.find(
      (part) =>
        part &&
        typeof part === "object" &&
        (part as { type?: string }).type === "text" &&
        typeof (part as { text?: unknown }).text === "string",
    ) as { text: string } | undefined;
    if (textPart) return unwrapData(textPart.text);
  }
  if (rec.result != null) return unwrapData(rec.result);
  if (rec.data != null && rec.data !== data) return unwrapData(rec.data);
  return data;
}

async function callToolDynamic(
  toolName: string,
  args: Record<string, unknown>,
): Promise<CallToolResult> {
  const { callTool } = await import("@/lib/app-data/client.server");
  return callTool(toolName, args, { connectorType: ConnectorType.Gmail });
}

function isUnknownTool(result: CallToolResult): boolean {
  const msg = (result.errorMessage ?? "").toLowerCase();
  return (
    msg.includes("unknown tool") ||
    msg.includes("not found") ||
    msg.includes("does not exist") ||
    msg.includes("unrecognized") ||
    msg.includes("invalid tool") ||
    msg.includes("tool_not_found") ||
    msg.includes("outside its grant") ||
    msg.includes("scope_denied")
  );
}

async function callFirstWorking(
  tools: string[],
  argsList: Record<string, unknown>[],
): Promise<GmailCall> {
  let lastFail: GmailCall | null = null;
  for (const tool of tools) {
    for (const args of argsList) {
      const result = await callToolDynamic(tool, args);
      if (result.ok) {
        return { ok: true, data: unwrapData(result.data), tool };
      }
      const connector = toConnectorState(result);
      if (
        connector.kind === "pending" ||
        connector.kind === "login" ||
        connector.kind === "not_connected"
      ) {
        return { ok: false, connector, tool };
      }
      if (!isUnknownTool(result)) {
        lastFail = {
          ok: false,
          connector: connector.kind === "ok"
            ? { kind: "error", message: result.errorMessage ?? "Gmail request failed" }
            : connector,
          tool,
        };
      } else {
        lastFail = {
          ok: false,
          connector: {
            kind: "error",
            message: "Gmail tool is unavailable for this connection.",
            detail: result.errorMessage,
          },
          tool,
        };
      }
    }
  }
  return (
    lastFail ?? {
      ok: false,
      connector: {
        kind: "error",
        message: "Gmail did not respond. Try reconnecting in Grok.",
      },
    }
  );
}

export async function gmailGetProfile(): Promise<GmailCall> {
  return callFirstWorking(PROFILE_TOOLS, [{}, { userId: "me" }]);
}

export async function gmailSearch(query: string, maxResults = 50, pageToken?: string): Promise<GmailCall> {
  const args: Record<string, unknown>[] = [
    { query, max_results: maxResults, ...(pageToken ? { page_token: pageToken } : {}) },
    { q: query, maxResults, ...(pageToken ? { pageToken } : {}) },
    { query, maxResults },
  ];
  return callFirstWorking(SEARCH_TOOLS, args);
}

export async function gmailGetMessage(id: string): Promise<GmailCall> {
  return callFirstWorking(GET_MESSAGE_TOOLS, [
    { id, format: "full" },
    { message_id: id, format: "full" },
    { messageId: id },
  ]);
}

export async function gmailGetThread(id: string): Promise<GmailCall> {
  return callFirstWorking(GET_THREAD_TOOLS, [
    { id, format: "full" },
    { thread_id: id },
    { threadId: id },
  ]);
}

export async function gmailListLabels(): Promise<GmailCall> {
  return callFirstWorking(LABEL_TOOLS, [{}, { userId: "me" }]);
}

export async function gmailListSendAs(): Promise<GmailCall> {
  return callFirstWorking(SENDAS_TOOLS, [{}, { userId: "me" }]);
}

export type ParsedSendAs = { email: string; displayName: string | null; isDefault: boolean };

export async function gmailSendEmail(input: {
  to: string;
  subject: string;
  body: string;
  html?: boolean;
  from?: string | null;
}): Promise<GmailCall> {
  return callFirstWorking(SEND_TOOLS, [
    {
      to: input.to,
      subject: input.subject,
      message_text: input.html ? undefined : input.body,
      message_html: input.html ? input.body : undefined,
      body: input.body,
      ...(input.from ? { from: input.from } : {}),
    },
    {
      to: [input.to],
      subject: input.subject,
      body: input.body,
    },
  ]);
}

export async function gmailCreateDraft(input: {
  to: string;
  subject: string;
  body: string;
  html?: boolean;
  from?: string | null;
}): Promise<GmailCall> {
  return callFirstWorking(DRAFT_TOOLS, [
    {
      to: input.to,
      subject: input.subject,
      message_text: input.html ? undefined : input.body,
      message_html: input.html ? input.body : undefined,
      body: input.body,
      ...(input.from ? { from: input.from } : {}),
    },
  ]);
}

export type ParsedAddress = { email: string; name: string | null };

export function parseAddress(raw: string | null | undefined): ParsedAddress {
  if (!raw) return { email: "", name: null };
  const match = raw.match(/^(?:"?([^"]*)"?\s)?<?([^\s<>]+@[^\s<>]+)>?$/);
  if (match) {
    const name = (match[1] ?? "").trim() || null;
    return { email: (match[2] ?? "").trim().toLowerCase(), name };
  }
  const email = raw.trim().toLowerCase();
  return { email, name: null };
}

export function parseAddressList(raw: string | null | undefined): ParsedAddress[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => parseAddress(part.trim()))
    .filter((a) => a.email);
}

function headerMap(payload: Record<string, unknown> | undefined): Record<string, string> {
  const headers = payload?.headers;
  const map: Record<string, string> = {};
  if (!Array.isArray(headers)) return map;
  for (const h of headers) {
    if (!h || typeof h !== "object") continue;
    const rec = h as { name?: unknown; value?: unknown };
    if (typeof rec.name === "string" && typeof rec.value === "string") {
      map[rec.name.toLowerCase()] = rec.value;
    }
  }
  return map;
}

function decodeBody(data: string | undefined): string {
  if (!data) return "";
  try {
    const normalized = data.replace(/-/g, "+").replace(/_/g, "/");
    return Buffer.from(normalized, "base64").toString("utf8");
  } catch {
    return data;
  }
}

function walkParts(
  payload: Record<string, unknown> | undefined,
  acc: { text: string; html: string; hasAttachments: boolean },
): void {
  if (!payload) return;
  const mime = String(payload.mimeType ?? "");
  const filename = String(payload.filename ?? "");
  const body = payload.body as { data?: string; attachmentId?: string } | undefined;
  if (filename || body?.attachmentId) acc.hasAttachments = true;
  if (mime === "text/plain" && body?.data) acc.text += decodeBody(body.data);
  if (mime === "text/html" && body?.data) acc.html += decodeBody(body.data);
  const parts = payload.parts;
  if (Array.isArray(parts)) {
    for (const part of parts) {
      if (part && typeof part === "object") {
        walkParts(part as Record<string, unknown>, acc);
      }
    }
  }
}

export type NormalizedGmailMessage = {
  gmailMessageId: string;
  threadId: string;
  internalDate: string | null;
  fromEmail: string | null;
  fromName: string | null;
  toEmails: string[];
  ccEmails: string[];
  bccEmails: string[];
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
  sizeBytes: number | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

export function normalizeGmailMessage(
  raw: unknown,
  accountEmail?: string | null,
): NormalizedGmailMessage | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const inner = asRecord(rec.message) ?? rec;
  const id = String(inner.id ?? inner.messageId ?? inner.message_id ?? "");
  if (!id) return null;
  const payload = asRecord(inner.payload);
  const headers = headerMap(payload ?? undefined);
  const from = parseAddress(
    headers.from ?? (typeof inner.from === "string" ? inner.from : null),
  );
  const to = parseAddressList(
    headers.to ?? (typeof inner.to === "string" ? inner.to : null),
  );
  const cc = parseAddressList(
    headers.cc ?? (typeof inner.cc === "string" ? inner.cc : null),
  );
  const bcc = parseAddressList(
    headers.bcc ?? (typeof inner.bcc === "string" ? inner.bcc : null),
  );
  const bodies = { text: "", html: "", hasAttachments: false };
  walkParts(payload ?? undefined, bodies);
  if (!bodies.text && typeof inner.body === "string") bodies.text = inner.body;
  if (!bodies.text && typeof inner.text === "string") bodies.text = inner.text;
  if (!bodies.html && typeof inner.html === "string") bodies.html = inner.html;
  if (!bodies.text && typeof inner.snippet === "string") bodies.text = inner.snippet;

  const labelIds = Array.isArray(inner.labelIds)
    ? inner.labelIds.map(String)
    : Array.isArray(inner.label_ids)
      ? inner.label_ids.map(String)
      : [];
  const account = (accountEmail ?? "").toLowerCase();
  const fromMe = account && from.email === account;
  const labeledSent = labelIds.includes("SENT");
  const direction: Direction = fromMe || labeledSent ? "OUTBOUND" : "INBOUND";

  let internalDate: string | null = null;
  if (typeof inner.internalDate === "string" || typeof inner.internalDate === "number") {
    const n = Number(inner.internalDate);
    internalDate = Number.isFinite(n)
      ? new Date(n > 1e12 ? n : n * 1000).toISOString()
      : String(inner.internalDate);
  } else if (typeof inner.date === "string") {
    const d = new Date(inner.date);
    internalDate = Number.isNaN(d.getTime()) ? inner.date : d.toISOString();
  } else if (headers.date) {
    const d = new Date(headers.date);
    internalDate = Number.isNaN(d.getTime()) ? headers.date : d.toISOString();
  }

  return {
    gmailMessageId: id,
    threadId: String(inner.threadId ?? inner.thread_id ?? id),
    internalDate,
    fromEmail: from.email || null,
    fromName: from.name,
    toEmails: to.map((a) => a.email),
    ccEmails: cc.map((a) => a.email),
    bccEmails: bcc.map((a) => a.email),
    subject: headers.subject ?? (typeof inner.subject === "string" ? inner.subject : null),
    snippet: typeof inner.snippet === "string" ? inner.snippet : bodies.text.slice(0, 180),
    bodyText: bodies.text || null,
    bodyHtml: bodies.html || null,
    direction,
    isRead: !labelIds.includes("UNREAD") && inner.isUnread !== true,
    isStarred: labelIds.includes("STARRED") || inner.isStarred === true,
    isImportant: labelIds.includes("IMPORTANT"),
    hasAttachments: bodies.hasAttachments || inner.hasAttachments === true,
    labelIds,
    sizeBytes: typeof inner.sizeEstimate === "number" ? inner.sizeEstimate : null,
  };
}

export function extractMessageRefs(data: unknown): { id: string; threadId?: string }[] {
  const unwrapped = unwrapData(data);
  const rec = asRecord(unwrapped);
  const list =
    (rec && Array.isArray(rec.messages) && rec.messages) ||
    (rec && Array.isArray(rec.threads) && rec.threads) ||
    (Array.isArray(unwrapped) ? unwrapped : null);
  if (!list) {
    if (rec && typeof rec.id === "string") return [{ id: rec.id, threadId: String(rec.threadId ?? rec.thread_id ?? "") }];
    return [];
  }
  const refs: { id: string; threadId?: string }[] = [];
  for (const item of list) {
    const row = asRecord(item);
    if (!row) continue;
    const id = String(row.id ?? row.messageId ?? row.message_id ?? "");
    if (!id) continue;
    refs.push({
      id,
      threadId: row.threadId ? String(row.threadId) : row.thread_id ? String(row.thread_id) : undefined,
    });
  }
  return refs;
}

export function extractNextPageToken(data: unknown): string | undefined {
  const rec = asRecord(unwrapData(data));
  const token = rec?.nextPageToken ?? rec?.next_page_token;
  return typeof token === "string" && token ? token : undefined;
}

export function extractProfile(data: unknown): {
  email: string | null;
  displayName: string | null;
  historyId: string | null;
} {
  const rec = asRecord(unwrapData(data)) ?? {};
  const email =
    (typeof rec.emailAddress === "string" && rec.emailAddress) ||
    (typeof rec.email === "string" && rec.email) ||
    null;
  const displayName =
    (typeof rec.displayName === "string" && rec.displayName) ||
    (typeof rec.name === "string" && rec.name) ||
    null;
  const historyId =
    rec.historyId != null
      ? String(rec.historyId)
      : rec.history_id != null
        ? String(rec.history_id)
        : null;
  return { email, displayName, historyId };
}

export function extractLabels(data: unknown): {
  id: string;
  name: string;
  type?: string;
  messagesTotal?: number;
  messagesUnread?: number;
}[] {
  const unwrapped = unwrapData(data);
  const rec = asRecord(unwrapped);
  const list = (rec && Array.isArray(rec.labels) && rec.labels) || (Array.isArray(unwrapped) ? unwrapped : []);
  const labels: {
    id: string;
    name: string;
    type?: string;
    messagesTotal?: number;
    messagesUnread?: number;
  }[] = [];
  for (const item of list) {
    const row = asRecord(item);
    if (!row) continue;
    const id = String(row.id ?? "");
    const name = String(row.name ?? id);
    if (!id) continue;
    labels.push({
      id,
      name,
      type: typeof row.type === "string" ? row.type : undefined,
      messagesTotal:
        typeof row.messagesTotal === "number"
          ? row.messagesTotal
          : undefined,
      messagesUnread:
        typeof row.messagesUnread === "number"
          ? row.messagesUnread
          : undefined,
    });
  }
  return labels;
}

export function extractSentIds(data: unknown): { messageId?: string; threadId?: string } {
  const rec = asRecord(unwrapData(data)) ?? {};
  const inner = asRecord(rec.message) ?? rec;
  return {
    messageId: inner.id ? String(inner.id) : inner.messageId ? String(inner.messageId) : undefined,
    threadId: inner.threadId
      ? String(inner.threadId)
      : inner.thread_id
        ? String(inner.thread_id)
        : undefined,
  };
}

export function queryForDepth(depth: string): string {
  if (depth === "30d") return "newer_than:30d";
  if (depth === "90d") return "newer_than:90d";
  if (depth === "365d") return "newer_than:365d";
  return "";
}
