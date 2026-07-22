import makeWASocket, { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason } from '@whiskeysockets/baileys';
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import v8 from 'node:v8';
import qrcode from 'qrcode-terminal';
import { Boom } from '@hapi/boom';
import { areJidsSameUser, isPnUser, isLidUser, DEFAULT_CONNECTION_CONFIG } from '@whiskeysockets/baileys';
import pino from 'pino';

const pref = '¥';
const sessionPath = './xoisChallangeBot';
const credsPath = path.join(sessionPath, 'creds.json');
// 🫟 Rest of your code goes here

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const failureTracker = {
  code: null,
  count: 0
};

const logger = pino({ level: 'silent' });

function askQuestion(query) {
  return new Promise((resolve) => {
    rl.question(query, (answer) => {
      resolve(answer.trim());
    });
  });
}

function ensureSessionDir() {
  if (!fs.existsSync(sessionPath)) {
    fs.mkdirSync(sessionPath, { recursive: true });
  }
}

function deleteSession() {
  try {
    if (fs.existsSync(sessionPath)) {
      fs.rmSync(sessionPath, { recursive: true, force: true });
    }
    return true;
  } catch (error) {
    console.error('Failed to delete session folder:', error.message);
    return false;
  }
}

function readExistingIdentity() {
  try {
    const raw = fs.readFileSync(credsPath, 'utf-8');
    const parsed = JSON.parse(raw);
    const me = parsed && parsed.me ? parsed.me : null;
    if (!me) {
      return null;
    }
    return {
      jid: me.id || null,
      lid: me.lid || null
    };
  } catch (error) {
    console.error('Failed to read existing session:', error.message);
    return null;
  }
}

function extractSid(jid) {
  if (!jid || typeof jid !== 'string') {
    return null;
  }
  const match = jid.match(/:(\d+)@/);
  if (!match) {
    return null;
  }
  return match[1];
}

function formatMemory(bytes) {
  if (typeof bytes !== 'number' || Number.isNaN(bytes) || bytes < 0) {
    return '0.00 MB';
  }
  const megabytes = bytes / (1024 * 1024);
  if (megabytes >= 1024) {
    const gigabytes = megabytes / 1024;
    return `${gigabytes.toFixed(2)} GB`;
  }
  return `${megabytes.toFixed(2)} MB`;
}

function resolveSenderIdentifiers(key) {
  const primary = key.participant || key.remoteJid;
  const alternate = key.participantAlt || key.remoteJidAlt;
  let jid;
  let lid;
  if (isPnUser(primary)) {
    jid = primary;
  } else if (isPnUser(alternate)) {
    jid = alternate;
  }
  if (isLidUser(primary)) {
    lid = primary;
  } else if (isLidUser(alternate)) {
    lid = alternate;
  }
  return { jid, lid };
}

function extractMessageText(message) {
  if (!message) {
    return '';
  }
  if (message.conversation) {
    return message.conversation;
  }
  if (message.extendedTextMessage && message.extendedTextMessage.text) {
    return message.extendedTextMessage.text;
  }
  if (message.imageMessage && message.imageMessage.caption) {
    return message.imageMessage.caption;
  }
  if (message.videoMessage && message.videoMessage.caption) {
    return message.videoMessage.caption;
  }
  return '';
}

function isHostSender(sock, jid, lid) {
  const hostJid = sock.user ? sock.user.id : null;
  const hostLid = sock.user ? sock.user.lid : null;
  const jidMatches = Boolean(jid && hostJid && areJidsSameUser(jid, hostJid));
  const lidMatches = Boolean(lid && hostLid && areJidsSameUser(lid, hostLid));
  return jidMatches || lidMatches;
}

async function handleMeCommand(sock, msg, jid, lid) {
  const chatJid = msg.key.remoteJid;
  const lines = [];
  lines.push(`JID: ${jid || 'unavailable'}`);
  lines.push(`LID: ${lid || 'unavailable'}`);
  const isOwner = isHostSender(sock, jid, lid);
  if (isOwner) {
    const hostJid = sock.user ? sock.user.id : null;
    const sid = extractSid(hostJid);
    lines.push(`SID: ${sid || 'unavailable'}`);
  }
  const mentions = lid ? [lid] : [];
  try {
    await sock.sendMessage(
      chatJid,
      {
        text: lines.join('\n'),
        mentions: mentions
      },
      { quoted: msg }
    );
  } catch (error) {
    console.error('Failed to send ¥me response:', error.message);
  }
}

