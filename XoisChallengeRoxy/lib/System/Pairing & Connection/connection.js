import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import { logger } from '../Core/logger.js';
import qrcodeTerminal from 'qrcode-terminal';
import { existsSync, rmSync } from 'fs';
import { join } from 'path';
import os from 'node:os';
import v8 from 'node:v8';
import { Boom } from '@hapi/boom';
import { handleMessages, handleChatsSet } from '../Events/handlers.js';
import { handleError, safeEventListener } from '../Core/errorHandler.js';
import { validateSession } from '../Core/sessionValidator.js';
import { config } from '../Config/browserconfig.js';
import { colors } from './colors.js';
import { runMenuFlow, displayPairingCodeWaiting } from './menus.js';
import { displayHostInfo } from './hostInfo.js';

const baileysLogger = pino({ level: 'silent' });

const getDynamicBrowser = () => {
  const platform = os.platform();
  const osName = platform === 'darwin' ? 'Mac OS X' : platform === 'win32' ? 'Windows' : 'Ubuntu';
  const v8Version = v8.getHeapStatistics ? process.versions.v8.split('.').slice(0, 2).join('.') : '13.0';
  return [osName, 'Chrome', v8Version];
};

const errorCounter = new Map();
const MAX_SAME_ERRORS = 3;

const trackError = (reason) => {
  const count = (errorCounter.get(reason) || 0) + 1;
  errorCounter.set(reason, count);
  return count;
};

const handleQrCode = (qr) => {
  try {
    qrcodeTerminal.generate(qr, { small: config.qrCode.small });
  } catch (err) {
    handleError(err, { action: 'QR Code Generation' });
  }
};

const handleConnectionUpdate = (update, sock, pairingMethod, phoneNumber, markRequested, isRequested, restartCallback) => {
  try {
    const { connection, lastDisconnect, qr } = update;

    if (qr && pairingMethod === 'qr') {
      console.log('\n🔗 QR Code received - scan to connect:');
      qrcodeTerminal.generate(qr, { small: config.qrCode.small });
    }

    if (connection === 'close') {
      const boom = lastDisconnect?.error ? new Boom(lastDisconnect.error) : null;
      const statusCode = boom?.output?.statusCode;
      const reason = boom?.message || lastDisconnect?.error?.message || 'unknown';

      console.log(`${colors.red}Connection closed: ${reason} (${statusCode})${colors.reset}`);
      logger.debug({ statusCode, reason }, 'connection closed');

      if (statusCode === DisconnectReason.loggedOut) {
        console.log(`${colors.yellow}Device disconnected. Deleting session...${colors.reset}`);
        try {
          if (existsSync(config.auth.path)) {
            rmSync(config.auth.path, { recursive: true, force: true });
          }
        } catch (_) {}
        setTimeout(() => restartCallback(), 1000);
      } else {
        const count = trackError(String(statusCode));
        if (count >= MAX_SAME_ERRORS) {
          console.error(`${colors.red}Gleicher Fehler ${MAX_SAME_ERRORS}x aufgetreten. Bot beendet sich.${colors.reset}`);
          process.exit(1);
        }
        console.log(`${colors.yellow}Reconnecting... (Versuch ${count}/${MAX_SAME_ERRORS})${colors.reset}`);
        setTimeout(() => restartCallback(), config.connection.reconnectDelayMs);
      }
    }
    else if (connection === undefined && pairingMethod === 'code' && phoneNumber && !isRequested()) {
      setTimeout(async () => {
        try {
          const code = await sock.requestPairingCode(phoneNumber);
          markRequested();
          if (code) displayPairingCodeWaiting(code);
        } catch (err) {
          handleError(err, { action: 'Request Pairing Code' });
        }
      }, 1500);
    }
    else if (connection === 'open') {
      errorCounter.clear();
      logger.info('connection opened');

      const credsPath = join(config.auth.path, 'creds.json');
      const credsExists = existsSync(credsPath);

      let connectionBanner = `\n    ${colors.bright}${colors.green}✅ Connection opened${colors.reset}\n`;
      if (credsExists) {
        connectionBanner += `    ${colors.gray}─────────────────────────────────────────────${colors.reset}\n`;
        connectionBanner += `    creds.json: ${colors.bright}${colors.cyan}${credsPath}${colors.reset}\n`;
        connectionBanner += `    ${colors.gray}─────────────────────────────────────────────${colors.reset}\n`;
      }
      console.log(connectionBanner);

      if (!pairingMethod || pairingMethod === 'qr') {
        let displayed = false;
        const show = () => { if (!displayed) { displayed = true; displayHostInfo(sock); } };
        sock.ev.on('contacts.upsert', show);
        setTimeout(show, 3000);
      }
    }
  } catch (err) {
    handleError(err, { action: 'Connection Update' });
  }
};

const setupEventListeners = (sock, saveCreds, pairingMethod, phoneNumber, restartCallback) => {
  try {
    let pairingCodeRequested = false;

    sock.ev.on('connection.update', safeEventListener((update) =>
      handleConnectionUpdate(update, sock, pairingMethod, phoneNumber,
        () => { pairingCodeRequested = true; },
        () => pairingCodeRequested,
        restartCallback
      )
    ));

    if (pairingMethod === 'qr') {
      sock.ev.on('qr', safeEventListener(handleQrCode));
    }

    sock.ev.on('creds.update', safeEventListener(saveCreds));
    sock.ev.on('messages.upsert', safeEventListener(handleMessages(sock)));
    sock.ev.on('chats.set', safeEventListener(handleChatsSet));
  } catch (err) {
    handleError(err, { action: 'Setup Event Listeners' });
    throw err;
  }
};

export const startBot = async () => {
  try {
    const menuResult = await runMenuFlow(startBot);

    validateSession(config.auth.path);
    const { state, saveCreds } = await useMultiFileAuthState(config.auth.path);
    const { version } = await fetchLatestBaileysVersion();
    const sock = makeWASocket({
      version,
      logger: baileysLogger,
      auth: state,
      browser: getDynamicBrowser(),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
    });

    setupEventListeners(sock, saveCreds, menuResult?.pairingMethod, menuResult?.phoneNumber, startBot);
  } catch (err) {
    handleError(err, { action: 'Bot Startup' });
    console.error('\n🔴 Bot startup failed. Exiting...');
    process.exit(1);
  }
};
