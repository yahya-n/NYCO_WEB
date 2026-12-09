import { constants } from 'node:fs';
import { lstat, mkdtemp, open, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const defaultAddress = 'nycominds@gmail.com';
const variablesPath = fileURLToPath(new URL('../.dev.vars', import.meta.url));

class SetupError extends Error {}

async function prompt(output, read) {
  const terminal = createInterface({ input: stdin, output, terminal: true, historySize: 0 });
  const controller = new AbortController();
  const cancel = () => controller.abort();
  terminal.once('SIGINT', cancel);
  terminal.once('close', cancel);
  process.once('SIGTERM', cancel);
  try {
    return await read(label => terminal.question(label, { signal: controller.signal }));
  } finally {
    terminal.close();
    process.off('SIGTERM', cancel);
  }
}

function emailAddress(input) {
  const address = input.trim() || defaultAddress;
  const [local] = address.split('@');
  const mailbox = /^[a-z\d_+-]+(?:\.[a-z\d_+-]+)*@(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i;
  if (address.length > 254 || local.length > 64 || !mailbox.test(address)) {
    throw new SetupError('Enter a valid email address.');
  }
  return address;
}

async function readPassword() {
  const mutedOutput = new Writable({ write(_chunk, _encoding, done) { done(); } });
  try {
    const input = await prompt(mutedOutput, ask => {
      const answer = ask('');
      stdout.write('Gmail app password (input hidden): ');
      return answer;
    });
    const password = input.replace(/[ \u00a0]/g, '');
    if (!/^[a-z0-9]{16}$/i.test(password)) {
      throw new SetupError('Enter a 16-character Google app password.');
    }
    return password;
  } finally {
    stdout.write('\n');
  }
}

async function fileInfo() {
  try {
    const info = await lstat(variablesPath, { bigint: true });
    if (!info.isFile()) throw new SetupError('.dev.vars must be a regular file.');
    return info;
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function sameFile(first, second) {
  if (!first || !second) return first === second;
  return first.dev === second.dev && first.ino === second.ino && first.size === second.size
    && first.mtimeNs === second.mtimeNs && first.ctimeNs === second.ctimeNs;
}

async function readVariables() {
  const info = await fileInfo();
  if (!info) return { info, source: '' };
  const file = await open(variablesPath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (!sameFile(info, await file.stat({ bigint: true }))) {
      throw new SetupError('.dev.vars changed during setup. Run the command again.');
    }
    const source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.readFile());
    return { info, source };
  } finally {
    await file.close();
  }
}

function updateVariables(source, values) {
  const newline = source.match(/\r\n|\n|\r/)?.[0] ?? '\n';
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  // Match whole assignments so a key inside an unrelated multiline value stays intact.
  const assignments = /^[ \t]*(?:export[ \t]+)?([\w.-]+)[ \t]*(?:=|:[ \t]+)[ \t]*(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|`(?:\\[\s\S]|[^`\\])*`|[^\r\n]*)(?:[ \t]*#[^\r\n]*)?[ \t]*(?:\r\n|\n|\r|$)/gm;
  const preserved = source.slice(bom.length).replace(assignments, (assignment, key) => (
    Object.hasOwn(values, key) ? '' : assignment
  ));
  const separator = preserved && !/[\r\n]$/.test(preserved) ? newline : '';
  const settings = Object.entries(values).map(([key, value]) => `${key}=${value}`).join(newline);
  return bom + preserved + separator + settings + newline;
}

async function saveVariables(values) {
  const { info, source } = await readVariables();
  const workspace = await mkdtemp(join(dirname(variablesPath), '.dev.vars-setup-'));
  const temporaryPath = join(workspace, 'variables');
  try {
    const file = await open(temporaryPath, 'wx', 0o600);
    try {
      await file.chmod(0o600);
      await file.writeFile(updateVariables(source, values), 'utf8');
      await file.sync();
    } finally {
      await file.close();
    }
    if (!sameFile(info, await fileInfo())) {
      throw new SetupError('.dev.vars changed during setup. Run the command again.');
    }
    await rename(temporaryPath, variablesPath);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

try {
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new SetupError('Run the setup in an interactive local terminal.');
  }
  const { username, recipient } = await prompt(stdout, async ask => ({
    username: emailAddress(await ask(`Gmail sign-in email [${defaultAddress}]: `)),
    recipient: emailAddress(await ask(`Notification recipient [${defaultAddress}]: `)),
  }));
  const password = await readPassword();
  await saveVariables({
    GMAIL_SMTP_USERNAME: username,
    GMAIL_SMTP_APP_PASSWORD: password,
    GMAIL_SMTP_TO: recipient,
  });
  stdout.write('Saved Gmail SMTP settings to .dev.vars. Restart the local server to load them.\n');
} catch (error) {
  if (error.name === 'AbortError') {
    console.error('Gmail setup cancelled.');
    process.exitCode = 130;
  } else {
    console.error(error instanceof SetupError ? error.message : 'Gmail setup could not save .dev.vars.');
    process.exitCode = 1;
  }
}
