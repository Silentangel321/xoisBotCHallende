export const pref = '¥';

import { getContentType, normalizeMessageContent } from '@whiskeysockets/baileys';

export const clean = (id) => {
  if (!id) return null;
  return id.split('@')[0];
};

const MSG_TYPE_MAP = [
  { key: 'conversation',                   type: 'text' },
  { key: 'extendedTextMessage',            type: 'text',         text: (m) => m.extendedTextMessage?.text },
  { key: 'imageMessage',                   type: 'image',        text: (m) => m.imageMessage?.caption },
  { key: 'videoMessage',                   type: 'video',        text: (m) => m.videoMessage?.caption },
  { key: 'audioMessage',                   type: 'audio' },
  { key: 'documentMessage',               type: 'document',     text: (m) => m.documentMessage?.fileName },
  { key: 'stickerMessage',                type: 'sticker' },
  { key: 'contactMessage',                type: 'contact',      text: (m) => m.contactMessage?.displayName },
  { key: 'contactsArrayMessage',          type: 'contacts' },
  { key: 'locationMessage',               type: 'location',     text: (m) => m.locationMessage?.name },
  { key: 'liveLocationMessage',           type: 'live-location',text: (m) => m.liveLocationMessage?.caption },
  { key: 'reactionMessage',               type: 'reaction',     text: (m) => m.reactionMessage?.text },
  { key: 'pollCreationMessage',           type: 'poll',         text: (m) => m.pollCreationMessage?.name },
  { key: 'pollUpdateMessage',             type: 'poll-vote' },
  { key: 'listMessage',                   type: 'list',         text: (m) => m.listMessage?.title },
  { key: 'listResponseMessage',           type: 'list-response',text: (m) => m.listResponseMessage?.title },
  { key: 'buttonsMessage',                type: 'buttons',      text: (m) => m.buttonsMessage?.contentText },
  { key: 'buttonsResponseMessage',        type: 'buttons-response', text: (m) => m.buttonsResponseMessage?.selectedDisplayText },
  { key: 'interactiveMessage',            type: 'interactive',  text: (m) => m.interactiveMessage?.body?.text },
  { key: 'interactiveResponseMessage',    type: 'interactive-response', text: (m) => m.interactiveResponseMessage?.body?.text },
  { key: 'groupInviteMessage',            type: 'group-invite', text: (m) => m.groupInviteMessage?.groupName },
  { key: 'productMessage',               type: 'product',      text: (m) => m.productMessage?.product?.title },
  { key: 'orderMessage',                 type: 'order' },
  { key: 'requestPaymentMessage',        type: 'payment-request' },
  { key: 'sendPaymentMessage',           type: 'payment-send' },
  { key: 'cancelPaymentRequestMessage',  type: 'payment-cancel' },
  { key: 'declinePaymentRequestMessage', type: 'payment-decline' },
  { key: 'invoiceMessage',              type: 'invoice' },
  { key: 'eventMessage',                type: 'event',        text: (m) => m.eventMessage?.name },
  { key: 'eventResponseMessage',        type: 'event-response' },
  { key: 'commentMessage',              type: 'comment' },
  { key: 'encReactionMessage',          type: 'reaction-enc' },
  { key: 'encCommentMessage',           type: 'comment-enc' },
  { key: 'callLogMessage',              type: 'call-log' },
  { key: 'scheduledCallCreationMessage',type: 'call-scheduled' },
  { key: 'scheduledCallEditMessage',    type: 'call-scheduled-edit' },
  { key: 'keepInChatMessage',           type: 'keep-in-chat' },
  { key: 'pinInChatMessage',            type: 'pin' },
  { key: 'protocolMessage',             type: 'protocol' },
  { key: 'statusNotificationMessage',   type: 'status-notify' },
  { key: 'statusQuotedMessage',         type: 'status-quoted' },
  { key: 'statusQuestionAnswerMessage', type: 'status-qa' },
  { key: 'newsletterAdminInviteMessage',type: 'newsletter-invite' },
  { key: 'newsletterFollowerInviteMessage', type: 'newsletter-follower' },
  { key: 'albumMessage',               type: 'album' },
  { key: 'aiRichResponseMessage',       type: 'ai-response' },
  { key: 'highlyStructuredMessage',     type: 'hsm' },
  { key: 'templateMessage',             type: 'template' },
  { key: 'templateButtonReplyMessage',  type: 'template-reply', text: (m) => m.templateButtonReplyMessage?.selectedDisplayText },
  { key: 'requestPhoneNumberMessage',   type: 'phone-request' },
  { key: 'questionResponseMessage',     type: 'question-response' },
  { key: 'senderKeyDistributionMessage',type: 'key-dist' },
];

export const extractMessage = (msg) => {
  let raw = msg.message;
  if (!raw) return null;
  if (raw.deviceSentMessage?.message) {
    raw = raw.deviceSentMessage.message;
  }
  const normalized = normalizeMessageContent(raw);
  if (!normalized) return null;
  const key = getContentType(normalized);
  if (!key) return null;
  const entry = MSG_TYPE_MAP.find((e) => e.key === key);
  const type = entry?.type || key;
  const text = key === 'conversation'
    ? normalized.conversation
    : (entry?.text ? entry.text(normalized) || null : null);
  return { type, text };
};
