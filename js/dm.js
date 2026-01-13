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
        return d.toLocaleString();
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

        const root = document.querySelector('.container') || document.body;
        const shell = document.createElement('div');
        shell.id = 'chat-shell';
        shell.className = 'chat-shell';
        shell.style.display = 'none';

        shell.innerHTML = `
            <div class="chat-sidebar" aria-label="Direct messages user list">
                <div class="chat-sidebar-head">
                    <div class="chat-title">Chat</div>
                    <button type="button" class="login-btn" id="chat-refresh">Refresh</button>
                </div>
                <div id="chat-users" class="chat-users"></div>
            </div>
            <div class="chat-panel" aria-label="Direct messages panel">
                <div id="chat-panel-empty" class="chat-empty">Select a user to start chatting</div>
                <div id="chat-panel-active" class="chat-active" style="display:none;">
                    <div class="chat-header">
                        <div>
                            <div id="chat-with" class="chat-with">@user</div>
                            <div class="chat-with-sub">
                                <span id="chat-status-dot" class="user-status-dot offline" aria-hidden="true"></span>
                                <span id="chat-status-text" class="muted">Offline</span>
                            </div>
                        </div>
                    </div>
                    <div id="chat-messages" class="chat-messages"></div>
                    <form id="chat-form" class="chat-form">
                        <input id="chat-input" class="form-input" type="text" placeholder="Type a message..." autocomplete="off" />
                        <button id="chat-send" class="login-btn" type="submit">Send</button>
                    </form>
                    <div id="chat-error" class="error-message"></div>
                </div>
            </div>
        `;

        root.appendChild(shell);
    }

    function setVisible(visible) {
        const shell = document.getElementById('chat-shell');
        if (!shell) return;
        shell.style.display = visible ? 'grid' : 'none';
    }

    function shouldShowChatForRoute() {
        const p = (location.pathname || '').toLowerCase();
        // Show chat only on home and profile
        return p === '/' || p.includes('index.html') || p.includes('home') || p.includes('profile');
    }

    function updateChatVisibility() {
        const authed = !!state.meUserId;
        setVisible(authed && shouldShowChatForRoute());

        // Also avoid leaving layout padding on pages that should not show chat
        document.body.classList.toggle('chat-visible', authed && shouldShowChatForRoute());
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
            btn.className = 'chat-user' + (state.activeUser && Number(state.activeUser.userId) === Number(u.userId) ? ' active' : '');

            btn.innerHTML = `
                <span class="user-status-dot ${u.online ? 'online' : 'offline'}" aria-hidden="true"></span>
                <span class="chat-user-meta">
                    <span class="chat-user-name">@${escapeHtml(u.nickname)}</span>
                    <span class="chat-user-last">${escapeHtml((u.lastMessage || '').slice(0, 40))}</span>
                </span>
            `;

            btn.addEventListener('click', () => openConversation(u));
            box.appendChild(btn);
        });
    }

    function setActiveHeader(u) {
        const empty = document.getElementById('chat-panel-empty');
        const active = document.getElementById('chat-panel-active');
        const withEl = document.getElementById('chat-with');
        const dot = document.getElementById('chat-status-dot');
        const status = document.getElementById('chat-status-text');
        const input = document.getElementById('chat-input');
        const send = document.getElementById('chat-send');

        if (empty) empty.style.display = 'none';
        if (active) active.style.display = 'flex';

        if (withEl) withEl.textContent = `@${u.nickname}`;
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
        if (send) send.disabled = disabled;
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
            row.innerHTML = `
                <div class="chat-msg-head">
                    <span class="chat-msg-user">${escapeHtml(m.senderNick || '')}</span>
                    <span class="chat-msg-date">${escapeHtml(formatDate(m.createdAt))}</span>
                </div>
                <div class="chat-bubble">${escapeHtml(m.content || '')}</div>
            `;
            box.insertBefore(row, box.firstChild);
        });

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
        row.innerHTML = `
            <div class="chat-msg-head">
                <span class="chat-msg-user">${escapeHtml(m.senderNick || '')}</span>
                <span class="chat-msg-date">${escapeHtml(formatDate(m.createdAt))}</span>
            </div>
            <div class="chat-bubble">${escapeHtml(m.content || '')}</div>
        `;
        box.appendChild(row);
        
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
        state.activeUser = { userId: u.userId, nickname: u.nickname, online: !!u.online };
        state.nextBeforeId = 0;
        state.hasMore = false;

        const err = document.getElementById('chat-error');
        if (err) err.textContent = '';

        setActiveHeader(state.activeUser);
        renderUsers();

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
                if (!content) {
                    if (err) err.textContent = 'Message cannot be empty';
                    return;
                }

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

                    // refresh user list order
                    loadUsers().catch(() => {});
                } catch (e) {
                    if (err) err.textContent = e?.message || 'Failed to send message';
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
            setVisible(false);
            document.body.classList.remove('chat-visible');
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

    function showChatShell() {
        const shell = document.getElementById('chat-shell');
        if (!shell) return;
        shell.style.display = '';
    }

    async function openChatWithUser(userId) {
        if (!userId) return false;

        ensureShell();
        showChatShell();

        if (!state.meUserId) {
            await getMe();
        }

        await loadUsers();

        const uid = Number(userId);
        const u = state.users.find((x) => Number(x.userId ?? x.id ?? x.ID) === uid);
        if (!u) return false;

        await openConversation(u);

        const input = document.getElementById('chat-input');
        if (input) input.focus();

        return true;
    }

    // Expose for other scripts/buttons (e.g., users modal "DM" button)
    window.openDMWithUser = openChatWithUser;
})();
