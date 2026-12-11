// 回响协议 · 游戏服务器：静态页面 + 自托管引擎 + PeerJS 信令（同一端口）
const path = require('path');
const express = require('express');
const { ExpressPeerServer } = require('peer');

const PORT = +process.env.PORT || 80;
const app = express();
app.disable('x-powered-by');

const nm = p => path.join(__dirname, 'node_modules', p);
const longCache = { maxAge: '7d', immutable: true };
app.use('/vendor/three', express.static(nm('three'), longCache));
app.use('/vendor/peerjs', express.static(nm('peerjs/dist'), longCache));
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, file) => { if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache'); }
}));

// TURN 中继临时凭证（coturn use-auth-secret / REST API 方案，12 小时有效）
const fs = require('fs'), crypto = require('crypto');
let TURN_SECRET = '';
try { TURN_SECRET = fs.readFileSync(path.join(__dirname, 'turn.secret'), 'utf8').trim(); } catch (e) {}
const TURN_PORT = +process.env.TURN_PORT || 443; // TCP 443 在大多数网络（含校园网、公司防火墙）下都能穿透
app.get('/turn', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!TURN_SECRET) return res.json({ iceServers: [] });
  const TURN_HOST = process.env.TURN_HOST || req.hostname; // 未指定时与网页同一主机
  const username = `${Math.floor(Date.now() / 1000) + 12 * 3600}:echo`;
  const credential = crypto.createHmac('sha1', TURN_SECRET).update(username).digest('base64');
  res.json({ iceServers: [
    { urls: `stun:${TURN_HOST}:${TURN_PORT}` },
    { urls: [`turn:${TURN_HOST}:${TURN_PORT}?transport=udp`, `turn:${TURN_HOST}:${TURN_PORT}?transport=tcp`], username, credential }
  ] });
});

const server = app.listen(PORT, () => console.log(`ECHO PROTOCOL server on :${PORT}`));
const peerServer = ExpressPeerServer(server, { path: '/echo', allow_discovery: false, alive_timeout: 60000 });
peerServer.on('connection', c => console.log('peer +', c.getId()));
peerServer.on('disconnect', c => console.log('peer -', c.getId()));
app.use('/peerjs', peerServer);
