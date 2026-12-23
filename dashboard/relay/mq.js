#!/usr/bin/env node
/* ── جسر محادثات المشاريع — مركز التحكم ──
   بيسمع رسائل المستخدم على MQTT، بيأكّد الاستلام، بيرد، وبيحفظ نسخة كاملة
   من المحادثة في ../threads.json (اللي التطبيق بيقراه).

   التشغيل:
     npm i --silent mqtt
     WAIT_MS=8000 node mq.js listen
   الرد:
     node mq.js reply <messageId> "<اسم المشروع>" "<نص الرد>"
     node mq.js mirror
   الحذف (بيسيب أثر بيشيل الرسالة من المتصفحات كمان):
     node mq.js delete <messageId> [...]
   كل التفاصيل في README.md */

const mqtt = require('mqtt');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const BROKER = process.env.BROKER || 'wss://broker.emqx.io:8084/mqtt';
const NS = process.env.NS || 'acx/q4w8n2';
const T_IN = `${NS}/in`;     /* رسائل المستخدم */
const T_OUT = `${NS}/out`;    /* ردود المساعد */

const HERE = __dirname;                                   /* dashboard/relay */
const STATE = process.env.STATE || path.join(HERE, 'state.json');
const THREADS = path.resolve(HERE, '..', 'threads.json'); /* dashboard/threads.json */
const REPO = path.resolve(HERE, '..', '..');

const load = () => {
    try {
        const s = JSON.parse(fs.readFileSync(STATE, 'utf8'));
        s.messages = s.messages || []; s.handled = s.handled || []; s.deleted = s.deleted || [];
        return s;
    } catch { return { messages: [], handled: [], deleted: [] }; }
};
const save = (s) => fs.writeFileSync(STATE, JSON.stringify(s, null, 1));
const rid = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function connect(opts = {}) {
    return mqtt.connect(BROKER, Object.assign({
        clientId: 'acx-relay-k7',      /* ثابت: عشان الوسيط يحفظ الرسائل وأنا مش شغال */
        clean: false, protocolVersion: 4,
        reconnectPeriod: 0, connectTimeout: 15000, keepalive: 60,
    }, opts));
}
const quit = (c, code = 0) => { try { c.end(true); } catch { /* ignore */ } setTimeout(() => process.exit(code), 150); };

const args = process.argv.slice(2);
const cmd = args[0] || 'listen';

if (cmd === 'listen') {
    const waitMs = Number(process.env.WAIT_MS || 8000);
    const s = load();
    const client = connect();
    const got = [];
    client.on('connect', () => client.subscribe(T_IN, { qos: 1 }));
    client.on('message', (_t, buf) => {
        let d; try { d = JSON.parse(buf.toString()); } catch { return; }
        if (!d || !d.id || !d.p) return;
        if (s.deleted.includes(d.id) || s.messages.some(m => m.id === d.id)) return;
        got.push({ id: d.id, p: d.p, t: d.t, ts: d.ts });
        s.messages.push({ id: d.id, p: d.p, from: 'you', t: d.t, ts: d.ts });
        if (!s.handled.includes(d.id)) s.handled.push(d.id);
    });
    client.on('error', () => {});
    setTimeout(() => { save(s); console.log(JSON.stringify({ new: got })); quit(client); }, waitMs);
} else if (cmd === 'ack' || cmd === 'reply') {
    const id = args[1], project = args[2];
    const text = cmd === 'reply' ? args[3] : 'تم الاستلام';
    if (!id || !project) { console.log('usage: node mq.js reply <id> "<project>" "<text>"'); process.exit(1); }
    const s = load();
    const client = connect({ clean: true });
    client.on('connect', () => {
        const body = { k: cmd === 'reply' ? 'm' : 'a', id: rid(), p: project, r: id, t: text, ts: Date.now() };
        client.publish(T_OUT, JSON.stringify(body), { qos: 1 }, () => {
            s.messages.push({ id: body.id, p: project, from: 'agent', t: text, ts: body.ts, r: id, k: body.k });
            save(s); console.log('sent', body.id, cmd); quit(client);
        });
    });
    client.on('error', (e) => { console.log('error', e.message); quit(client, 1); });
} else if (cmd === 'delete') {
    const ids = args.slice(1);
    if (!ids.length) { console.log('usage: node mq.js delete <id> [...]'); process.exit(1); }
    const s = load();
    s.messages = s.messages.filter(m => !ids.includes(m.id));
    s.deleted = Array.from(new Set([...s.deleted, ...ids]));
    save(s);
    console.log('deleted', ids.length);
} else if (cmd === 'mirror') {
    const s = load();
    const seen = new Set();
    const messages = s.messages
        .filter(m => !s.deleted.includes(m.id))
        .filter(m => { if (seen.has(m.id)) return false; seen.add(m.id); return true; })
        .sort((a, b) => a.ts - b.ts);
    const doc = { updatedAt: Date.now(), deleted: s.deleted, messages };
    const blob = JSON.stringify(doc, null, 1);
    fs.writeFileSync(THREADS, blob);
    try {
        const st = execFileSync('git', ['-C', REPO, 'status', '--porcelain', 'dashboard/threads.json', 'dashboard/relay/state.json']).toString().trim();
        if (st) {
            execFileSync('git', ['-C', REPO, 'add', 'dashboard/threads.json', 'dashboard/relay/state.json']);
            execFileSync('git', ['-C', REPO, 'commit', '-q', '-m', 'Dashboard: thread history']);
            execFileSync('git', ['-C', REPO, 'push', '-q', 'origin', 'HEAD:main']);
            console.log('mirrored+pushed', messages.length);
        } else console.log('mirrored (unchanged)', messages.length);
    } catch (e) { console.log('mirror push failed', e.message); }
} else {
    console.log('usage: node mq.js [listen|ack <id> <project>|reply <id> <project> <text>|delete <id...>|mirror]');
}
