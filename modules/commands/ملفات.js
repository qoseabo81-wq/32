const fs = require('fs-extra');
const os = require('os');
const path = require('path');

module.exports.config = {
    name: 'ملفات',
    aliases: ['file', 'getfile', 'ملف'],
    description: 'جلب ملف من ملفات البوت وإرساله داخل نفس المحادثة التي طلبه منها المطور (بدون تعديل أي ملف)',
    usage: 'ملفات [اسم الملف]',
    category: 'admin',
    cooldown: 3,
    adminOnly: true
};

// جذر المشروع، ولا يُسمح بجلب شيء خارجه
const ROOT = path.resolve(__dirname, '..', '..');

// أماكن البحث بالترتيب: مجلد الأوامر ثم بقية المشروع
const SEARCH_DIRS = [
    __dirname,
    path.join(ROOT, 'utils'),
    path.join(ROOT, 'modules'),
    ROOT,
    path.join(ROOT, 'kira-data')
];

// ملفات حساسة لا تُرسل أبداً
const BLOCKED = ['appstate.json', 'cookies.json', '.env'];

const isInsideRoot = p => {
    const rel = path.relative(ROOT, p);
    return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
};

const isBlocked = p => {
    const rel = path.relative(ROOT, p).split(path.sep);
    return rel.includes('node_modules') || rel.includes('.git') || BLOCKED.includes(path.basename(p).toLowerCase());
};

function findFile(name) {
    const hasExt = /\.[a-z0-9]+$/i.test(name);
    const candidates = hasExt ? [name] : [name + '.js', name + '.json', name];

    for (const dir of SEARCH_DIRS) {
        for (const c of candidates) {
            const full = path.resolve(dir, c);
            try {
                if (isInsideRoot(full) && fs.statSync(full).isFile()) return full;
            } catch (_) {}
        }
    }
    return null;
}

function sendAttachment(api, threadID, body, file) {
    return new Promise((resolve, reject) => {
        let finished = false;
        const timer = setTimeout(() => {
            if (finished) return;
            finished = true;
            reject(new Error('انتهت مهلة الإرسال'));
        }, 45000);

        try {
            api.sendMessage({ body, attachment: fs.createReadStream(file) }, threadID, err => {
                if (finished) return;
                finished = true;
                clearTimeout(timer);
                err ? reject(err) : resolve(true);
            });
        } catch (e) {
            if (!finished) {
                finished = true;
                clearTimeout(timer);
                reject(e);
            }
        }
    });
}

module.exports.run = async ({ api, event, args, helpers, cfg }) => {
    const { threadID, senderID, messageReply } = event;
    const devID = String(senderID);

    // 1. المطور فقط
    const isAdmin = !!(cfg && typeof cfg.isAdmin === 'function' && cfg.isAdmin(devID));
    if (!isAdmin) {
        return helpers.reply(api, event, '⛔ هذا الأمر مخصص للمطور فقط.');
    }

    // 2. اسم الملف (من الأمر أو من الرد على رسالة)
    let fileName = args.join(' ').trim();
    if (!fileName && messageReply && messageReply.body) {
        fileName = messageReply.body.trim();
    }

    if (!fileName) {
        return helpers.reply(api, event, '⚠️ يرجى كتابة اسم الملف الذي تريد سحبه.\nمثال: .ملفات ميرا\nأو: .ملفات utils/helpers.js');
    }

    // 3. البحث عن الملف (قراءة فقط)
    const filePath = findFile(fileName);

    if (!filePath) {
        return helpers.reply(api, event, `❌ لم يتم العثور على الملف: ${fileName}\nتأكد من كتابة الاسم بشكل صحيح.`);
    }

    if (isBlocked(filePath)) {
        return helpers.reply(api, event, '⛔ هذا الملف حساس ولا يمكن إرساله.');
    }

    // 4. نسخة مؤقتة تُرسل ثم تُحذف، والملف الأصلي لا يُمس
    const baseName = path.basename(filePath);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'botfile_'));
    const tmpFile = path.join(tmpDir, baseName);
    const body = `📄 تفضل يا مطور، هذا هو الملف: [ ${baseName} ]`;

    try {
        fs.copyFileSync(filePath, tmpFile);

        // الإرسال داخل نفس المجموعة/المحادثة التي طلب منها المطور
        let sent = false;
        let lastErr = null;

        try {
            await sendAttachment(api, threadID, body, tmpFile);
            sent = true;
        } catch (e) {
            lastErr = e;
        }

        // بعض الامتدادات يرفضها ماسنجر: نعيد المحاولة بنسخة بامتداد .txt
        if (!sent) {
            const txtFile = tmpFile + '.txt';
            fs.copyFileSync(filePath, txtFile);

            try {
                await sendAttachment(api, threadID, body + ' (مُرسل بامتداد .txt)', txtFile);
                sent = true;
            } catch (e) {
                lastErr = e;
            }
        }

        if (!sent) {
            console.error('[ملفات] خطأ أثناء الإرسال:', lastErr);
            return helpers.reply(api, event, '❌ حدث خطأ أثناء إرسال الملف.');
        }
    } catch (e) {
        helpers.reply(api, event, `❌ فشل النظام في قراءة الملف: ${e.message}`);
    } finally {
        try { fs.removeSync(tmpDir); } catch (_) {}
    }
};
