import { handleError } from '../System/Core/errorHandler.js';
import { pref } from '../System/Core/utils.js';
import v8 from 'node:v8';
import os from 'node:os';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { config } from '../System/Config/browserconfig.js';

const resolveLidToJid = (lidNumber) => {
  try {
    const reverseFile = join(config.auth.path, `lid-mapping-${lidNumber}_reverse.json`);
    if (existsSync(reverseFile)) {
      const phone = JSON.parse(readFileSync(reverseFile, 'utf-8'));
      return `${phone}@s.whatsapp.net`;
    }
  } catch (_) {}
  return null;
};

export const handleCommand = async (sock, msg, content, pushName) => {
  try {
    const command = content.slice(pref.length).split(' ')[0].toLowerCase();
    let response = '';
    let mentionedJid = [];

    const isGroup = msg.key.remoteJid?.endsWith('@g.us');
    const senderRaw = msg.key.participant
      || (msg.key.fromMe && !isGroup ? (sock.user?.lid || sock.user?.id) : null)
      || msg.key.remoteJid;
    const senderRawClean = senderRaw.replace(/:\d+@/, '@');

    let senderJid;
    let senderLid;

    if (senderRawClean.endsWith('@lid')) {
      const lidNumber = senderRawClean.split('@')[0];
      senderLid = senderRawClean;
      senderJid = resolveLidToJid(lidNumber) || senderRawClean;
    } else {
      senderJid = senderRawClean;
      senderLid = msg.key.fromMe ? (sock.user?.lid?.replace(/:\d+@/, '@') || null) : null;
    }
    const hostJid = sock.user?.id?.replace(/:\d+@/, '@');
    const isHost = senderJid === hostJid || msg.key.fromMe;

    switch (command) {
      case 'hello': {
        const helloTarget = senderLid || senderJid;
        const helloClean = helloTarget.split('@')[0];
        response = `Hey @${helloClean}! 👋`;
        mentionedJid = [helloTarget];
        break;
      }
      case 'me': {
        const mentionTarget = senderLid || senderJid;
        const cleanId = mentionTarget.split('@')[0];

        response = `@${cleanId}\nJID: ${senderJid}\nLID: ${senderLid || 'N/A'}`;
        if (isHost) {
          const sidMatch = sock.user?.id?.match(/:(\d+)@/);
          const sid = sidMatch ? sidMatch[1] : 'N/A';
          response += `\nSID: ${sid}`;
        }
        mentionedJid = [mentionTarget];
        break;
      }
      case 'sys': {
        if (!isHost) {
          response = 'Dieser Command ist nur für den Host.';
          break;
        }
        const fmt = (bytes) => {
          const mb = bytes / 1024 / 1024;
          return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(2)} MB`;
        };
        const ping = Date.now() - Number(msg.messageTimestamp) * 1000;
        const heap = v8.getHeapStatistics();
        const mem = process.memoryUsage();
        const sysTotal = os.totalmem();
        const sysFree = os.freemem();
        const sysUsed = sysTotal - sysFree;
        const heapPct = ((heap.used_heap_size / heap.total_heap_size) * 100).toFixed(1);
        const sysPct = ((sysUsed / sysTotal) * 100).toFixed(1);
        response = `*[ SYS REPORT ]*\n`
          + `\nPing         ${ping} ms`
          + `\n\n-- Prozess --`
          + `\nRSS          ${fmt(mem.rss)}`
          + `\nHeap Used    ${fmt(heap.used_heap_size)} (${heapPct}%)`
          + `\nHeap Total   ${fmt(heap.total_heap_size)}`
          + `\nHeap Limit   ${fmt(heap.heap_size_limit)}`
          + `\nExtern       ${fmt(heap.external_memory)}`
          + `\nMalloc       ${fmt(heap.malloced_memory)}`
          + `\nPeak Malloc  ${fmt(heap.peak_malloced_memory)}`
          + `\n\n-- System --`
          + `\nRAM Used     ${fmt(sysUsed)} (${sysPct}%)`
          + `\nRAM Total    ${fmt(sysTotal)}`
          + `\nRAM Free     ${fmt(sysFree)}`;
        break;
      }
      default:
        response = 'Unbekannter Befehl.';
    }

    try {
      await sock.sendMessage(msg.key.remoteJid, {
        text: response,
        mentions: mentionedJid,
      }, { quoted: msg });
      console.log(`📤 Bot to ${pushName}: ${response}`);
    } catch (sendErr) {
      handleError(sendErr, {
        action: 'Send Message',
        command,
        user: pushName,
      });
      try {
        await sock.sendMessage(msg.key.remoteJid, { text: response });
        console.log(`📤 Bot to ${pushName}: ${response} (fallback)`);
      } catch (fallbackErr) {
        handleError(fallbackErr, {
          action: 'Send Message (Fallback)',
          command,
          user: pushName,
        });
      }
    }
  } catch (err) {
    handleError(err, { action: 'Handle Command' });
  }
};
