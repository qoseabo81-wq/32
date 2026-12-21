/**
 * 🔑 كلمة سر لوحة التحكم، قابلة للتغيير من داخل اللوحة نفسها (بدل متغيرات الاستضافة فقط)
 *
 * - أول تفعيل يبقى عبر PANEL_PASSWORD في الاستضافة (8 أحرف فأكثر)، لأنه بدونه لا توجد طريقة
 *   للدخول أصلًا وتغيير أي شيء. بعد أول دخول، يمكن ضبط كلمة سر جديدة من اللوحة فتُخزَّن هنا
 *   وتصبح لها الأولوية الدائمة على PANEL_PASSWORD، ولا تحتاج العودة لإعدادات الاستضافة مجددًا.
 * - تُخزَّن كتجزئة (scrypt) مع ملح عشوائي، وليست نصًا صريحًا، ولا تُعاد إلى المتصفح أبدًا.
 * - الملف: Heba_DB/private/panel-auth.json (مجلد فرعي عمدًا، لا يصل إلى GitHub عبر cloudSync).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(__dirname, '..', 'Heba_DB', 'private');
const FILE = path.join(DIR, 'panel-auth.json');
const KEYLEN = 32;

let mem = null;   // { salt: Buffer, hash: Buffer, updatedAt }
let loaded = false;

function load() {
    if (loaded) return;
    loaded = true;
    try {
        const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
        if (j && typeof j.salt === 'string' && typeof j.hash === 'string' && j.salt && j.hash) {
            mem = { salt: Buffer.from(j.salt, 'hex'), hash: Buffer.from(j.hash, 'hex'), updatedAt: Number(j.updatedAt) || 0 };
        }
    } catch (e) { /* لا ملف بعد */ }
}

function persist() {
    fs.mkdirSync(DIR, { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ salt: mem.salt.toString('hex'), hash: mem.hash.toString('hex'), updatedAt: mem.updatedAt }), { mode: 0o600 });
    fs.renameSync(tmp, FILE);
    try { fs.chmodSync(FILE, 0o600); } catch (e) { /* بعض الأنظمة لا تدعمها */ }
}

const hashOf = (pw, salt) => crypto.scryptSync(String(pw), salt, KEYLEN);

const has = () => { load(); return !!mem; };
const updatedAt = () => { load(); return mem ? mem.updatedAt : 0; };

/** يتحقق من كلمة السر المخزَّنة هنا فقط (وليس PANEL_PASSWORD) */
function verify(input) {
    load();
    if (!mem || typeof input !== 'string' || !input) return false;
    const h = hashOf(input, mem.salt);
    return h.length === mem.hash.length && crypto.timingSafeEqual(h, mem.hash);
}

/** مفتاح ثابت مشتق من كلمة السر المخزَّنة، يُستعمل لتوقيع جلسات اللوحة (HttpOnly cookie) */
function secretBuffer() {
    load();
    if (!mem) return null;
    return crypto.createHmac('sha256', mem.hash).update('kira-panel-session').digest();
}

function save(newPassword) {
    const salt = crypto.randomBytes(16);
    mem = { salt, hash: hashOf(newPassword, salt), updatedAt: Date.now() };
    persist();
}

module.exports = { has, verify, secretBuffer, save, updatedAt };
