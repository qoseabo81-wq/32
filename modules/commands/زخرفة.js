module.exports.config = {
    name: 'زخرفة', aliases: ['زخرف', 'زخارف', 'decor'],
    description: 'يزخرف الاسم الذي تكتبه بعدة زخارف عربية وإنجليزية',
    usage: 'زخرفة <الاسم>  مثال: زخرفة ريمو', category: 'tools', cooldown: 5, adminOnly: false
};

/* ───────── حروف إنجليزية (يونيكود) ───────── */
const cp = n => String.fromCodePoint(n);

// upper/lower/digit: بداية المجال في يونيكود، exc: استثناءات حروف محجوزة
function makeMap(upper, lower, digit, exc = {}) {
    return ch => {
        if (exc[ch]) return cp(exc[ch]);
        const c = ch.charCodeAt(0);
        if (upper != null && c >= 65 && c <= 90) return cp(upper + c - 65);
        if (lower != null && c >= 97 && c <= 122) return cp(lower + c - 97);
        if (digit != null && c >= 48 && c <= 57) return cp(digit + c - 48);
        return ch;
    };
}

const SMALL_CAPS = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ';
const LATIN_STYLES = [
    ['غامق', makeMap(0x1D400, 0x1D41A, 0x1D7CE)],
    ['مائل', makeMap(0x1D434, 0x1D44E, null, { h: 0x210E })],
    ['غامق مائل', makeMap(0x1D468, 0x1D482, 0x1D7CE)],
    ['خط يد', makeMap(0x1D49C, 0x1D4B6, null, { B: 0x212C, E: 0x2130, F: 0x2131, H: 0x210B, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211B, e: 0x212F, g: 0x210A, o: 0x2134 })],
    ['خط يد غامق', makeMap(0x1D4D0, 0x1D4EA, 0x1D7CE)],
    ['قوطي', makeMap(0x1D504, 0x1D51E, null, { C: 0x212D, H: 0x210C, I: 0x2111, R: 0x211C, Z: 0x2128 })],
    ['قوطي غامق', makeMap(0x1D56C, 0x1D586, 0x1D7CE)],
    ['مزدوج', makeMap(0x1D538, 0x1D552, 0x1D7D8, { C: 0x2102, H: 0x210D, N: 0x2115, P: 0x2119, Q: 0x211A, R: 0x211D, Z: 0x2124 })],
    ['سانس غامق', makeMap(0x1D5D4, 0x1D5EE, 0x1D7EC)],
    ['سانس مائل', makeMap(0x1D608, 0x1D622, 0x1D7E2)],
    ['آلة كاتبة', makeMap(0x1D670, 0x1D68A, 0x1D7F6)],
    ['عريض', makeMap(0xFF21, 0xFF41, 0xFF10)],
    ['دوائر', ch => {
        const c = ch.charCodeAt(0);
        if (c >= 65 && c <= 90) return cp(0x24B6 + c - 65);
        if (c >= 97 && c <= 122) return cp(0x24D0 + c - 97);
        if (c >= 49 && c <= 57) return cp(0x2460 + c - 49);
        if (c === 48) return '⓪';
        return ch;
    }],
    ['مربعات', ch => {
        const c = ch.toUpperCase().charCodeAt(0);
        return ch.length === 1 && c >= 65 && c <= 90 && /[a-z]/i.test(ch) ? cp(0x1F130 + c - 65) : ch;
    }],
    ['مربعات سوداء', ch => {
        const c = ch.toUpperCase().charCodeAt(0);
        return ch.length === 1 && c >= 65 && c <= 90 && /[a-z]/i.test(ch) ? cp(0x1F170 + c - 65) : ch;
    }],
    ['صغيرة', ch => (/[a-z]/i.test(ch) && ch.length === 1 ? SMALL_CAPS[ch.toLowerCase().charCodeAt(0) - 97] : ch)]
];

/* ───────── عربي: تطويل وتشكيل ───────── */
const AR_LETTER = /[\u0621-\u064A\u0671-\u06D3]/;
const NON_JOIN = new Set([...'ادذرزوؤةىأإآءٱ']);
const MARKS = ['َ', 'ُ', 'ِ', 'ّ', 'ْ'];

function arabicStyle(str, { tat = 0, marks = false } = {}) {
    const ch = [...str];
    let out = '';
    for (let i = 0; i < ch.length; i++) {
        const c = ch[i];
        out += c;
        if (!AR_LETTER.test(c)) continue;
        if (marks && c !== 'ء') out += MARKS[(i * 2 + 1) % 3]; // فتحة/كسرة/ضمة بالتناوب
        const next = ch[i + 1];
        if (tat && !NON_JOIN.has(c) && next && AR_LETTER.test(next) && next !== 'ء') out += 'ـ'.repeat(tat);
    }
    return out;
}

const WRAPS = [
    ['『', '』'], ['༺', '༻'], ['꧁', '꧂'], ['★彡', '彡★'], ['✦', '✦'], ['♡', '♡'],
    ['﴿', '﴾'], ['𓆩', '𓆪'], ['•°¯`•.', '.•´¯°•'], ['⚜️', '⚜️'], ['☆꧁', '꧂☆'], ['◥', '◤']
];

module.exports.run = async ({ api, event, args, helpers, deco, cfg }) => {
    const raw = args.join(' ').replace(/\s+/g, ' ').trim();
    if (!raw) {
        const p = cfg && cfg.getPrefix ? cfg.getPrefix() : '.';
        return helpers.reply(api, event, deco.warning(`اكتب الاسم بعد الأمر\nمثال: ${p}زخرفة ريمو\nأو: ${p}زخرفة Remo`));
    }
    const name = [...raw].slice(0, 25).join('');
    const hasAr = AR_LETTER.test(name), hasEn = /[A-Za-z]/.test(name);

    const lines = [];
    if (hasAr) {
        lines.push('🌙 عربي', arabicStyle(name, { tat: 1 }), arabicStyle(name, { tat: 3 }), arabicStyle(name, { marks: true }), arabicStyle(name, { tat: 1, marks: true }), '');
    }
    if (hasEn) {
        lines.push('🔤 إنجليزي');
        for (const [, fn] of LATIN_STYLES) lines.push([...name].map(fn).join(''));
        lines.push('');
    }
    const base = hasAr ? arabicStyle(name, { tat: 1 }) : hasEn ? [...name].map(LATIN_STYLES[2][1]).join('') : name; // غامق مائل للإنجليزي
    lines.push('✨ إطارات');
    for (const [l, r] of WRAPS) lines.push(`${l} ${base} ${r}`);

    return helpers.reply(api, event, deco.infoBox(`🎨 زخرفة: ${name}`, lines.join('\n').trim()));
};

module.exports._test = { arabicStyle, LATIN_STYLES };
