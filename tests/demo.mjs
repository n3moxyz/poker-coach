// Run from the repo root. Never import this fixture into either application.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build } from '../packages/frontend/node_modules/vite/dist/node/index.js';

const backend = resolve('packages/backend');
const frontend = resolve('packages/frontend');
const require = createRequire(backend + '/package.json');
const express = require('express');
const userId = 'demo-' + randomUUID();
const temp = mkdtempSync('/tmp/poker-coach-');
const pg = temp + '/data';
const web = temp + '/web';
const testing = process.argv[2] === '--test';
const port = testing ? 5186 : Number(process.argv[2] || 5187);
const origin = 'http://127.0.0.1:' + port;
const run = (cmd, args, cwd = backend) =>
  execFileSync(cmd, args, { cwd, stdio: 'inherit' });

let running = false;
function cleanup() {
  if (running) run('pg_ctl', ['-D', pg, '-m', 'fast', '-w', 'stop']);
  rmSync(temp, { recursive: true, force: true });
}
process.once('exit', cleanup);
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit());

// Private Unix socket only. No TCP database or inherited API keys.
process.env.DATABASE_URL = 'postgresql://demo@localhost/postgres?host=' + encodeURIComponent(temp);
process.env.ANTHROPIC_API_KEY = '';
process.env.PRISMA_HIDE_UPDATE_MESSAGE = 'true';
process.env.CLERK_SECRET_KEY = '';
process.env.FRONTEND_URL = origin;
run('initdb', ['-D', pg, '-U', 'demo', '--auth-local=trust', '--auth-host=reject', '--locale=C', '-E', 'UTF8']);
run('pg_ctl', ['-D', pg, '-l', temp + '/postgres.log', '-o', "-c listen_addresses='' -k " + temp, '-w', 'start']);
running = true;
run('npm', ['run', 'db:migrate:deploy']);
run('npm', ['run', 'db:seed']);
run('npm', ['run', 'build']);

process.chdir(frontend);
process.env.VITE_API_URL = '/api';
await build({
  envDir: temp,
  plugins: [{
    name: 'local-fonts-only',
    enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/src/index.css')) return code.replace(/^@import url\('https:.*$/m, '');
    },
  }],
  resolve: {
    // Resolve the fixture's JSX runtime from the frontend package.
    dedupe: ['react', 'react-dom'],
    alias: { '@clerk/clerk-react': resolve('../../tests/demo-user.jsx') },
  },
  define: {
    'import.meta.env.VITE_CLERK_PUBLISHABLE_KEY': JSON.stringify('demo'),
    'import.meta.env.VITE_DEMO_USER': JSON.stringify(userId),
    'import.meta.env.VITE_API_URL': JSON.stringify('/api'),
  },
  build: { outDir: web, emptyOutDir: false },
});
process.chdir(temp);

// Replace the CommonJS export before loading the routers, in this process only.
// Use a different identity on each run to isolate saved sessions.
const auth = require('./dist/middleware/auth.js');
auth.requireAuth = (req, res, next) => {
  if (req.headers.authorization !== 'Bearer ' + userId) return res.sendStatus(401);
  req.auth = { userId, sessionId: userId };
  next();
};
const server = express();
server.use((req, res, next) => {
  if (req.headers.host !== '127.0.0.1:' + port ||
      (req.headers.origin && req.headers.origin !== origin)) return res.sendStatus(403);
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'");
  next();
});
server.use(require('./dist/index.js').app);
server.use(express.static(web));
server.get('*', (_, res) => res.sendFile(web + '/index.html'));
server.listen(port, '127.0.0.1', async () => {
  console.log('Local demo ready at ' + origin);
  if (!testing) return;
  try {
    const { journey } = await import('./journey.mjs');
    await journey(origin, userId, require('./dist/lib/prisma.js').prisma);
    process.exit(0);
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
});