async function handleSysCommand(sock, msg, jid, lid) {
  const chatJid = msg.key.remoteJid;
  const isOwner = isHostSender(sock, jid, lid);
  if (!isOwner) {
    try {
      await sock.sendMessage(
        chatJid,
        { text: 'Owner only command ❌' },
        { quoted: msg }
      );
    } catch (error) {
      console.error('Failed to send restriction notice:', error.message);
    }
    return;
  }
  try {
    const heapStats = v8.getHeapStatistics();
    const processMemory = process.memoryUsage();
    const lines = [];
    lines.push('V8 Memory Usage');
    lines.push(`Heap Used: ${formatMemory(heapStats.used_heap_size)}`);
    lines.push(`Heap Total: ${formatMemory(heapStats.total_heap_size)}`);
    lines.push(`Heap Limit: ${formatMemory(heapStats.heap_size_limit)}`);
    lines.push(`RSS: ${formatMemory(processMemory.rss)}`);
    await sock.sendMessage(
      chatJid,
      { text: lines.join('\n') },
      { quoted: msg }
    );
  } catch (error) {
    console.error('Failed to compute memory usage:', error.message);
    try {
      await sock.sendMessage(
        chatJid,
        { text: 'Failed to calculate memory usage.' },
        { quoted: msg }
      );
    } catch (innerError) {
      console.error('Failed to send memory error notice:', innerError.message);
    }
  }
}

async function handleIncomingMessages(sock, messages) {
  for (const msg of messages) {
    try {
      if (!msg || !msg.message || !msg.key) {
        continue;
      }
      const text = extractMessageText(msg.message);
      if (!text || !text.startsWith(pref)) {
        continue;
      }
      const body = text.slice(pref.length).trim();
      if (!body) {
        continue;
      }
      const command = body.split(/\s+/)[0].toLowerCase();
      const { jid, lid } = resolveSenderIdentifiers(msg.key);
      if (command === 'me') {
        await handleMeCommand(sock, msg, jid, lid);
      } else if (command === 'sys') {
        await handleSysCommand(sock, msg, jid, lid);
      }
    } catch (error) {
      console.error('Failed to handle incoming message:', error.message);
    }
  }
}

async function handleConnectionUpdate(update, options, sock) {
  try {
    const { connection, lastDisconnect, qr } = update;
    if (qr && options.mode === 'qr') {
      qrcode.generate(qr, { small: true });
    }
    if (connection === 'open') {
      failureTracker.code = null;
      failureTracker.count = 0;
      const me = sock.user || {};
      console.log('Connection established successfully.');
      console.log(`JID: ${me.id || 'unavailable'}`);
      console.log(`LID: ${me.lid || 'unavailable'}`);
      const sid = extractSid(me.id);
      console.log(`SID: ${sid || 'unavailable'}`);
    }
    if (connection === 'close') {
      const boomError = new Boom(lastDisconnect && lastDisconnect.error ? lastDisconnect.error : undefined);
      const statusCode = boomError.output && boomError.output.statusCode ? boomError.output.statusCode : null;
      if (statusCode === DisconnectReason.loggedOut) {
        console.log('Session was logged out from the device. Deleting local session.');
        deleteSession();
        failureTracker.code = null;
        failureTracker.count = 0;
        await main();
        return;
      }
      if (statusCode === failureTracker.code) {
        failureTracker.count = failureTracker.count + 1;
      } else {
        failureTracker.code = statusCode;
        failureTracker.count = 1;
      }
      if (failureTracker.count >= 3) {
        console.error(`Fatal error (status ${statusCode}) occurred 3 times in a row. Terminating.`);
        process.exit(1);
      }
      console.log(`Connection closed (status ${statusCode}). Restarting automatically.`);
      setTimeout(() => {
        startSocket(options).catch((error) => {
          console.error('Failed to restart socket:', error.message);
        });
      }, 2000);
    }
  } catch (error) {
    console.error('Failed to handle connection update:', error.message);
  }
}

function resolveBrowserDescriptor() {
  const platform = os.platform();
  if (platform === 'darwin') {
    return 'Mac OS';
  }
  if (platform === 'win32') {
    return 'Windows';
  }
  if (platform === 'linux') {
    return 'Ubuntu';
  }
  return os.type();
}

