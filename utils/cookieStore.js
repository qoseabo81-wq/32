/**
 * 🍪 مخزن كوكيز الجلسة (تعرضه لوحة التحكم)
 *
 * - يحتفظ بأحدث كوكيز جلسة فيسبوك كما يراها البوت، وسجلًا قصيرًا بما تغيّر ومتى (أسماء الكوكيز فقط، بلا قيم).
 * - الملف: Heba_DB/private/cookies.json داخل مجلد فرعي عمدًا، لأن cloudSync يرفع ملفات أعلى Heba_DB فقط،
 *   فلا تصل الكوكيز إلى GitHub. (واسم cookies.json محجوب أيضًا في أوامر ملفات ونسخ.)
 * - الكتابة ذرّية (ملف مؤقت ثم إعادة تسمية) وبصلاحيات 600.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(__dirname, '..', 'Heba_DB', 'private');
const FILE = path.join(DIR, 'cookies.json');
const HISTORY_MAX = 20;
// كوكيز تتغير باستمرار بلا معنى لتسجيل الدخول: لا نعدّها تغييرًا
const VOLATILE = new Set(['presence', 'wd', 'dpr', 'usida']);

let mem = null;            // { state, updatedAt, source, srcHash, history }
let loaded = false;
let checkedAt = 0;         // آخر فحص للجلسة (في الذاكرة فقط)

const sha = t => crypto.createHash('sha1').update(String(t)).digest('hex');
const keyOf = c => String((c && (c.key || c.name)) || '');
const valOf = c => String((c && c.value) == null ? '' : c.value).trim();

function toMap(state, skipVolatile) {
    const m = new Map();
    for (const c of Array.isArray(state) ? state : []) {
        const k = keyOf(c), v = valOf(c);
        if (!k || v === '') continue;
        if (skipVolatile && VOLATILE.has(k)) continue;
        m.set(k, v);
    }
    return m;
}

/** أسماء الكوكيز التي تغيّرت (أُضيفت أو تبدّلت قيمتها أو حُذفت) بين حالتين */
function diffNames(oldState, newState) {
    const a = toMap(oldState, true), b = toMap(newState, true);
    const names = [];
    for (const [k, v] of b) if (a.get(k) !== v) names.push(k);
    for (const k of a.keys()) if (!b.has(k)) names.push(k);
    return names;
}

function load() {
    if (loaded) return;
    loaded = true;
    try {
        const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
        if (j && Array.isArray(j.state) && j.state.length) {
            mem = {
                state: j.state, updatedAt: Number(j.updatedAt) || 0, source: String(j.source || ''),
                srcHash: String(j.srcHash || ''), history: Array.isArray(j.history) ? j.history.slice(-HISTORY_MAX) : []
            };
        }
    } catch (e) { /* لا ملف بعد، أو تالف: نبدأ من الصفر */ }
}

function persist() {
    try {
        fs.mkdirSync(DIR, { recursive: true });
        const tmp = FILE + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(mem), { mode: 0o600 });
        fs.renameSync(tmp, FILE);
        try { fs.chmodSync(FILE, 0o600); } catch (e) { /* بعض الأنظمة لا تدعمها */ }
    } catch (e) {
        console.error('cookieStore: تعذّر حفظ الكوكيز: ' + e.message);
    }
}

/** هل تختلف هذه الكوكيز عن المسجّلة؟ (أو لا يوجد تسجيل بعد) */
function hasChanged(state) {
    load();
    return !mem || diffNames(mem.state, state).length > 0;
}

/**
 * يسجّل الكوكيز إن تغيّرت.
 * @param {Array} state   appState بصيغة key/value
 * @param {{source?:string, srcHash?:string}} opt  source: login | auto | disconnect | panel | file | command
 * @returns {{changed:boolean, first:boolean, names:string[]}}
 */
function save(state, opt = {}) {
    load();
    checkedAt = Date.now();
    const source = opt.source || 'auto';
    const first = !mem;
    const names = first ? [] : diffNames(mem.state, state);
    if (!first && !names.length) {
        if (opt.srcHash && mem.srcHash !== opt.srcHash) { mem.srcHash = opt.srcHash; persist(); }
        return { changed: false, first: false, names: [] };
    }
    const prev = mem ? mem.history : [];
    mem = {
        state: JSON.parse(JSON.stringify(state)), updatedAt: Date.now(), source,
        srcHash: opt.srcHash || (mem && mem.srcHash) || '',
        history: prev.concat([{ t: Date.now(), source, names: names.slice(0, 12), first }]).slice(-HISTORY_MAX)
    };
    persist();
    return { changed: true, first, names };
}

const current = () => { load(); return mem ? mem.state : null; };
const reveal = () => { load(); return mem ? JSON.stringify(mem.state) : ''; };
const touch = () => { checkedAt = Date.now(); };

/** ملخص آمن للوحة: بدون أي قيمة كوكي */
function meta() {
    load();
    if (!mem) return { has: false, checkedAt, history: [] };
    const cu = toMap(mem.state).get('c_user') || '';
    return {
        has: true, account: cu, count: mem.state.length, updatedAt: mem.updatedAt, source: mem.source,
        srcHash: mem.srcHash, checkedAt, history: mem.history.slice().reverse()
    };
}

module.exports = { save, hasChanged, current, reveal, meta, touch, diffNames };
