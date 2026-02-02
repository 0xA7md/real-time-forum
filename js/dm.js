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
        unreadByUser: {}, // { [userId]: count }
        nextBeforeId: 0,
        hasMore: false,
        loadingMore: false,
        listenersBound: false,
        socket: null,
    };

    function getUnreadCount(userId) {
        const key = String(Number(userId) || 0);
        if (!key || key === '0') return 0;
        const v = state.unreadByUser?.[key];
        return Math.max(0, Number(v) || 0);
    }

    function setUnreadCount(userId, count) {
        const key = String(Number(userId) || 0);
        if (!key || key === '0') return;
        if (!state.unreadByUser) state.unreadByUser = {};

        const next = Math.max(0, Number(count) || 0);
        if (next <= 0) {
            delete state.unreadByUser[key];
        } else {
            state.unreadByUser[key] = next;
        }
    }

    function incrementUnread(userId, delta = 1) {
        const cur = getUnreadCount(userId);
        setUnreadCount(userId, cur + (Number(delta) || 1));
    }

    function clearUnreadForUser(userId) {
        setUnreadCount(userId, 0);
    }

    function clearAllUnread() {
        state.unreadByUser = {};
    }

    function ensurePresenceShell() {
        if (document.getElementById('presence-shell')) return;

        const shell = document.createElement('aside');
        shell.id = 'presence-shell';
        shell.className = 'presence-shell';
        shell.setAttribute('aria-label', 'Online and offline users');
        shell.innerHTML = `
            <div class="presence-head">
                <div class="presence-title">Users</div>
                <button type="button" class="presence-refresh" id="presence-refresh" aria-label="Refresh" title="Refresh">
                    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                        <path d="M20 12a8 8 0 1 1-2.3-5.6" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>
                        <path d="M20 4v6h-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
                    </svg>
                </button>
            </div>

            <div class="presence-scroll" role="region" aria-label="Users list">
                <div class="presence-section">
                    <div class="presence-section-title">Online <span id="presence-online-count" class="presence-count">0</span></div>
                    <div id="presence-online" class="presence-list"></div>
                </div>

                <div class="presence-section">
                    <div class="presence-section-title">Offline <span id="presence-offline-count" class="presence-count">0</span></div>
                    <div id="presence-offline" class="presence-list"></div>
                </div>
            </div>
        `;

        document.body.appendChild(shell);

        const refresh = document.getElementById('presence-refresh');
        if (refresh) refresh.addEventListener('click', () => loadUsers().catch(() => {}));
    }

    function setPresenceVisible(visible) {
        ensurePresenceShell();

        const shell = document.getElementById('presence-shell');
        if (!shell) return;

        shell.style.display = visible ? '' : 'none';
        document.body.classList.toggle('presence-open', !!visible);
    }

    function renderPresenceUsers() {
        const onlineBox = document.getElementById('presence-online');
        const offlineBox = document.getElementById('presence-offline');
        if (!onlineBox || !offlineBox) return;

        onlineBox.innerHTML = '';
        offlineBox.innerHTML = '';

        const onlineCount = document.getElementById('presence-online-count');
        const offlineCount = document.getElementById('presence-offline-count');

        const users = Array.isArray(state.users) ? state.users : [];
        const online = users.filter((u) => !!u.online);
        const offline = users.filter((u) => !u.online);

        if (onlineCount) onlineCount.textContent = String(online.length);
        if (offlineCount) offlineCount.textContent = String(offline.length);

        const renderRow = (u) => {
            const row = document.createElement('div');
            row.className = 'presence-user' + (u.online ? ' online' : ' offline');

            const letter = (u.nickname || 'U').toString().trim().slice(0, 1).toUpperCase();
            const last = escapeHtml((u.lastMessage || '').slice(0, 28));

            row.innerHTML = `
                <span class="presence-avatar" aria-hidden="true">${escapeHtml(letter)}</span>
                <span class="user-status-dot ${u.online ? 'online' : 'offline'}" aria-hidden="true"></span>
                <span class="presence-meta">
                    <span class="presence-name">@${escapeHtml(u.nickname)}</span>
                    <span class="presence-last">${last}</span>
                </span>
                <button
                    type="button"
                    class="presence-dm"
                    aria-label="${u.online ? 'Direct message' : 'View messages'}"
                    title="${u.online ? 'Direct message' : 'View messages'}"
                >
                    ${u.online
                        ? `
                            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                <path d="M7 7h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6l-4 3v-3H7a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
                                <path d="M8 11h8M8 14h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                            </svg>
                        `
                        : `
                            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
                                <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" fill="none" stroke="currentColor" stroke-width="2"/>
                            </svg>
                        `}
                </button>
            `;

            const dmBtn = row.querySelector('.presence-dm');
            if (dmBtn) {
                dmBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (typeof window.openDMWithUser === 'function') {
                        window.openDMWithUser(u.userId);
                    }
                });
            }

            row.addEventListener('click', () => {
                if (typeof window.openDMWithUser === 'function') {
                    window.openDMWithUser(u.userId);
                }
            });

            return row;
        };

        online.forEach((u) => onlineBox.appendChild(renderRow(u)));
        offline.forEach((u) => offlineBox.appendChild(renderRow(u)));
    }

    function escapeHtml(v) {
        const d = document.createElement('div');
        d.textContent = (v ?? '').toString();
        return d.innerHTML;
    }

     function formatDate(v) {
        if (!v) return '';
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleString([], {
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    }

    function createMessageRow(m) {
        const mine = Number(m.senderId) === Number(state.meUserId);
        const row = document.createElement('div');

        row.className = `chat-msg ${mine ? 'mine' : 'theirs'}`;
        row.dataset.msgId = m.id;
        row.dataset.senderId = m.senderId;
        const createdMs = m.createdAt ? Date.parse(m.createdAt) : 0;
        row.dataset.createdAtMs = String(Number.isFinite(createdMs) ? createdMs : 0);

        const myNick = state.me?.nickname ?? state.me?.Nickname ?? '';
        const senderNick = mine ? myNick : (m.senderNick ?? m.senderNickname ?? '');
        const senderLabel = senderNick ? `@${senderNick}` : `User ${m.senderId}`;

        row.innerHTML = `
            <div class="chat-msg-head">
                <span class="chat-msg-user">${escapeHtml(senderLabel)}</span>
                <span class="chat-msg-date">${escapeHtml(formatDate(m.createdAt))}</span>
            </div>
            <div class="chat-bubble">${escapeHtml(m.content)}</div>
        `;

        return row;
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
                    <button type="button" class="chat-icon-btn" id="chat-close" aria-label="Back" title="Back">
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

                <div class="presence-scroll" role="region" aria-label="Users list">
                    <div class="presence-section">
                        <div class="presence-section-title">Online <span id="chat-presence-online-count" class="presence-count">0</span></div>
                        <div id="chat-presence-online" class="presence-list"></div>
                    </div>
                    <div class="presence-section">
                        <div class="presence-section-title">Offline <span id="chat-presence-offline-count" class="presence-count">0</span></div>
                        <div id="chat-presence-offline" class="presence-list"></div>
                    </div>
                    <div id="chat-users" class="chat-users" style="display:none;"></div>
                </div>
            </div>

            <div id="chat-chat-screen" class="chat-screen chat-screen-chat" aria-label="Direct messages chat">
                <div class="chat-header">
                    <div class="chat-profile" id="chat-profile" role="group" aria-label="Chat with user">
                        <div id="chat-avatar" class="chat-avatar" aria-hidden="true">U</div>
                        <div class="chat-profile-meta">
                            <div id="chat-with" class="chat-with">Chat</div>
                            <div class="chat-with-sub">
                                <span id="chat-status-dot" class="user-status-dot offline" aria-hidden="true"></span>
                                <span id="chat-status-text" class="chat-status-text">Select a user</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div id="chat-empty" class="chat-empty" role="status" aria-live="polite">
                    <div class="chat-empty-title">No conversation selected</div>
                    <div class="chat-empty-sub">Choose a user from the left to start chatting.</div>
                </div>

                <div id="chat-messages" class="chat-messages" style="display:none;"></div>

                <form id="chat-form" class="chat-form" style="display:none;">
                    <textarea id="chat-input" class="form-input" placeholder="Type a message..." autocomplete="off" disabled></textarea>
                    <button id="chat-send" class="login-btn" type="submit" disabled>Send</button>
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
        // Chat list panel removed; keep for compatibility.
        showChatScreen();
    }

    function showChatScreen() {
        // Single-pane chat layer; no-op hook.
        return;
    }

    function syncChatPane() {
        const empty = document.getElementById('chat-empty');
        const messages = document.getElementById('chat-messages');
        const form = document.getElementById('chat-form');
        const input = document.getElementById('chat-input');
        const send = document.getElementById('chat-send');
        const hasActive = !!state.activeUser;

        if (empty) empty.style.display = hasActive ? 'none' : 'grid';
        if (messages) messages.style.display = hasActive ? '' : 'none';
        if (form) form.style.display = hasActive ? 'flex' : 'none';

        if (!hasActive) {
            if (input) {
                input.value = '';
                input.disabled = true;
                input.placeholder = 'Select a user to start chatting...';
            }
            if (send) send.disabled = true;

            const withEl = document.getElementById('chat-with');
            const dot = document.getElementById('chat-status-dot');
            const status = document.getElementById('chat-status-text');
            const avatar = document.getElementById('chat-avatar');
            if (withEl) withEl.textContent = 'Chat';
            if (avatar) avatar.textContent = 'U';
            if (dot) {
                dot.classList.remove('online');
                dot.classList.add('offline');
            }
            if (status) status.textContent = 'Select a user';
        }
    }

    function updateChatVisibility() {
        const authed = !!state.meUserId;
        const path = location.pathname.replace(/\/+$/, '') || '/';
        const onAuthPage = path === '/' || path === '/login' || path === '/register';

        // Avoid showing chat UI on auth screens (prevents layout shifts / flashes).
        const visible = authed && !onAuthPage;
        setTopButtonVisible(visible);

        if (!visible) {
            closeDrawer();
        }

        // Presence sidebar: authenticated non-auth pages.
        setPresenceVisible(visible);
        if (visible) renderPresenceUsers();
    }
    function renderUsers() {
        const onlineBox = document.getElementById('chat-presence-online');
        const offlineBox = document.getElementById('chat-presence-offline');
        const onlineCount = document.getElementById('chat-presence-online-count');
        const offlineCount = document.getElementById('chat-presence-offline-count');

        // New sidebar (presence-style)
        if (onlineBox && offlineBox) {
            onlineBox.innerHTML = '';
            offlineBox.innerHTML = '';

            const users = Array.isArray(state.users) ? state.users : [];
            const online = users.filter((u) => !!u.online);
            const offline = users.filter((u) => !u.online);
            if (onlineCount) onlineCount.textContent = String(online.length);
            if (offlineCount) offlineCount.textContent = String(offline.length);

            const renderRow = (u) => {
                const row = document.createElement('div');
                row.className = 'presence-user' + (u.online ? ' online' : ' offline') + (state.activeUser && Number(state.activeUser.userId) === Number(u.userId) ? ' active' : '');

                const letter = (u.nickname || 'U').toString().trim().slice(0, 1).toUpperCase();
                const last = escapeHtml((u.lastMessage || '').slice(0, 28));
                const unreadCount = getUnreadCount(u.userId);
                const unreadLabel = unreadCount > 99 ? '99+' : String(unreadCount);

                row.innerHTML = `
                    <span class="presence-avatar" aria-hidden="true">${escapeHtml(letter)}</span>
                    <span class="user-status-dot ${u.online ? 'online' : 'offline'}" aria-hidden="true"></span>
                    <span class="presence-meta">
                        <span class="presence-name">
                            @${escapeHtml(u.nickname)}
                            ${unreadCount > 0 ? `<span class="presence-unread" aria-label="${unreadCount} unread messages">${escapeHtml(unreadLabel)}</span>` : ''}
                        </span>
                        <span class="presence-last">${last}</span>
                    </span>
                    <button
                        type="button"
                        class="presence-dm"
                        aria-label="${u.online ? 'Direct message' : 'View messages'}"
                        title="${u.online ? 'Direct message' : 'View messages'}"
                    >
                        ${u.online
                            ? `
                                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                    <path d="M7 7h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6l-4 3v-3H7a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
                                    <path d="M8 11h8M8 14h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                                </svg>
                            `
                            : `
                                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                    <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
                                    <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" fill="none" stroke="currentColor" stroke-width="2"/>
                                </svg>
                            `}
                    </button>
                `;

                const actionBtn = row.querySelector('.presence-dm');
                if (actionBtn) {
                    actionBtn.addEventListener('click', async (e) => {
                        e.stopPropagation();
                        try {
                            await openConversation(u);
                        } catch {
                            // handled by chat error UI
                        }
                    });
                }

                row.addEventListener('click', async () => {
                    try {
                        await openConversation(u);
                    } catch {
                        // handled by chat error UI
                    }
                });

                return row;
            };

            if (online.length === 0 && offline.length === 0) {
                offlineBox.innerHTML = '<div class="profile-modal-empty">No users</div>';
                return;
            }

            online.forEach((u) => onlineBox.appendChild(renderRow(u)));
            offline.forEach((u) => offlineBox.appendChild(renderRow(u)));
            return;
        }

        // Fallback (legacy chat list)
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
            btn.disabled = false;
            btn.title = u.online ? 'Open chat' : 'View messages';

            const letter = (u.nickname || 'U').toString().trim().slice(0, 1).toUpperCase();
            const unreadCount = getUnreadCount(u.userId);
            const unreadLabel = unreadCount > 99 ? '99+' : String(unreadCount);

            btn.innerHTML = `
                <span class="chat-user-avatar" aria-hidden="true">
                    ${escapeHtml(letter)}
                    ${unreadCount > 0 ? `<span class="chat-user-unread" aria-label="${unreadCount} unread messages">${escapeHtml(unreadLabel)}</span>` : ''}
                </span>
                <span class="user-status-dot ${u.online ? 'online' : 'offline'}" aria-hidden="true"></span>
                <span class="chat-user-meta">
                    <span class="chat-user-name">@${escapeHtml(u.nickname)}</span>
                    <span class="chat-user-last">${escapeHtml((u.lastMessage || '').slice(0, 40))}</span>
                </span>
            `;

            btn.addEventListener('click', async () => {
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
    function appendMessage(m) {
        const box = document.getElementById('chat-messages');
        if (!box) return;

        if (box.querySelector(`[data-msg-id="${m.id}"]`)) return;

        box.appendChild(createMessageRow(m));
        box.scrollTop = box.scrollHeight;
        normalizeChatTimestamps();
    }

    function appendMessages(messages) {
        const box = document.getElementById('chat-messages');
        if (!box) return;

        messages.forEach((m) => {
            if (box.querySelector(`[data-msg-id="${m.id}"]`)) return;
            box.appendChild(createMessageRow(m));
        });
        box.scrollTop = box.scrollHeight;
        normalizeChatTimestamps();
    }
    function updateComposerState() {
        const input = document.getElementById('chat-input');
        const send = document.getElementById('chat-send');
        if (!input || !send) return;
        const v = (input.value || '').trim();
        const online = !!state.activeUser?.online;
        send.disabled = !online || !v;
    }

    function prependMessages(messages) {
        const box = document.getElementById('chat-messages');
        if (!box) return;

        // Keep scroll position stable when prepending older messages.
        const beforeHeight = box.scrollHeight;
        const beforeScrollTop = box.scrollTop;

        // Messages are expected to already be in chronological order (oldest -> newest).
        // Insert as a single fragment at the top to preserve order.
        const frag = document.createDocumentFragment();
        messages.forEach((m) => {
            if (box.querySelector(`[data-msg-id="${m.id}"]`)) return;
            frag.appendChild(createMessageRow(m));
        });

        if (frag.childNodes.length) {
            box.insertBefore(frag, box.firstChild);
        }

        const afterHeight = box.scrollHeight;
        box.scrollTop = beforeScrollTop + (afterHeight - beforeHeight);
        normalizeChatTimestamps();
    }

    async function loadUsers() {
        const res = await fetch(apiUrl('/api/dm/users'), { credentials: 'include' });
        if (!res.ok) return;
        state.users = await res.json();
        renderUsers();
        renderPresenceUsers();
    }
 async function loadHistory(userId, beforeId = 0) {
        const qs = new URLSearchParams({ userId });
        if (beforeId) qs.set('beforeId', beforeId);

        const res = await fetch(apiUrl(`/api/dm/history?${qs}`), { credentials: 'include' });
        if (!res.ok) return null;

        const data = await res.json();

        return {
            // Backend already returns chronological order (oldest -> newest). Preserve it.
            messages: data.messages || [],
            hasMore: !!data.hasMore,
            nextBefore: Number(data.nextBefore) || 0,
            online: !!data.online,
        };
    }

    async function openConversation(u) {
        clearUnreadForUser(u.userId);
        state.activeUser = { userId: u.userId, nickname: u.nickname, online: !!u.online };
        state.nextBeforeId = 0;
        state.hasMore = false;

        const err = document.getElementById('chat-error');
        if (err) err.textContent = '';

        setActiveHeader(state.activeUser);
        renderUsers();

        syncChatPane();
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
        // Initial load: messages should read top-to-bottom (oldest -> newest)
        // New messages will be appended to the end.
        appendMessages(msgs);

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
                showChatScreen();

                // Fresh open: show blank state until a user is chosen.
                state.activeUser = null;
                state.nextBeforeId = 0;
                state.hasMore = false;
                const err = document.getElementById('chat-error');
                if (err) err.textContent = '';
                const box = document.getElementById('chat-messages');
                if (box) box.innerHTML = '';
                syncChatPane();

                try {
                    await loadUsers();
                } catch {}
                syncChatPane();
            });
        }

        const closeBtn = document.getElementById('chat-close');
        if (closeBtn) closeBtn.addEventListener('click', closeDrawer);

        const overlay = document.getElementById('chat-overlay');
        if (overlay) overlay.addEventListener('click', closeDrawer);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && isDrawerOpen()) closeDrawer();
        });

 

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
                    syncChatPane();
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
                // Shift+Enter inserts a newline. Enter sends the message.
                if (e.shiftKey) return;

                e.preventDefault();
                const v = (input.value || '').trim();
                if (!v) return;

                if (typeof form?.requestSubmit === 'function') {
                    form.requestSubmit();
                } else {
                    document.getElementById('chat-send')?.click();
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
                renderPresenceUsers();
                return;
            }

            // Direct message
            if (msg.type === 'dm_message') {
                const dm = msg.dm;
                if (!dm) return;

                const mine = Number(dm.senderId) === Number(state.meUserId);
                const otherUserId = mine ? dm.receiverId : dm.senderId;

                const drawerOpen = isDrawerOpen();
                const viewingThisChat = !!(drawerOpen && state.activeUser && Number(state.activeUser.userId) === Number(otherUserId));

                if (!mine && !viewingThisChat) {
                    incrementUnread(otherUserId, 1);
                    renderUsers();
                }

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
            clearAllUnread();

            setPresenceVisible(false);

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
        showChatScreen();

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
