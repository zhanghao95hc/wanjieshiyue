const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn, spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const url = 'http://127.0.0.1:5178/';

function inspect() {
  return new Promise(resolve => {
    const request = http.get(url, response => { let body = ''; response.setEncoding('utf8'); response.on('data', text => { body += text; }); response.on('end', () => resolve(body.includes('万界誓约') ? 'ours' : 'other')); });
    request.on('error', () => resolve('free')); request.setTimeout(1500, () => { request.destroy(); resolve('free'); });
  });
}
function open() {
  if (!process.argv.includes('--no-open')) spawn('cmd.exe', ['/c', 'start', '', url], { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
  console.log('万界誓约已就绪：' + url);
}
(async () => {
  const current = await inspect();
  if (current === 'ours') { open(); return; }
  if (current === 'other') throw new Error('5178端口正在被其他应用使用，请先关闭该服务。');
  if (!fs.existsSync(path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'))) {
    console.log('正在安装首次运行所需的依赖……');
    const install = spawnSync('cmd.exe', ['/c', 'npm', 'install', '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit', windowsHide: true });
    if (install.status !== 0) throw new Error('依赖安装失败，请检查网络或运行 npm install。');
  }
  if (!fs.existsSync(path.join(root, 'dist', 'index.html'))) {
    const build = spawnSync('cmd.exe', ['/c', 'npm', 'run', 'build'], { cwd: root, stdio: 'inherit', windowsHide: true });
    if (build.status !== 0) throw new Error('构建失败，请查看上方提示。');
  }
  const logDir = path.join(root, 'logs'); fs.mkdirSync(logDir, { recursive: true });
  const file = fs.openSync(path.join(logDir, 'preview.log'), 'a');
  const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', '5178', '--strictPort'], { cwd: root, detached: true, windowsHide: true, stdio: ['ignore', file, file] });
  server.unref(); fs.closeSync(file);
  for (let i = 0; i < 50; i++) { await new Promise(resolve => setTimeout(resolve, 200)); if (await inspect() === 'ours') { open(); return; } }
  throw new Error('预览启动失败，请查看 logs/preview.log。');
})().catch(error => { console.error(error.message); process.exitCode = 1; });
