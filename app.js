/**
 * ==========================================================================
 * 1. تهيئة البيانات والتخزين المحلي (Local Storage & State)
 * ==========================================================================
 */
const STORAGE_KEYS = {
    BLOCKS: 'timeflow_daily_blocks_v1',
    THEME: 'timeflow_theme_v1',
    POMO_SESSIONS: 'timeflow_pomo_sessions_v1'
};

// ملاحظة خصوصية: التطبيق يعمل بالكامل محلياً على جهاز المستخدم (Local-First)
// ولا يقوم بجمع أو إرسال أو مشاركة أي بيانات مع أي خوادم خارجية.

// بيانات افتراضية لتوضيح شكل الجدول الزمني عند الفتح لأول مرة
const DEFAULT_BLOCKS = [
    { id: 'b1', title: 'مراجعة محاضرات البرمجة', start: '08:30', end: '10:30', category: 'study', completed: true },
    { id: 'b2', title: 'تطوير واجهة تطبيق TimeFlow', start: '11:00', end: '13:30', category: 'work', completed: false },
    { id: 'b3', title: 'استراحة غداء وقهوة', start: '13:30', end: '14:30', category: 'rest', completed: false },
    { id: 'b4', title: 'تمرين الجري والمشي السريع', start: '17:00', end: '18:00', category: 'sport', completed: false }
];

const CATEGORY_INFO = {
    study: { label: '📚 دراسة', name: 'الدراسة', color: 'var(--cat-study)' },
    work:  { label: '💼 عمل',   name: 'العمل',   color: 'var(--cat-work)' },
    sport: { label: '🏃 رياضة', name: 'الرياضة', color: 'var(--cat-sport)' },
    rest:  { label: '☕ راحة',  name: 'الراحة',  color: 'var(--cat-rest)' }
};

const VALID_CATEGORIES = Object.keys(CATEGORY_INFO);
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

let state = {
    blocks: [],
    theme: 'light',
    selectedCategory: 'study',
    pomoSessions: 0
};

function isValidTimeString(timeStr) {
    return typeof timeStr === 'string' && TIME_REGEX.test(timeStr);
}

function sanitizeBlockItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 120) : '';
    const start = isValidTimeString(raw.start) ? raw.start : null;
    const end = isValidTimeString(raw.end) ? raw.end : null;
    if (!title || !start || !end) return null;

    const safeId = typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{1,50}$/.test(raw.id)
        ? raw.id
        : 'blk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);

    const category = VALID_CATEGORIES.includes(raw.category) ? raw.category : 'study';
    const completed = Boolean(raw.completed);

    return { id: safeId, title, start, end, category, completed };
}

function loadAppState() {
    try {
        const savedBlocks = localStorage.getItem(STORAGE_KEYS.BLOCKS);
        if (savedBlocks) {
            const parsed = JSON.parse(savedBlocks);
            if (Array.isArray(parsed)) {
                state.blocks = parsed.map(sanitizeBlockItem).filter(Boolean);
            } else {
                state.blocks = [...DEFAULT_BLOCKS];
            }
        } else {
            state.blocks = [...DEFAULT_BLOCKS];
            saveBlocks();
        }

        const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME);
        state.theme = savedTheme === 'dark' ? 'dark' : 'light';

        const savedSessions = localStorage.getItem(STORAGE_KEYS.POMO_SESSIONS);
        const parsedSessions = savedSessions ? parseInt(savedSessions, 10) : 0;
        state.pomoSessions = Number.isFinite(parsedSessions) && parsedSessions >= 0
            ? Math.min(parsedSessions, 99999)
            : 0;
    } catch (e) {
        state.blocks = [...DEFAULT_BLOCKS];
        state.theme = 'light';
        state.pomoSessions = 0;
    }
}

function saveBlocks() {
    try {
        localStorage.setItem(STORAGE_KEYS.BLOCKS, JSON.stringify(state.blocks));
    } catch (e) {
        showToast('تعذر حفظ التغييرات محلياً ⚠️');
    }
    updateHeaderProgress();
    renderStatistics();
}

/**
 * ==========================================================================
 * 2. دوال الوقت وحساب المدة الزمنية تلقائياً (Time Utilities)
 * ==========================================================================
 */
function timeToMinutes(timeStr) {
    if (!isValidTimeString(timeStr)) return 0;
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
}

function formatDurationArabic(startStr, endStr) {
    let diff = timeToMinutes(endStr) - timeToMinutes(startStr);
    if (diff <= 0) diff += 24 * 60; // في حال امتد النشاط لما بعد منتصف الليل

    const hours = Math.floor(diff / 60);
    const mins = diff % 60;

    let parts = [];
    if (hours === 1) parts.push('ساعة واحدة');
    else if (hours === 2) parts.push('ساعتان');
    else if (hours > 2) parts.push(`${hours} ساعات`);

    if (mins > 0) parts.push(`${mins} دقيقة`);
    return parts.join(' و ') || 'أقل من دقيقة';
}

