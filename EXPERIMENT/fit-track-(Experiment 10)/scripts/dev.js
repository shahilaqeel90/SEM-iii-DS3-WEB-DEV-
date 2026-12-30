// One command to run FitTrack: starts the backend (port 5000) and the frontend (port 5173),
// installs missing packages on the first run, and opens the app in the browser.
const { spawn, spawnSync, exec } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const backendDir = path.join(root, 'backend');
const frontendDir = path.join(root, 'frontend');
const isWin = process.platform === 'win32';
const APP_URL = 'http://localhost:5173';

const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor < 20) {
  console.error(`Node.js ${process.versions.node} is too old. Install Node.js 20.19+ or 22.12+ from https://nodejs.org and try again.`);
  process.exit(1);
}

function ensureInstalled(dir, label) {
  if (fs.existsSync(path.join(dir, 'node_modules'))) return;
  console.log(`\n[setup] Installing ${label} packages (first run only, please wait)...`);
  const result = spawnSync('npm', ['install'], { cwd: dir, stdio: 'inherit', shell: true });
  if (result.status !== 0) {
    console.error(`[setup] npm install failed in ${label}. Check your internet connection and try again.`);
    process.exit(1);
  }
}

ensureInstalled(backendDir, 'backend');
ensureInstalled(frontendDir, 'frontend');

const envFile = path.join(backendDir, '.env');
const envExample = path.join(backendDir, '.env.example');
if (!fs.existsSync(envFile) && fs.existsSync(envExample)) {
  fs.copyFileSync(envExample, envFile);
  console.log('[setup] Created backend/.env');
}

const children = [];
let shuttingDown = false;

function stopAll(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    try {
      if (isWin) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      else process.kill(-child.pid, 'SIGTERM');
    } catch {
      // already stopped
    }
  }
  setTimeout(() => process.exit(code), 300);
}

function run(name, dir, args) {
  const child = spawn('npm', args, {
    cwd: dir,
    shell: true,
    detached: !isWin,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '0' },
  });
  const pipe = (stream, out) => {
    let buffer = '';
    stream.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop();
      for (const line of lines) if (line.trim()) out.write(`[${name}] ${line}\n`);
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`\n[${name}] stopped (code ${code}). Stopping FitTrack. Fix the error shown above and run "npm run dev" again.`);
      stopAll(code || 1);
    }
  });
  children.push(child);
}

function isUp(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => { res.resume(); resolve(res.statusCode < 500); });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => { req.destroy(); resolve(false); });
  });
}

async function waitUntilReady() {
  for (let i = 0; i < 120 && !shuttingDown; i += 1) {
    const [api, web] = await Promise.all([isUp('http://127.0.0.1:5000/api/health'), isUp('http://127.0.0.1:5173/')]);
    if (api && web) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function openBrowser(url) {
  const command = isWin ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(command, () => {});
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

console.log('\nStarting FitTrack... (press Ctrl + C to stop)\n');
run('backend', backendDir, ['start']);
run('frontend', frontendDir, ['run', 'dev']);

waitUntilReady().then((ready) => {
  if (shuttingDown) return;
  if (ready) {
    console.log(`\n==> FitTrack is ready: ${APP_URL}\n`);
    openBrowser(APP_URL);
  } else {
    console.log('\nStill starting... if nothing opens, check the messages above and open ' + APP_URL + ' manually.');
  }
});
