/**
 * 🔐 حساب البوت (البريد/الرقم + كلمة السر) المضاف من لوحة التحكم
 *
 * - الملف: Heba_DB/private/account.json (مجلد فرعي عمدًا: cloudSync لا يرفعه إلى GitHub).
 * - صلاحيات 600 وكتابة ذرّية (ملف مؤقت ثم إعادة تسمية).
 * - كلمة السر لا تُرسل أبدًا إلى المتصفح، تُرسل فقط حالة «محفوظة».
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'Heba_DB', 'private');
const FILE = path.join(DIR, 'account.json');

let mem = null;
let loaded = false;

function load() {
    if (loaded) return;
    loaded = true;
    try {
        const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
        if (j && typeof j.ident === 'string' && typeof j.password === 'string' && j.ident && j.password) {
            mem = { ident: j.ident, password: j.password, updatedAt: Number(j.updatedAt) || 0 };
        }
    } catch (e) { /* لا ملف بعد */ }
}

function persist() {
    fs.mkdirSync(DIR, { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(mem), { mode: 0o600 });
    fs.renameSync(tmp, FILE);
    try { fs.chmodSync(FILE, 0o600); } catch (e) { /* بعض الأنظمة لا تدعمها */ }
}

/** يتحقق من البريد أو الرقم ويرجع الصيغة المنظّفة. الرقم بالصيغة الدولية بدون + ولا مسافات */
function normalizeIdent(input) {
    const raw = String(input == null ? '' : input).trim();
    if (!raw) throw new Error('اكتب البريد الإلكتروني أو رقم الهاتف');
    if (raw.includes('@')) {
        if (raw.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw)) throw new Error('البريد الإلكتروني غير صالح');
        return raw.toLowerCase();
    }
    const digits = raw.replace(/[\s\-().]/g, '').replace(/^\+/, '').replace(/^00/, '');
    if (!/^\d{7,15}$/.test(digits)) throw new Error('رقم الهاتف غير صالح، اكتبه بالصيغة الدولية (مثال: 2499XXXXXXXX)');
    return digits;
}

const has = () => { load(); return !!mem; };
const get = () => { load(); return mem ? { ident: mem.ident, password: mem.password } : null; };
const updatedAt = () => { load(); return mem ? mem.updatedAt : 0; };

/** يحفظ الحساب. كلمة سر فارغة = إبقاء المحفوظة (تعديل البريد/الرقم فقط) */
function save({ ident, password }) {
    load();
    const id = normalizeIdent(ident);
    let pw = typeof password === 'string' ? password : '';
    if (!pw) {
        if (!mem) throw new Error('اكتب كلمة السر');
        pw = mem.password;
    }
    if (pw.length > 200) throw new Error('كلمة السر طويلة جدًا');
    mem = { ident: id, password: pw, updatedAt: Date.now() };
    persist();
    return { ident: id, updatedAt: mem.updatedAt };
}

function clear() {
    load();
    mem = null;
    try { fs.unlinkSync(FILE); } catch (e) { /* غير موجود */ }
}

/** ملخص آمن للوحة: بدون كلمة السر */
function meta() {
    load();
    if (!mem) return { has: false };
    return { has: true, ident: mem.ident, hasPassword: true, updatedAt: mem.updatedAt };
}

module.exports = { has, get, save, clear, meta, updatedAt, normalizeIdent };
