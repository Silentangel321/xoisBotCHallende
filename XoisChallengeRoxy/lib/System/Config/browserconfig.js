import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const configPath = join(__dirname, './browsersettings.json');

const configFile = JSON.parse(readFileSync(configPath, 'utf-8'));

export const config = {
  auth: {
    path: process.env.AUTH_PATH || configFile.auth.path,
  },
  logger: {
    level: process.env.LOG_LEVEL || configFile.logger.level,
  },
  qrCode: {
    small: process.env.QR_SMALL === 'false' ? false : (process.env.QR_SMALL === 'true' ? true : configFile.qrCode.small),
  },
  connection: {
    reconnectDelayMs: process.env.RECONNECT_DELAY ? parseInt(process.env.RECONNECT_DELAY, 10) : configFile.connection.reconnectDelayMs,
    maxReconnectAttempts: process.env.MAX_RECONNECT_ATTEMPTS ? parseInt(process.env.MAX_RECONNECT_ATTEMPTS, 10) : configFile.connection.maxReconnectAttempts,
  },
  retry: {
    maxRetries: process.env.MAX_RETRIES ? parseInt(process.env.MAX_RETRIES, 10) : configFile.retry.maxRetries,
    initialDelayMs: process.env.RETRY_DELAY ? parseInt(process.env.RETRY_DELAY, 10) : configFile.retry.initialDelayMs,
    exponentialBackoff: process.env.EXPONENTIAL_BACKOFF === 'false' ? false : (process.env.EXPONENTIAL_BACKOFF === 'true' ? true : configFile.retry.exponentialBackoff),
  },
  debug: process.env.DEBUG === 'true' || configFile.debug,
};

export default config;