function isBlockActiveNow(startStr, endStr) {
    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();
    const startMins = timeToMinutes(startStr);
    const endMins = timeToMinutes(endStr);
    return currentMins >= startMins && currentMins < endMins;
}

function updateGreetingAndDate() {
    const now = new Date();
    const hour = now.getHours();
    const greetingEl = document.getElementById('greeting-text');
    if (hour < 12) greetingEl.textContent = 'صباح الإنجاز والنشاط ☀️';
    else if (hour < 18) greetingEl.textContent = 'طاب يومك بكل إنتاجية 🌤️';
    else greetingEl.textContent = 'مساء الهدوء والتخطيط 🌙';

    const dateOptions = { weekday: 'long', day: 'numeric', month: 'long' };
    document.getElementById('today-date').textContent = now.toLocaleDateString('ar-EG', dateOptions);
}

/**
 * ==========================================================================
 * 3. عرض الخط الزمني اليومي (Timeline Rendering & Micro-interactions)
 * ==========================================================================
 */
function renderTimeline() {
    const container = document.getElementById('timeline-container');
    
    // ترتيب الأنشطة تلقائياً من الصباح إلى المساء حسب وقت البداية
    const sortedBlocks = [...state.blocks].sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

    // حساب إجمالي الساعات المجدولة
    let totalMinutes = 0;
    sortedBlocks.forEach(b => {
        let d = timeToMinutes(b.end) - timeToMinutes(b.start);
        if (d <= 0) d += 24 * 60;
        totalMinutes += d;
    });
    const totalHoursFormatted = (totalMinutes / 60).toFixed(1).replace('.0', '');
    document.getElementById('total-hours-badge').textContent = `${totalHoursFormatted} ساعة مجدولة`;

    if (sortedBlocks.length === 0) {
        container.innerHTML = `
            <div class="empty-timeline">
                <p style="font-size:28px; margin-bottom:8px;">🗓️</p>
                <p style="font-weight:700;">جدولك اليومي فارغ حالياً</p>
                <p>اضغط على زر (+) بالأسفل لتخطيط ساعات يومك</p>
            </div>
        `;
        return;
    }

    container.innerHTML = sortedBlocks.map(block => {
        const cat = CATEGORY_INFO[block.category] || CATEGORY_INFO.study;
        const durationLabel = formatDurationArabic(block.start, block.end);
        const isCurrent = !block.completed && isBlockActiveNow(block.start, block.end);

        return `
            <div class="timeline-row">
                <div class="time-column">
                    <span>${block.start}</span>
                    <div class="time-line-connector"></div>
                    <span>${block.end}</span>
                </div>

                <article class="block-card ${block.completed ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}" data-cat="${block.category}">
                    <div class="block-info">
                        ${isCurrent ? `<div class="live-badge"><span class="live-dot"></span> جاري الآن</div>` : ''}
                        <h3 class="block-title">${escapeHTML(block.title)}</h3>
                        <div class="block-tags">
                            <span class="cat-pill ${block.category}">${cat.label}</span>
                            <span class="duration-tag">⏱ ${durationLabel}</span>
                        </div>
                    </div>

                    <div class="block-actions">
                        <button class="check-circle-btn" onclick="toggleBlockComplete('${block.id}')" title="إتمام النشاط">✓</button>
                        <button class="del-mini-btn" onclick="deleteBlock('${block.id}')" title="حذف النشاط">✕</button>
                    </div>
                </article>
            </div>
        `;
    }).join('');
}

function updateHeaderProgress() {
    const total = state.blocks.length;
    const done = state.blocks.filter(b => b.completed).length;
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;

    const circumference = 113.097; // 2 * Math.PI * 18
    const offset = circumference - (percent / 100) * circumference;

    document.getElementById('header-progress-circle').style.strokeDashoffset = offset;
    document.getElementById('header-progress-text').textContent = `${percent}%`;
}

function toggleBlockComplete(id) {
    const block = state.blocks.find(b => b.id === id);
    if (block) {
        block.completed = !block.completed;
        saveBlocks();
        renderTimeline();
        if (block.completed) {
            showToast(`أحسنت! أتممت "${block.title}" 🎉`);
        }
    }
}

function deleteBlock(id) {
    if (typeof id !== 'string') return;
    state.blocks = state.blocks.filter(b => b.id !== id);
    saveBlocks();
    renderTimeline();
    showToast('تم حذف النشاط من الجدول 🗑️');
}

