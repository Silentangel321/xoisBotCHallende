import { existsSync, readFileSync, rmSync } from 'fs';
import { join } from 'path';
import { createInterface } from 'readline';
import { colors } from './colors.js';
import { handleError } from '../Core/errorHandler.js';
import { config } from '../Config/browserconfig.js';

const rl = createInterface({ input: process.stdin, output: process.stdout });

export const promptUser = (question) => {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.toLowerCase().trim());
    });
  });
};

export const checkExistingSession = () => {
  try {
    const credsPath = join(config.auth.path, 'creds.json');
    if (!existsSync(credsPath)) return null;

    const credsData = JSON.parse(readFileSync(credsPath, 'utf-8'));
    const platform = credsData.platform
      ? credsData.platform.charAt(0).toUpperCase() + credsData.platform.slice(1)
      : 'N/A';

    return {
      name: credsData.me?.name || 'Unknown',
      jid: credsData.me?.id ? credsData.me.id.replace(/:\d+@/, '@') : 'N/A',
      lid: credsData.me?.lid ? credsData.me.lid.replace(/:\d+@/, '@') : 'N/A',
      platform,
    };
  } catch (err) {
    handleError(err, { action: 'Check Existing Session' });
    return null;
  }
};

export const displayExistingSessionInfo = (sessionInfo) => {
  console.log(`
    ${colors.bright}${colors.green}✅ EXISTING SESSION FOUND${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
    ${colors.yellow}Name${colors.reset}:     ${colors.bright}${colors.green}${sessionInfo.name}${colors.reset}
    ${colors.yellow}JID${colors.reset}:      ${colors.bright}${colors.blue}${sessionInfo.jid}${colors.reset}
    ${colors.yellow}LID${colors.reset}:      ${colors.bright}${colors.magenta}${sessionInfo.lid}${colors.reset}
    ${colors.yellow}Device${colors.reset}:   ${colors.bright}${colors.red}${sessionInfo.platform}${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
`);
};

export const displaySessionMenu = () => {
  console.log(`
    ${colors.bright}${colors.cyan}📱 SESSION MENU${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
    ${colors.green}[r]${colors.reset}  ${colors.bright}${colors.green}Reconnect (existing session)${colors.reset}
    ${colors.red}[d]${colors.reset}  ${colors.bright}${colors.red}Delete session${colors.reset}
    ${colors.red}[x]${colors.reset}  ${colors.bright}${colors.red}Exit${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
`);
};

export const displayPairingMenu = () => {
  console.log(`
    ${colors.bright}${colors.magenta}🔐 PAIRING MENU${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
    ${colors.cyan}[q]${colors.reset}  ${colors.bright}${colors.cyan}QR Code Scanning${colors.reset}
    ${colors.magenta}[p]${colors.reset}  ${colors.bright}${colors.magenta}Pairing Code${colors.reset}
    ${colors.red}[x]${colors.reset}  ${colors.bright}${colors.red}Exit${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
`);
};

export const displayQRScanning = () => {
  console.log(`
    ${colors.bright}${colors.cyan}📱 QR CODE SCANNING${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
    ${colors.white}Scanne den Code mit deinem WhatsApp-Handy${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
`);
};

export const displayPairingCodeInput = () => {
  console.log(`
    ${colors.bright}${colors.magenta}📞 PAIRING CODE${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
    ${colors.white}Gib deine Nummer ein (Format: 49151234567890)${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
`);
};

export const displayPairingCodeWaiting = (code) => {
  console.log(`
    ${colors.bright}${colors.magenta}⏳ PAIRING CODE${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
    ${colors.bright}${colors.green}${code}${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
    ${colors.white}Gib diesen Code in WhatsApp ein${colors.reset}
    ${colors.white}Verknüpfte Geräte → Gerät verknüpfen${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
`);
};

const deleteSession = async () => {
  const confirm = await promptUser(`${colors.red}${colors.bright}Are you sure? (yes/no): ${colors.reset}`);
  if (confirm === 'yes') {
    try {
      const sessionPath = config.auth.path;
      if (existsSync(sessionPath)) {
        rmSync(sessionPath, { recursive: true, force: true });
        console.log(`${colors.green}${colors.bright}✅ Session deleted successfully${colors.reset}`);
        console.log(`${colors.yellow}Restarting bot...${colors.reset}\n`);
        return { action: 'deleted' };
      }
    } catch (err) {
      handleError(err, { action: 'Delete Session' });
      console.log(`${colors.red}Failed to delete session${colors.reset}`);
    }
  } else {
    console.log(`${colors.yellow}Deletion cancelled${colors.reset}`);
  }
  return null;
};

export const runMenuFlow = async (restartCallback) => {
  console.clear();
  console.log(`\n${colors.bright}${colors.magenta}🤖 XOIS CHALLENGE BOT${colors.reset}\n`);

  const existingSession = checkExistingSession();

  if (existingSession) {
    displayExistingSessionInfo(existingSession);
    displaySessionMenu();

    let sessionChoice = null;
    while (!sessionChoice) {
      const input = await promptUser(`${colors.cyan}Choose option: ${colors.reset}`);

      if (input === 'r') {
        console.log(`${colors.green}${colors.bright}✅ Reconnecting with existing session...${colors.reset}\n`);
        return undefined;
      } else if (input === 'd') {
        const result = await deleteSession();
        if (result?.action === 'deleted') {
          setTimeout(() => restartCallback(), 2000);
          return undefined;
        }
      } else if (input === 'x') {
        console.log(`${colors.red}${colors.bright}Exiting...${colors.reset}`);
        process.exit(0);
      } else {
        console.log(`${colors.yellow}Invalid choice. Please try again.${colors.reset}`);
      }
    }
  } else {
    console.log(`
    ${colors.bright}${colors.red}❌ NO SESSION FOUND${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
    ${colors.white}Create a new session to get started${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
`);
  }

  console.log(`
    ${colors.bright}${colors.cyan}📱 NEW SESSION${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
    ${colors.white}Select a pairing method to continue${colors.reset}
    ${colors.gray}─────────────────────────────────────────────${colors.reset}
`);

  displayPairingMenu();

  let pairingChoice = null;
  while (!pairingChoice) {
    const input = await promptUser(`${colors.cyan}Choose pairing method: ${colors.reset}`);
    if (input === 'q') {
      pairingChoice = 'qr';
    } else if (input === 'p') {
      pairingChoice = 'code';
    } else if (input === 'x') {
      console.log(`${colors.red}${colors.bright}Exiting...${colors.reset}`);
      process.exit(0);
    } else {
      console.log(`${colors.yellow}Invalid choice. Please try again.${colors.reset}`);
    }
  }

  if (pairingChoice === 'qr') {
    displayQRScanning();
    return { pairingMethod: 'qr' };
  }

  displayPairingCodeInput();
  const phoneNumber = await promptUser(`${colors.cyan}Enter phone number (e.g., 4915258129886): ${colors.reset}`);

  if (!phoneNumber || !/^\d+$/.test(phoneNumber)) {
    console.log(`${colors.red}Invalid phone number. Exiting...${colors.reset}`);
    process.exit(1);
  }

  return { pairingMethod: 'code', phoneNumber };
};
