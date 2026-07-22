import { readdirSync, readFileSync, unlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { colors } from '../Pairing & Connection/colors.js';

const tryParseJson = (filePath) => {
  try {
    const raw = readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
    JSON.parse(raw);
    return true;
  } catch (_) {
    return false;
  }
};

const isEmptyFile = (filePath) => {
  try {
    return statSync(filePath).size === 0;
  } catch (_) {
    return false;
  }
};

export const validateSession = (sessionPath) => {
  let removed = 0;
  const removedFiles = [];
  let files;

  try {
    files = readdirSync(sessionPath);
  } catch (_) {
    return;
  }

  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    const filePath = join(sessionPath, file);

    const corrupt = isEmptyFile(filePath) || !tryParseJson(filePath);
    if (corrupt) {
      try {
        unlinkSync(filePath);
        removed++;
        removedFiles.push(file);
      } catch (_) {}
    }
  }

  if (removed > 0) {
    const line = `${colors.gray}─────────────────────────────────────────────${colors.reset}`;
    console.log(`
    ${colors.bright}${colors.yellow}SESSION CLEANUP${colors.reset}`);
    console.log(`    ${line}`);
    for (const file of removedFiles) {
      console.log(`    ${colors.red}entfernt${colors.reset}  ${colors.bright}${file}${colors.reset}`);
    }
    console.log(`    ${line}`);
    console.log(`    ${colors.yellow}Gesamt${colors.reset}:    ${colors.bright}${colors.red}${removed} Datei(en) bereinigt${colors.reset}`);
    console.log(`    ${line}\n`);
  }
};
