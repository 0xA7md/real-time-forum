// Direct messages (chat) UI
// - User list visible at all times
// - Ordered by last message desc; users with no messages alphabetical (backend does this)
// - Click a user to load last 10 messages; scroll up loads 10 more (throttled)
// - Can only send to online users

(function () {
    const API_BASE = `${location.protocol}//${location.host}`;
    const apiUrl = (p) => `${API_BASE}${p.startsWith('/') ? '' : '/'}${p}`;

    const state = {
        me: null,
        meUserId: null,
        users: [],
        activeUser: null, // {userId, nickname, online}
        nextBeforeId: 0,
        hasMore: false,
        loadingMore: false,
        listenersBound: false,
        socket: null,
    };

    function escapeHtml(v) {
        const d = document.createElement('div');
        d.textContent = (v ?? '').toString();
        return d.innerHTML;
    }

    function formatDate(v) {
        if (!v) return '';
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) return String(v);
        const now = new Date();
        const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
        const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        if (sameDay) return time;
        const sameYear = d.getFullYear() === now.getFullYear();
        const date = d.toLocaleDateString([], sameYear ? { month: 'short', day: '2-digit' } : { year: 'numeric', month: 'short', day: '2-digit' });
        return `${date} · ${time}`;
    }

    function normalizeChatTimestamps() {
        const box = document.getElementById('chat-messages');
        if (!box) return;

        const rows = Array.from(box.querySelectorAll('.chat-msg'));
        const thresholdMs = 10 * 60 * 1000; // 10 minutes

        let prevSenderId = null;
        let prevMs = null;
        let prevDayKey = null;

        rows.forEach((row) => {
            const senderId = row.dataset.senderId || null;
            const ms = Number(row.dataset.createdAtMs || '0') || 0;
            const dayKey = ms ? new Date(ms).toDateString() : '';

            let hideTime = false;
            if (prevSenderId && prevMs && senderId && ms) {
                const closeInTime = Math.abs(ms - prevMs) <= thresholdMs;
                const sameSender = String(senderId) === String(prevSenderId);
                const sameDay = !!dayKey && dayKey === prevDayKey;
                hideTime = sameSender && closeInTime && sameDay;
            }

            row.classList.toggle('chat-msg--compact-time', hideTime);

            prevSenderId = senderId;
            prevMs = ms;
            prevDayKey = dayKey;
        });
    }

    function throttle(fn, wait) {
        let last = 0;
        let timer = null;
        return function (...args) {
            const now = Date.now();
            const remaining = wait - (now - last);
            if (remaining <= 0) {
                last = now;
                fn.apply(this, args);
            } else if (!timer) {
                timer = setTimeout(() => {
                    timer = null;
                    last = Date.now();
                    fn.apply(this, args);
                }, remaining);
            }
        };
    }

    async function getMe() {
        try {
            const res = await fetch(apiUrl('/api/session'), { method: 'GET', credentials: 'include' });
            if (!res.ok) return null;
            const data = await res.json();
            state.me = data?.user || null;
            state.meUserId = state.me?.id ?? state.me?.ID ?? state.me?.userId ?? state.me?.UserID ?? null;
            return state.me;
        } catch {
            return null;
        }
    }

    function ensureShell() {
        if (document.getElementById('chat-shell')) return;

        const root = document.body;

        const overlay = document.createElement('div');
        overlay.id = 'chat-overlay';
        overlay.className = 'chat-overlay';

        const shell = document.createElement('aside');
        shell.id = 'chat-shell';
        shell.className = 'chat-shell';

        shell.innerHTML = `
            <div id="chat-users-screen" class="chat-screen chat-screen-users" aria-label="Direct messages user list">
                <div class="chat-sidebar-head">
                    <button type="button" class="chat-icon-btn" id="chat-close" aria-label="Close chat" title="Close">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M15 18l-6-6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </button>
                    <div class="chat-title">Chat</div>
                    <button type="button" class="chat-icon-btn" id="chat-refresh" aria-label="Refresh users" title="Refresh">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M20 12a8 8 0 1 1-2.3-5.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                            <path d="M20 4v6h-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </button>
                </div>
                <div id="chat-users" class="chat-users"></div>
            </div>

            <div id="chat-chat-screen" class="chat-screen chat-screen-chat" aria-label="Direct messages chat" style="display:none;">
                <div class="chat-header">
                    <button type="button" class="chat-icon-btn" id="chat-back" aria-label="Back to users" title="Back">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M15 18l-6-6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </button>

                    <button type="button" class="chat-profile" id="chat-profile" aria-label="Open profile">
                        <span id="chat-avatar" class="chat-avatar" aria-hidden="true">U</span>
                        <span class="chat-profile-meta">
                            <span id="chat-with" class="chat-with">@user</span>
                            <span class="chat-with-sub">
                                <span id="chat-status-dot" class="user-status-dot offline" aria-hidden="true"></span>
                                <span id="chat-status-text" class="muted">Offline</span>
                            </span>
                        </span>
                    </button>
                </div>

                <div id="chat-messages" class="chat-messages"></div>

                <form id="chat-form" class="chat-form">
                    <input id="chat-input" class="form-input" type="text" placeholder="Type a message..." autocomplete="off" />
                    <button id="chat-send" class="login-btn" type="submit">Send</button>
                </form>
                <div id="chat-error" class="error-message"></div>
            </div>
        `;

        root.appendChild(overlay);
        root.appendChild(shell);
    }

    function setTopButtonVisible(visible) {
        const btn = document.getElementById('chat-top-btn');
        if (!btn) return;
        btn.style.display = visible ? 'inline-flex' : 'none';
    }

    function isDrawerOpen() {
        return document.getElementById('chat-shell')?.classList.contains('open');
    }

    function openDrawer() {
        const shell = document.getElementById('chat-shell');
        const overlay = document.getElementById('chat-overlay');
        if (!shell || !overlay) return;

        // Lock background scroll (robust across browsers)
        if (!document.body.classList.contains('chat-drawer-open')) {
            const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
            document.body.dataset.chatScrollY = String(scrollY);
            document.body.classList.add('chat-drawer-open');
            document.body.style.position = 'fixed';
            document.body.style.top = `-${scrollY}px`;
            document.body.style.left = '0';
            document.body.style.right = '0';
            document.body.style.width = '100%';
        }

        shell.classList.add('open');
        overlay.classList.add('open');
    }

    function closeDrawer() {
        const shell = document.getElementById('chat-shell');
        const overlay = document.getElementById('chat-overlay');
        if (!shell || !overlay) return;
        shell.classList.remove('open');
        overlay.classList.remove('open');

        // Restore scroll
        const prev = Number(document.body.dataset.chatScrollY || '0') || 0;
        document.body.classList.remove('chat-drawer-open');
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.left = '';
        document.body.style.right = '';
        document.body.style.width = '';
        delete document.body.dataset.chatScrollY;
        window.scrollTo(0, prev);
    }

    function showUsersScreen() {
        const users = document.getElementById('chat-users-screen');
        const chat = document.getElementById('chat-chat-screen');
        if (users) users.style.display = '';
        if (chat) chat.style.display = 'none';
    }

    function showChatScreen() {
        const users = document.getElementById('chat-users-screen');
        const chat = document.getElementById('chat-chat-screen');
        if (users) users.style.display = 'none';
        if (chat) chat.style.display = '';
    }

    function updateChatVisibility() {
        const authed = !!state.meUserId;
        setTopButtonVisible(authed);
        if (!authed) closeDrawer();
    }

    function renderUsers() {
        const box = document.getElementById('chat-users');
        if (!box) return;
        box.innerHTML = '';

        if (!state.users || state.users.length === 0) {
            box.innerHTML = '<div class="profile-modal-empty">No users</div>';
            return;
        }

        state.users.forEach((u) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chat-user' + (state.activeUser && Number(state.activeUser.userId) === Number(u.userId) ? ' active' : '') + (!u.online ? ' offline' : '');
            btn.disabled = !u.online;
            btn.title = u.online ? 'Open chat' : 'Offline';

            const letter = (u.nickname || 'U').toString().trim().slice(0, 1).toUpperCase();

            btn.innerHTML = `
                <span class="chat-user-avatar" aria-hidden="true">${escapeHtml(letter)}</span>
                <span class="user-status-dot ${u.online ? 'online' : 'offline'}" aria-hidden="true"></span>
                <span class="chat-user-meta">
                    <span class="chat-user-name">@${escapeHtml(u.nickname)}</span>
                    <span class="chat-user-last">${escapeHtml((u.lastMessage || '').slice(0, 40))}</span>
                </span>
            `;

            btn.addEventListener('click', async () => {
                if (!u.online) return;
                try {
                    await openConversation(u);
                } catch {
                    // handled by chat error UI
                }
            });
            box.appendChild(btn);
        });
    }

    function setActiveHeader(u) {
        const withEl = document.getElementById('chat-with');
        const dot = document.getElementById('chat-status-dot');
        const status = document.getElementById('chat-status-text');
        const avatar = document.getElementById('chat-avatar');
        const input = document.getElementById('chat-input');
        const send = document.getElementById('chat-send');

        if (withEl) withEl.textContent = `@${u.nickname}`;
        if (avatar) avatar.textContent = (u.nickname || 'U').toString().trim().slice(0, 1).toUpperCase();
        if (dot) {
            dot.classList.toggle('online', !!u.online);
            dot.classList.toggle('offline', !u.online);
        }
        if (status) status.textContent = u.online ? 'Online' : 'Offline';

        // Only allow sending if online
        const disabled = !u.online;
        if (input) {
            input.disabled = disabled;
            input.placeholder = disabled ? 'Cannot message offline user' : 'Type a message...';
        }
        if (send) {
            const v = (input?.value || '').trim();
            send.disabled = disabled || !v;
        }
    }

    function updateComposerState() {
        const input = document.getElementById('chat-input');
        const send = document.getElementById('chat-send');
        if (!input || !send) return;
        const v = (input.value || '').trim();
        const online = !!state.activeUser?.online;
        send.disabled = !online || !v;
    }

    function prependMessages(msgs) {
        const box = document.getElementById('chat-messages');
        if (!box) return;
        const beforeHeight = box.scrollHeight;

        msgs.forEach((m) => {
            // Check if message already exists
            if (document.querySelector(`[data-msg-id="${m.id}"]`)) {
                return;
            }

            const mine = state.me && Number(m.senderId) === Number(state.me.id);
            const row = document.createElement('div');
            row.className = 'chat-msg ' + (mine ? 'mine' : 'theirs');
            row.dataset.msgId = String(m.id);
            row.dataset.senderId = String(m.senderId ?? '');
            row.dataset.createdAtMs = String(Date.parse(m.createdAt) || 0);
            row.innerHTML = `
                <div class="chat-msg-head">
                    <span class="chat-msg-date">${escapeHtml(formatDate(m.createdAt))}</span>
                </div>
                <div class="chat-bubble">${escapeHtml(m.content || '')}</div>
            `;
            box.insertBefore(row, box.firstChild);
        });

        normalizeChatTimestamps();

        // keep scroll position stable when prepending
        const afterHeight = box.scrollHeight;
        box.scrollTop += (afterHeight - beforeHeight);
    }

    function appendMessage(m) {
        const box = document.getElementById('chat-messages');
        if (!box) return;

        // Check if message already exists to avoid duplicates
        if (document.querySelector(`[data-msg-id="${m.id}"]`)) {
            return;
        }

        const mine = state.me && Number(m.senderId) === Number(state.me.id);

        const row = document.createElement('div');
        row.className = 'chat-msg ' + (mine ? 'mine' : 'theirs');
        row.dataset.msgId = String(m.id);
        row.dataset.senderId = String(m.senderId ?? '');
        row.dataset.createdAtMs = String(Date.parse(m.createdAt) || 0);
        row.innerHTML = `
            <div class="chat-msg-head">
                <span class="chat-msg-date">${escapeHtml(formatDate(m.createdAt))}</span>
            </div>
            <div class="chat-bubble">${escapeHtml(m.content || '')}</div>
        `;
        box.appendChild(row);

        normalizeChatTimestamps();
        
        // Always scroll to bottom when new message arrives
        setTimeout(() => {
            box.scrollTop = box.scrollHeight;
        }, 0);
    }

    async function loadUsers() {
        const res = await fetch(apiUrl('/api/dm/users'), { method: 'GET', credentials: 'include' });
        if (!res.ok) throw new Error(await res.text());
        const data = await res.json();
        state.users = Array.isArray(data) ? data : [];
        renderUsers();
    }

    async function loadHistory(userId, beforeId) {
        const qs = new URLSearchParams({ userId: String(userId) });
        if (beforeId) qs.set('beforeId', String(beforeId));
        const res = await fetch(apiUrl(`/api/dm/history?${qs.toString()}`), { method: 'GET', credentials: 'include' });
        if (!res.ok) throw new Error(await res.text());
        return res.json();
    }

    async function openConversation(u) {
        if (!u?.online) {
            const err = document.getElementById('chat-error');
            if (err) err.textContent = 'User is offline';
            return;
        }

        state.activeUser = { userId: u.userId, nickname: u.nickname, online: !!u.online };
        state.nextBeforeId = 0;
        state.hasMore = false;

        const err = document.getElementById('chat-error');
        if (err) err.textContent = '';

        setActiveHeader(state.activeUser);
        renderUsers();

        showChatScreen();

        const box = document.getElementById('chat-messages');
        if (box) {
            box.innerHTML = '';
            box.scrollTop = box.scrollHeight;
        }

        const data = await loadHistory(u.userId, 0);
        state.activeUser.online = !!data.online;
        setActiveHeader(state.activeUser);

        const msgs = Array.isArray(data.messages) ? data.messages : [];
        prependMessages(msgs);

        state.hasMore = !!data.hasMore;
        state.nextBeforeId = Number(data.nextBefore) || 0;

        // Scroll to bottom after initial load
        if (box) box.scrollTop = box.scrollHeight;
    }

    async function loadMore() {
        if (!state.activeUser || !state.hasMore || state.loadingMore) return;
        if (!state.nextBeforeId) return;

        state.loadingMore = true;
        try {
            const data = await loadHistory(state.activeUser.userId, state.nextBeforeId);
            const msgs = Array.isArray(data.messages) ? data.messages : [];
            if (msgs.length) {
                prependMessages(msgs);
            }
            state.hasMore = !!data.hasMore;
            state.nextBeforeId = Number(data.nextBefore) || 0;
        } finally {
            state.loadingMore = false;
        }
    }

    function bindUI() {
        if (state.listenersBound) return;
        state.listenersBound = true;

        const topBtn = document.getElementById('chat-top-btn');
        if (topBtn) {
            topBtn.addEventListener('click', async () => {
                ensureShell();
                openDrawer();
                showUsersScreen();
                try {
                    await loadUsers();
                } catch {}
            });
        }

        const closeBtn = document.getElementById('chat-close');
        if (closeBtn) closeBtn.addEventListener('click', closeDrawer);

        const backBtn = document.getElementById('chat-back');
        if (backBtn) backBtn.addEventListener('click', () => {
            showUsersScreen();
        });

        const overlay = document.getElementById('chat-overlay');
        if (overlay) overlay.addEventListener('click', closeDrawer);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && isDrawerOpen()) closeDrawer();
        });

        const profileBtn = document.getElementById('chat-profile');
        if (profileBtn) {
            profileBtn.addEventListener('click', () => {
                if (!state.activeUser?.userId) return;
                if (typeof navigate === 'function') {
                    navigate(`/profile?user=${encodeURIComponent(String(state.activeUser.userId))}`, 'profile-page');
                }
            });
        }

        const refresh = document.getElementById('chat-refresh');
        if (refresh) refresh.addEventListener('click', () => loadUsers().catch(() => {}));

        const box = document.getElementById('chat-messages');
        if (box) {
            box.addEventListener('scroll', throttle(() => {
                if (box.scrollTop <= 30) {
                    loadMore().catch(() => {});
                }
            }, 350));
        }

        const form = document.getElementById('chat-form');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const err = document.getElementById('chat-error');
                if (err) err.textContent = '';

                if (!state.activeUser) {
                    if (err) err.textContent = 'Please select a user';
                    return;
                }

                if (!state.activeUser.online) {
                    if (err) err.textContent = 'Cannot send messages to offline users';
                    return;
                }

                const input = document.getElementById('chat-input');
                const content = (input?.value || '').trim();
                if (!content) return;

                try {
                    const res = await fetch(apiUrl('/api/dm/send'), {
                        method: 'POST',
                        credentials: 'include',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ userId: state.activeUser.userId, content })
                    });

                    if (!res.ok) {
                        const errMsg = await res.text();
                        if (err) err.textContent = errMsg || 'Failed to send message';
                        return;
                    }

                    // Do NOT append here.
                    // Backend broadcasts the new message over WebSocket; appending here would duplicate it.
                    if (input) input.value = '';

                    updateComposerState();

                    // refresh user list order
                    loadUsers().catch(() => {});
                } catch (e) {
                    if (err) err.textContent = e?.message || 'Failed to send message';
                }
            });
        }

        const input = document.getElementById('chat-input');
        if (input) {
            input.addEventListener('input', updateComposerState);
            input.addEventListener('change', updateComposerState);
            input.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter') return;
                const v = (input.value || '').trim();
                if (!v) {
                    e.preventDefault();
                }
            });
        }
    }

    function ensureSocket() {
        if (state.socket && (state.socket.readyState === WebSocket.OPEN || state.socket.readyState === WebSocket.CONNECTING)) {
            return;
        }

        const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
        state.socket = new WebSocket(wsUrl);

        state.socket.onmessage = (evt) => {
            let msg;
            try { msg = JSON.parse(evt.data); } catch { return; }

            // Presence updates: keep list up to date
            if (msg.type === 'presence') {
                const u = state.users.find(x => Number(x.userId) === Number(msg.userId));
                if (u) u.online = !!msg.online;

                if (state.activeUser && Number(state.activeUser.userId) === Number(msg.userId)) {
                    state.activeUser.online = !!msg.online;
                    setActiveHeader(state.activeUser);
                }
                renderUsers();
                return;
            }

            // Direct message
            if (msg.type === 'dm_message') {
                const dm = msg.dm;
                if (!dm) return;

                // If current conversation matches sender or receiver, append
                if (state.activeUser && (Number(dm.senderId) === Number(state.activeUser.userId) || Number(dm.receiverId) === Number(state.activeUser.userId))) {
                    appendMessage(dm);
                }

                // refresh order
                loadUsers().catch(() => {});
                return;
            }
        };
    }

    async function boot() {
        ensureShell();

        const me = await getMe();
        if (!me) {
            // Logged out: hide + cleanup
            setTopButtonVisible(false);
            closeDrawer();
            showUsersScreen();
            state.activeUser = null;
            state.users = [];

            try {
                if (state.socket) {
                    state.socket.onmessage = null;
                    state.socket.close();
                }
            } catch {}
            state.socket = null;

            return;
        }

        bindUI();
        ensureSocket();

        await loadUsers();

        // Initial + future SPA navigation
        updateChatVisibility();
        window.addEventListener('popstate', updateChatVisibility);
        window.addEventListener('hashchange', updateChatVisibility);
    }

    document.addEventListener('DOMContentLoaded', () => {
        boot().catch((e) => console.error('chat boot error:', e));

        // Re-check session on login/logout.
        window.addEventListener('auth-changed', () => {
            boot().catch((e) => console.error('chat re-boot error:', e));
        });

        // If you navigate with pushState, popstate won't fire.
        window.addEventListener('navigation-changed', () => {
            updateChatVisibility();
        });
    });

    async function openChatWithUser(userId) {
        if (!userId) return false;

        ensureShell();
        openDrawer();
        showUsersScreen();

        if (!state.meUserId) {
            await getMe();
        }

        await loadUsers();

        const uid = Number(userId);
        const u = state.users.find((x) => Number(x.userId ?? x.id ?? x.ID) === uid);
        if (!u) return false;

        if (!u.online) {
            const err = document.getElementById('chat-error');
            if (err) err.textContent = 'User is offline';
            return false;
        }

        await openConversation(u);

        const input = document.getElementById('chat-input');
        if (input) input.focus();

        return true;
    }

    // Expose for other scripts/buttons (e.g., users modal "DM" button)
    window.openDMWithUser = openChatWithUser;
})();