function resolveBrowserName() {
  const platform = os.platform();
  if (platform === 'darwin') {
    return 'Safari';
  }
  if (platform === 'win32') {
    return 'Edge';
  }
  return 'Chrome';
}

async function startSocket(options) {
  try {
    ensureSessionDir();
    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
    const latest = await fetchLatestBaileysVersion();
    if (!latest.isLatest) {
      console.log('Could not confirm the latest WA version. Using the version bundled with this build.');
    } else if (JSON.stringify(latest.version) !== JSON.stringify(DEFAULT_CONNECTION_CONFIG.version)) {
      console.log('A newer WA version was found upstream, but this build is tested against its bundled version. Using the bundled version for a stable link.');
    }
    const version = DEFAULT_CONNECTION_CONFIG.version;
    const browser = [resolveBrowserDescriptor(), resolveBrowserName(), String(v8.cachedDataVersionTag())];
    const sock = makeWASocket({
      version: version,
      logger: logger,
      printQRInTerminal: false,
      auth: state,
      browser: browser
    });
    if (options.mode === 'pairing' && !state.creds.registered) {
      setTimeout(async () => {
        try {
          const code = await sock.requestPairingCode(options.phoneNumber);
          console.log(`Pairing code: ${code}`);
        } catch (error) {
          console.error('Failed to request pairing code:', error.message);
        }
      }, 3000);
    }
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', (update) => {
      handleConnectionUpdate(update, options, sock);
    });
    sock.ev.on('messages.upsert', ({ messages }) => {
      handleIncomingMessages(sock, messages);
    });
    return sock;
  } catch (error) {
    console.error('Failed to start socket:', error.message);
    throw error;
  }
}

async function showNoSessionMenu() {
  console.log('No existing session found.');
  console.log('[p] - Initialize pairing via phone number & code.');
  console.log('[q] - Generate a QR code in the terminal for the login.');
  console.log('[x] - Terminate the script.');
  const choice = await askQuestion('Select an option: ');
  const normalized = choice.toLowerCase();
  if (normalized === 'p') {
    const phoneNumber = await askQuestion('Enter your phone number (with country code, digits only): ');
    if (!phoneNumber || !/^\d+$/.test(phoneNumber)) {
      console.error('Invalid phone number provided.');
      await showNoSessionMenu();
      return;
    }
    await startSocket({ mode: 'pairing', phoneNumber: phoneNumber });
    return;
  }
  if (normalized === 'q') {
    await startSocket({ mode: 'qr' });
    return;
  }
  if (normalized === 'x') {
    console.log('Terminating script.');
    rl.close();
    process.exit(0);
  }
  console.log('Invalid option.');
  await showNoSessionMenu();
}

async function showExistingSessionMenu() {
  const identity = readExistingIdentity();
  if (identity) {
    const sid = extractSid(identity.jid);
    console.log('Existing session detected.');
    console.log(`JID: ${identity.jid || 'unavailable'}`);
    console.log(`LID: ${identity.lid || 'unavailable'}`);
    console.log(`SID: ${sid || 'unavailable'}`);
  } else {
    console.log('Existing session detected, but identity could not be read.');
  }
  console.log('[r] - Reconnect using existing credentials.');
  console.log('[d] - Delete session (wipes the entire ./xoisChallangeBot folder).');
  console.log('[x] - Terminate the script.');
  const choice = await askQuestion('Select an option: ');
  const normalized = choice.toLowerCase();
  if (normalized === 'r') {
    await startSocket({ mode: 'reconnect' });
    return;
  }
  if (normalized === 'd') {
    const deleted = deleteSession();
    if (deleted) {
      console.log('Session deleted.');
    }
    await main();
    return;
  }
  if (normalized === 'x') {
    console.log('Terminating script.');
    rl.close();
    process.exit(0);
  }
  console.log('Invalid option.');
  await showExistingSessionMenu();
}

async function main() {
  try {
    if (fs.existsSync(credsPath)) {
      await showExistingSessionMenu();
    } else {
      await showNoSessionMenu();
    }
  } catch (error) {
    console.error('Fatal error in main flow:', error.message);
    process.exit(1);
  }
}

process.on('unhandledRejection', (reason) => {
  const message = reason && reason.message ? reason.message : String(reason);
  console.error('Unhandled rejection:', message);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error.message);
});

main();
