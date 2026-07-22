import { extractMessage, pref } from '../Core/utils.js';
import { handleCommand } from '../../Commands/index.js';
import { handleError, safeEventListener } from '../Core/errorHandler.js';
import { colors } from '../Pairing & Connection/colors.js';
import { logger } from '../Core/logger.js';

const seenIds = new Set();
const SEEN_TTL_MS = 30_000;

const isDuplicate = (id) => {
  if (!id || seenIds.has(id)) return true;
  seenIds.add(id);
  setTimeout(() => seenIds.delete(id), SEEN_TTL_MS);
  return false;
};

export const handleMessages = (sock) => async (m) => {
  try {
    if (m.type !== 'notify') return;
    if (!m.messages?.length) return;
    
    const msg = m.messages[0];
    if (isDuplicate(msg.key.id)) {
      logger.trace({ id: msg.key.id }, 'duplicate message dropped');
      return;
    }
    logger.trace({ id: msg.key.id, jid: msg.key.remoteJid }, 'message received');
    const targetJid = msg.key.participant || msg.key.remoteJid;
    const cleanId = targetJid.split('@')[0];
    const extracted = extractMessage(msg);
    if (!extracted) return;
    const { type, text } = extracted;
    const pushName = msg.pushName || cleanId;
    const isOut = msg.key.fromMe;
    const isGroup = msg.key.remoteJid?.endsWith('@g.us');
    const dirColor = isOut ? colors.cyan : colors.green;
    const dir = isOut ? 'OUT' : ' IN';
    const chatLabel = isGroup ? `${colors.magenta}[group]${colors.reset}` : `${colors.blue}[dm]${colors.reset}`;
    const line = `${colors.gray}\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500${colors.reset}`;
    const typeLabel = `${colors.yellow}${type}${colors.reset}`;
    const nameLabel = `${colors.bright}${dirColor}${pushName}${colors.reset}`;
    const textLabel = text ? `  ${colors.white}${text}${colors.reset}` : '';
    console.log(`    ${line}\n    ${dirColor}[${dir}]${colors.reset}  ${chatLabel}  ${nameLabel}  ${typeLabel}${textLabel}`);

    if (text?.toLowerCase().startsWith(pref)) {
      await handleCommand(sock, msg, text, pushName, targetJid);
    }
  } catch (err) {
    handleError(err, { action: 'Handle Messages' });
  }
};

export const handlePresence = ({ id, presences }) => {
  try {
    const PRESENCE_LABELS = {
      available:    'online',
      unavailable:  'offline',
      composing:    'tippt...',
      recording:    'nimmt auf...',
      paused:       'gestoppt',
    };
    const line = `${colors.gray}\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500${colors.reset}`;
    for (const [jid, data] of Object.entries(presences || {})) {
      const raw = data?.lastKnownPresence || 'unknown';
      const label = PRESENCE_LABELS[raw] || raw;
      const isOnline = raw === 'available';
      const isTyping = raw === 'composing' || raw === 'recording';
      const stateColor = isOnline ? colors.green : isTyping ? colors.yellow : colors.gray;
      const name = jid.split('@')[0];
      console.log(`    ${line}\n    ${colors.gray}[prs]${colors.reset}  ${colors.bright}${name}${colors.reset}  ${stateColor}${label}${colors.reset}`);
    }
  } catch (err) {
    handleError(err, { action: 'Handle Presence' });
  }
};

export const handleChatsSet = (chats) => {
  try {
    if (chats?.chats?.length) {
      console.log(`📊 Loaded ${chats.chats.length} chats`);
    }
  } catch (err) {
    handleError(err, { action: 'Handle Chats Set' });
  }
};
  