import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { colors } from './colors.js';
import { handleError } from '../Core/errorHandler.js';
import { config } from '../Config/browserconfig.js';

export const displayHostInfo = (sock) => {
  try {
    const credsPath = join(config.auth.path, 'creds.json');
    if (!existsSync(credsPath)) {
      console.warn('⚠️ creds.json not found at:', credsPath);
      return;
    }

    let device = 'N/A';
    let credsName = 'N/A';
    let credsJid = null;
    let credsLid = null;

    try {
      const credsData = JSON.parse(readFileSync(credsPath, 'utf-8'));
      if (credsData.platform) {
        device = credsData.platform.charAt(0).toUpperCase() + credsData.platform.slice(1);
      }
      if (credsData.me?.name) credsName = credsData.me.name;
      if (credsData.me?.id) credsJid = credsData.me.id;
      if (credsData.me?.lid) credsLid = credsData.me.lid;
    } catch (_) {}

    const user = sock.user || {};
    const rawId = user.id || credsJid;
    const rawLid = user.lid || credsLid;
    const name = user.name || credsName;
    const jid = rawId ? rawId.replace(/:\d+@/, '@') : 'N/A';
    const lid = rawLid ? rawLid.replace(/:\d+@/, '@') : 'N/A';
    const sid = rawId?.match(/:(\d+)@/)?.[1] ?? 'N/A';

    console.log(`
    ${colors.cyan}${colors.bright}📋 HOST INFORMATION${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
    ${colors.yellow}Name${colors.reset}:     ${colors.bright}${colors.green}${name}${colors.reset}
    ${colors.yellow}JID${colors.reset}:      ${colors.bright}${colors.blue}${jid}${colors.reset}
    ${colors.yellow}LID${colors.reset}:      ${colors.bright}${colors.magenta}${lid}${colors.reset}
    ${colors.yellow}SID${colors.reset}:      ${colors.bright}${colors.cyan}${sid}${colors.reset}
    ${colors.yellow}Device${colors.reset}:   ${colors.bright}${colors.red}${device}${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
`);
  } catch (err) {
    handleError(err, { action: 'Display Host Info' });
  }
};
