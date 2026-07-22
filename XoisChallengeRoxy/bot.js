import makeWASocket, { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason } from '@whiskeysockets/baileys';
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import v8 from 'node:v8';
import qrcode from 'qrcode-terminal';
import { Boom } from '@hapi/boom';
import { startBot } from './lib/System/Pairing & Connection/connection.js';
const pref = '¥';
const sessionPath = './xoisChallangeBot';
const credsPath = path.join(sessionPath, 'creds.json');

startBot();