function escapeHTML(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * ==========================================================================
 * 4. التحكم بنافذة الإضافة السفلية (Bottom Sheet Modal)
 * ==========================================================================
 */
function openBottomSheet() {
    document.getElementById('bottom-sheet-overlay').classList.add('open');
    document.getElementById('block-title').focus();
}

function closeBottomSheet() {
    document.getElementById('bottom-sheet-overlay').classList.remove('open');
}

function handleAddBlock(e) {
    e.preventDefault();
    const title = document.getElementById('block-title').value.trim().slice(0, 120);
    const start = document.getElementById('block-start').value;
    const end = document.getElementById('block-end').value;

    if (!title || !isValidTimeString(start) || !isValidTimeString(end)) {
        showToast('⚠️ يرجى إدخال عنوان ووقت صحيح');
        return;
    }

    if (start === end) {
        showToast('⚠️ يرجى اختيار وقت نهاية مختلف عن البداية');
        return;
    }

    const safeCategory = VALID_CATEGORIES.includes(state.selectedCategory) ? state.selectedCategory : 'study';

    const newBlock = {
        id: 'blk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        title,
        start,
        end,
        category: safeCategory,
        completed: false
    };

    state.blocks.push(newBlock);
    saveBlocks();
    renderTimeline();
    
    document.getElementById('block-form').reset();
    closeBottomSheet();
    showToast('تمت إضافة النشاط إلى جدولك الزمني ✨');
}

/**
 * ==========================================================================
 * 5. مؤقت التركيز بومودورو (Pomodoro Timer)
 * ==========================================================================
 */
const POMO_MODES = { focus: 25 * 60, break: 5 * 60 };
const POMO_CIRCUMFERENCE = 502.65; // 2 * Math.PI * 80

let pomo = {
    mode: 'focus',
    secondsLeft: POMO_MODES.focus,
    running: false,
    timerId: null
};

function updatePomodoroUI() {
    const mins = Math.floor(pomo.secondsLeft / 60);
    const secs = pomo.secondsLeft % 60;
    document.getElementById('pomo-time-display').textContent = 
        `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    const total = POMO_MODES[pomo.mode];
    const offset = POMO_CIRCUMFERENCE * (1 - pomo.secondsLeft / total);
    document.getElementById('pomo-progress-ring').style.strokeDashoffset = offset;
}

function switchPomodoroMode(mode) {
    stopPomodoro();
    pomo.mode = mode;
    pomo.secondsLeft = POMO_MODES[mode];

    document.getElementById('btn-mode-focus').classList.toggle('active', mode === 'focus');
    document.getElementById('btn-mode-break').classList.toggle('active', mode === 'break');
    document.getElementById('pomo-status-label').textContent = mode === 'focus' ? 'جاهز للانطلاق' : 'وقت الاستراحة';
    document.getElementById('pomo-progress-ring').style.stroke = mode === 'focus' ? 'var(--brand)' : 'var(--cat-sport)';
    
    updatePomodoroUI();
}

function startPomodoro() {
    if (pomo.running) return;
    pomo.running = true;
    document.getElementById('btn-pomo-start').textContent = '⏸ إيقاف مؤقت';
    document.getElementById('pomo-status-label').textContent = pomo.mode === 'focus' ? 'جاري التركيز...' : 'استرخِ قليلاً...';

    pomo.timerId = setInterval(() => {
        if (pomo.secondsLeft > 0) {
            pomo.secondsLeft--;
            updatePomodoroUI();
        } else {
            finishPomodoroSession();
        }
    }, 1000);
}

function stopPomodoro() {
    pomo.running = false;
    clearInterval(pomo.timerId);
    document.getElementById('btn-pomo-start').textContent = '▶ بدء الجلسة';
    document.getElementById('pomo-status-label').textContent = 'متوقف مؤقتاً';
}

function resetPomodoro() {
    stopPomodoro();
    pomo.secondsLeft = POMO_MODES[pomo.mode];
    document.getElementById('pomo-status-label').textContent = 'جاهز للانطلاق';
    updatePomodoroUI();
}

function finishPomodoroSession() {
    stopPomodoro();
    playSoftChime();

    if (pomo.mode === 'focus') {
        state.pomoSessions++;
        try {
            localStorage.setItem(STORAGE_KEYS.POMO_SESSIONS, String(state.pomoSessions));
        } catch (e) {}
        document.getElementById('pomodoro-count-badge').textContent = `${state.pomoSessions} جلسات`;
        showToast('🎉 رائع! أنهيت جلسة تركيز كاملة.');
        switchPomodoroMode('break');
    } else {
        showToast('⏰ انتهت الاستراحة! لنعد للإنجاز.');
        switchPomodoroMode('focus');
    }
}

function playSoftChime() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.5);
    } catch (e) {}
}

/**
 * ==========================================================================
 * 6. تبويب الإحصائيات والمظهر الليلي (Statistics, Theme & Toasts)
 * ==========================================================================
 */
function renderStatistics() {
    const total = state.blocks.length;
    const done = state.blocks.filter(b => b.completed).length;
    document.getElementById('stat-done-count').textContent = `${done} / ${total}`;

    let totalMins = 0;
    const catMinutes = { study: 0, work: 0, sport: 0, rest: 0 };

    state.blocks.forEach(b => {
        let d = timeToMinutes(b.end) - timeToMinutes(b.start);
        if (d <= 0) d += 24 * 60;
        totalMins += d;
        if (catMinutes[b.category] !== undefined) {
            catMinutes[b.category] += d;
        }
    });

    const totalHours = (totalMins / 60).toFixed(1).replace('.0', '');
    document.getElementById('stat-booked-hours').textContent = `${totalHours} س`;

    const breakdownContainer = document.getElementById('category-breakdown-list');
    breakdownContainer.innerHTML = Object.keys(CATEGORY_INFO).map(key => {
        const info = CATEGORY_INFO[key];
        const mins = catMinutes[key];
        const hrs = (mins / 60).toFixed(1).replace('.0', '');
        const pct = totalMins > 0 ? Math.round((mins / totalMins) * 100) : 0;

        return `
            <div>
                <div class="breakdown-item-head">
                    <span>${info.label}</span>
                    <span>${hrs} ساعة (${pct}%)</span>
                </div>
                <div class="breakdown-bar-bg">
                    <div class="breakdown-bar-fill" style="width:${pct}%; background-color:${info.color};"></div>
                </div>
            </div>
        `;
    }).join('');
}

function applyTheme(theme) {
    const safeTheme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', safeTheme);
    try {
        localStorage.setItem(STORAGE_KEYS.THEME, safeTheme);
    } catch (e) {}
    document.getElementById('sun-icon').style.display = safeTheme === 'dark' ? 'block' : 'none';
    document.getElementById('moon-icon').style.display = safeTheme === 'dark' ? 'none' : 'block';
}

function showToast(message) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast-msg';
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 250);
    }, 2600);
}

/**
 * ==========================================================================
 * 7. تشغيل التطبيق وربط الأحداث (Initialization)
 * ==========================================================================
 */
document.addEventListener('DOMContentLoaded', () => {
    loadAppState();
    applyTheme(state.theme);
    updateGreetingAndDate();
    setInterval(updateGreetingAndDate, 60000);

    document.getElementById('pomodoro-count-badge').textContent = `${state.pomoSessions} جلسات`;
    renderTimeline();
    updateHeaderProgress();
    renderStatistics();
    updatePomodoroUI();

    // زر تبديل المظهر الليلي/النهاري
    document.getElementById('theme-toggle-btn').addEventListener('click', () => {
        state.theme = state.theme === 'light' ? 'dark' : 'light';
        applyTheme(state.theme);
        showToast(state.theme === 'dark' ? 'تم تفعيل الوضع الليلي 🌙' : 'تم تفعيل الوضع النهاري ☀️');
    });

    // التنقل بين التبويبات الثلاثة في الشريط السفلي
    document.querySelectorAll('.nav-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
            document.getElementById(btn.dataset.tab).classList.add('active');
        });
    });

    // نافذة إضافة نشاط زمني (Bottom Sheet)
    document.getElementById('fab-add-btn').addEventListener('click', openBottomSheet);
    document.getElementById('close-sheet-btn').addEventListener('click', closeBottomSheet);
    document.getElementById('bottom-sheet-overlay').addEventListener('click', (e) => {
        if (e.target.id === 'bottom-sheet-overlay') closeBottomSheet();
    });

    // اختيار التصنيف داخل النموذج
    document.querySelectorAll('.cat-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            document.querySelectorAll('.cat-chip').forEach(c => c.classList.remove('selected'));
            chip.classList.add('selected');
            const chosenCat = chip.dataset.cat;
            state.selectedCategory = VALID_CATEGORIES.includes(chosenCat) ? chosenCat : 'study';
        });
    });

    document.getElementById('block-form').addEventListener('submit', handleAddBlock);

    // أحداث مؤقت التركيز بومودورو
    document.getElementById('btn-mode-focus').addEventListener('click', () => switchPomodoroMode('focus'));
    document.getElementById('btn-mode-break').addEventListener('click', () => switchPomodoroMode('break'));
    document.getElementById('btn-pomo-start').addEventListener('click', () => pomo.running ? stopPomodoro() : startPomodoro());
    document.getElementById('btn-pomo-reset').addEventListener('click', resetPomodoro);
});