
import { logger } from './logger.js';

export const ErrorType = {
  CONNECTION: 'CONNECTION',
  MESSAGE: 'MESSAGE',
  COMMAND: 'COMMAND',
  AUTH: 'AUTH',
  NETWORK: 'NETWORK',
  UNKNOWN: 'UNKNOWN',
};

export const ErrorSeverity = {
  INFO: 'INFO',
  WARN: 'WARN',
  ERROR: 'ERROR',
  CRITICAL: 'CRITICAL',
};

const getErrorType = (err) => {
  if (!err) return ErrorType.UNKNOWN;
  
  const message = err.message?.toLowerCase() || '';
  const code = err.code?.toUpperCase() || '';
  
  if (message.includes('auth') || code.includes('AUTH')) return ErrorType.AUTH;
  if (message.includes('connection') || code.includes('ECONNREFUSED')) return ErrorType.CONNECTION;
  if (message.includes('network') || code.includes('ENOTFOUND')) return ErrorType.NETWORK;
  if (message.includes('message') || message.includes('send')) return ErrorType.MESSAGE;
  if (message.includes('command')) return ErrorType.COMMAND;
  
  return ErrorType.UNKNOWN;
};

const getErrorSeverity = (type) => {
  switch (type) {
    case ErrorType.AUTH:
      return ErrorSeverity.CRITICAL;
    case ErrorType.CONNECTION:
    case ErrorType.NETWORK:
      return ErrorSeverity.WARN;
    case ErrorType.MESSAGE:
    case ErrorType.COMMAND:
      return ErrorSeverity.ERROR;
    default:
      return ErrorSeverity.ERROR;
  }
};

export const handleError = (err, context = {}) => {
  const errorType = getErrorType(err);
  const severity = getErrorSeverity(errorType);
  
  const errorInfo = {
    timestamp: new Date().toISOString(),
    type: errorType,
    severity,
    message: err?.message || 'Unknown error',
    code: err?.code,
    stack: err?.stack,
    context: {
      user: context.user || 'unknown',
      action: context.action || 'unknown',
      ...context,
    },
  };

  logError(errorInfo);
  
  return errorInfo;
};

const logError = (errorInfo) => {
  const timestamp = new Date(errorInfo.timestamp).toLocaleTimeString();
  const msg = `[${errorInfo.type}] ${errorInfo.context.action} — ${errorInfo.message}`
    + (errorInfo.code ? ` (${errorInfo.code})` : '')
    + (errorInfo.context.user && errorInfo.context.user !== 'unknown' ? ` | user: ${errorInfo.context.user}` : '');

  if (errorInfo.severity === ErrorSeverity.WARN) {
    logger.warn(msg);
  } else {
    logger.error(msg);
  }

  if (process.env.DEBUG && errorInfo.stack) {
    logger.debug(errorInfo.stack);
  }
};

export const retryOperation = async (
  operation,
  maxRetries = 3,
  delayMs = 1000,
  context = {}
) => {
  let lastError;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      const errorInfo = handleError(err, {
        ...context,
        attempt,
        maxRetries,
        retrying: attempt < maxRetries,
      });

      if (attempt < maxRetries) {
        const delay = delayMs * Math.pow(2, attempt - 1);
        logger.warn(`Retry in ${delay}ms... (${attempt}/${maxRetries})`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError;
};

export const safeAsync = (handler) => async (...args) => {
  try {
    return await handler(...args);
  } catch (err) {
    handleError(err, { action: handler.name });
  }
};

export const safeEventListener = (handler) => async (data) => {
  try {
    return await handler(data);
  } catch (err) {
    handleError(err, { action: `${handler.name}` });
  }
};
