// UI layer for the DM experience. Relies on DMService for data + realtime events.
(function () {
    const service = window.DMService;
    if (!service) {
        console.warn('DMService is required for dmUI');
        return;
    }

    const escapeHtml = (value) => {
        if (typeof window.escapeHtml === 'function') return window.escapeHtml(value);
        if (value == null) return '';
        const div = document.createElement('div');
        div.textContent = String(value);
        return div.innerHTML;
    };

    const DM_ICON_ONLINE = `
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M7 7h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6l-4 3v-3H7a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"></path>
            <path d="M8 11h8M8 14h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
        </svg>
    `;

    const DM_ICON_OFFLINE = `
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"></path>
            <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" fill="none" stroke="currentColor" stroke-width="2"></path>
        </svg>
    `;

    const throttle = (fn, wait = 350) => {
        let last = 0;
        let timer = null;
        return (...args) => {
            const now = Date.now();
            const remaining = wait - (now - last);
            if (remaining <= 0) {
                last = now;
                fn.apply(null, args);
            } else if (!timer) {
                timer = setTimeout(() => {
                    timer = null;
                    last = Date.now();
                    fn.apply(null, args);
                }, remaining);
            }
        };
    };

    const getInjectedUsersPanelHost = () => document.getElementById('app-users-panel');

    const splitUsersByPresence = () => {
        const list = service.getUsersSnapshot();
        const online = [];
        const offline = [];
        list.forEach((user) => {
            if (!user) return;
            (user.online ? online : offline).push(user);
        });
        return { online, offline };
    };

    const createPresenceRow = (user, onSelect) => {
        const row = document.createElement('div');
        const active = service.getActiveUser();
        const isActive = active && Number(active.userId) === Number(user.userId);
        row.className = 'presence-user' + (user.online ? ' online' : ' offline') + (isActive ? ' active' : '');

        const letter = (user.nickname || 'U').toString().trim().slice(0, 1).toUpperCase();
        const last = escapeHtml((user.lastMessage || '').slice(0, 28));
        const unreadCount = service.getUnreadCount(user.userId);
        const unreadLabel = unreadCount > 99 ? '99+' : String(unreadCount);
        const label = user.online ? 'Direct message' : 'View messages';

        row.innerHTML = `
            <span class="presence-avatar" aria-hidden="true">${escapeHtml(letter)}</span>
            <span class="user-status-dot ${user.online ? 'online' : 'offline'}" aria-hidden="true"></span>
            <span class="presence-meta">
                <span class="presence-name">
                    @${escapeHtml(user.nickname)}
                    ${unreadCount > 0 ? `<span class="presence-unread" aria-label="${unreadCount} unread messages">${escapeHtml(unreadLabel)}</span>` : ''}
                </span>
                <span class="presence-last">${last}</span>
            </span>
            <button type="button" class="presence-dm" aria-label="${label}" title="${label}">
                ${user.online ? DM_ICON_ONLINE : DM_ICON_OFFLINE}
            </button>
        `;

        const handleSelect = (evt) => {
            evt?.stopPropagation?.();
            if (typeof onSelect === 'function') onSelect(user);
        };

        row.addEventListener('click', handleSelect);
        row.querySelector('.presence-dm')?.addEventListener('click', handleSelect);
        return row;
    };

    const paintPresenceList = ({ onlineBox, offlineBox, onlineCount, offlineCount, onSelect }) => {
        if (!onlineBox || !offlineBox) return;
        onlineBox.innerHTML = '';
        offlineBox.innerHTML = '';

        const { online, offline } = splitUsersByPresence();
        if (onlineCount) onlineCount.textContent = String(online.length);
        if (offlineCount) offlineCount.textContent = String(offline.length);

        if (!online.length && !offline.length) {
            offlineBox.innerHTML = '<div class="profile-modal-empty">No users</div>';
            return;
        }

        const renderInto = (items, host) => items.forEach((user) => host.appendChild(createPresenceRow(user, onSelect)));
        renderInto(online, onlineBox);
        renderInto(offline, offlineBox);
    };

    const renderInjectedUsersPanel = () => {
        const host = getInjectedUsersPanelHost();
        if (!host) return;

        if (!host.dataset.presenceBootstrapped) {
            host.innerHTML = `
                <div class="presence-head">
                    <div class="presence-title">Users</div>
                    <button type="button" class="presence-refresh" id="app-users-refresh" aria-label="Refresh" title="Refresh">
                        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                            <path d="M20 12a8 8 0 1 1-2.3-5.6" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"></path>
                            <path d="M20 4v6h-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"></path>
                        </svg>
                    </button>
                </div>

                <div class="presence-scroll" role="region" aria-label="Users list">
                    <div class="presence-section">
                        <div class="presence-section-title">Online <span id="app-users-online-count" class="presence-count">0</span></div>
                        <div id="app-users-online" class="presence-list"></div>
                    </div>

                    <div class="presence-section">
                        <div class="presence-section-title">Offline <span id="app-users-offline-count" class="presence-count">0</span></div>
                        <div id="app-users-offline" class="presence-list"></div>
                    </div>
                </div>
            `;

            host.querySelector('#app-users-refresh')?.addEventListener('click', () => service.refreshUsers().catch(() => {}));
            host.dataset.presenceBootstrapped = '1';
        }

        paintPresenceList({
            onlineBox: host.querySelector('#app-users-online'),
            offlineBox: host.querySelector('#app-users-offline'),
            onlineCount: host.querySelector('#app-users-online-count'),
            offlineCount: host.querySelector('#app-users-offline-count'),
            onSelect: (user) => openDMFromGlobal(user.userId),
        });
    };

    const renderUsersPanel = () => {
        paintPresenceList({
            onlineBox: document.getElementById('chat-presence-online'),
            offlineBox: document.getElementById('chat-presence-offline'),
            onlineCount: document.getElementById('chat-presence-online-count'),
            offlineCount: document.getElementById('chat-presence-offline-count'),
            onSelect: (user) => openConversation(user),
        });
    };

    const renderPresencePanels = () => {
        renderUsersPanel();
        renderInjectedUsersPanel();
    };

    const setTopButtonVisible = (visible) => {
        const btn = document.getElementById('chat-top-btn');
        if (!btn) return;
        btn.style.display = visible ? 'inline-flex' : 'none';
    };

    const ensureShell = () => {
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
                            <path d="M15 18l-6-6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>
                        </svg>
                    </button>

                    <div class="chat-title">Chat</div>

                    <button type="button" class="chat-icon-btn" id="chat-refresh" aria-label="Refresh users" title="Refresh">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M20 12a8 8 0 1 1-2.3-5.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
                            <path d="M20 4v6h-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>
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
    };

    const openDrawer = () => {
        const shell = document.getElementById('chat-shell');
        const overlay = document.getElementById('chat-overlay');
        if (!shell || !overlay) return;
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
        service.setDrawerOpen(true);
    };

    const closeDrawer = () => {
        const shell = document.getElementById('chat-shell');
        const overlay = document.getElementById('chat-overlay');
        if (!shell || !overlay) return;
        shell.classList.remove('open');
        overlay.classList.remove('open');
        service.setDrawerOpen(false);
        const prev = Number(document.body.dataset.chatScrollY || '0') || 0;
        document.body.classList.remove('chat-drawer-open');
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.left = '';
        document.body.style.right = '';
        document.body.style.width = '';
        delete document.body.dataset.chatScrollY;
        window.scrollTo(0, prev);
    };

    const isDrawerOpen = () => service.isDrawerOpen();

    const formatDate = (value) => {
        if (!value) return '';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '';
        return date.toLocaleString([], {
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const createMessageRow = (message) => {
        const current = service.getCurrentUser();
        const currentId = current?.id ?? current?.ID ?? current?.userId ?? current?.UserID;
        const mine = Number(message.senderId) === Number(currentId);
        const row = document.createElement('div');
        row.className = `chat-msg ${mine ? 'mine' : 'theirs'}`;
        row.dataset.msgId = message.id;
        row.dataset.senderId = message.senderId;
        const createdMs = message.createdAt ? Date.parse(message.createdAt) : 0;
        row.dataset.createdAtMs = String(Number.isFinite(createdMs) ? createdMs : 0);

        const myNick = current?.nickname ?? current?.Nickname ?? '';
        const senderNick = mine ? myNick : (message.senderNick ?? message.senderNickname ?? '');
        const senderLabel = senderNick ? `@${senderNick}` : `User ${message.senderId}`;

        row.innerHTML = `
            <div class="chat-msg-head">
                <span class="chat-msg-user">${escapeHtml(senderLabel)}</span>
                <span class="chat-msg-date">${escapeHtml(formatDate(message.createdAt))}</span>
            </div>
            <div class="chat-bubble">${escapeHtml(message.content)}</div>
        `;
        return row;
    };

    const normalizeChatTimestamps = () => {
        const box = document.getElementById('chat-messages');
        if (!box) return;
        const rows = Array.from(box.querySelectorAll('.chat-msg'));
        const thresholdMs = 10 * 60 * 1000;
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
    };

    const renderMessageList = (messages) => {
        const box = document.getElementById('chat-messages');
        if (!box) return;
        box.innerHTML = '';
        const frag = document.createDocumentFragment();
        (Array.isArray(messages) ? messages : []).forEach((message) => {
            frag.appendChild(createMessageRow(message));
        });
        box.appendChild(frag);
        box.scrollTop = box.scrollHeight;
        normalizeChatTimestamps();
    };

    const appendMessages = (messages) => {
        const box = document.getElementById('chat-messages');
        if (!box || !messages?.length) return;
        let appended = false;
        messages.forEach((message) => {
            if (box.querySelector(`[data-msg-id="${message.id}"]`)) return;
            box.appendChild(createMessageRow(message));
            appended = true;
        });
        if (appended) {
            box.scrollTop = box.scrollHeight;
            normalizeChatTimestamps();
        }
    };

    const prependMessages = (messages) => {
        const box = document.getElementById('chat-messages');
        if (!box || !messages?.length) return;
        const beforeHeight = box.scrollHeight;
        const beforeScrollTop = box.scrollTop;
        const fragment = document.createDocumentFragment();
        messages.forEach((message) => {
            if (box.querySelector(`[data-msg-id="${message.id}"]`)) return;
            fragment.appendChild(createMessageRow(message));
        });
        if (fragment.childNodes.length) {
            box.insertBefore(fragment, box.firstChild);
        }
        const afterHeight = box.scrollHeight;
        box.scrollTop = beforeScrollTop + (afterHeight - beforeHeight);
        normalizeChatTimestamps();
    };

    const syncChatPane = () => {
        const empty = document.getElementById('chat-empty');
        const messagesBox = document.getElementById('chat-messages');
        const form = document.getElementById('chat-form');
        const input = document.getElementById('chat-input');
        const send = document.getElementById('chat-send');
        const hasActive = !!service.getActiveUser();
        if (empty) empty.style.display = hasActive ? 'none' : 'grid';
        if (messagesBox) messagesBox.style.display = hasActive ? '' : 'none';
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
    };

    const setActiveHeader = (user) => {
        const withEl = document.getElementById('chat-with');
        const dot = document.getElementById('chat-status-dot');
        const status = document.getElementById('chat-status-text');
        const avatar = document.getElementById('chat-avatar');
        const input = document.getElementById('chat-input');
        const send = document.getElementById('chat-send');
        if (!user) return;
        if (withEl) withEl.textContent = `@${user.nickname}`;
        if (avatar) avatar.textContent = (user.nickname || 'U').toString().trim().slice(0, 1).toUpperCase();
        if (dot) {
            dot.classList.toggle('online', !!user.online);
            dot.classList.toggle('offline', !user.online);
        }
        if (status) status.textContent = user.online ? 'Online' : 'Offline';
        const disabled = !user.online;
        if (input) {
            input.disabled = disabled;
            input.placeholder = disabled ? 'Cannot message offline user' : 'Type a message...';
        }
        if (send) {
            const value = (input?.value || '').trim();
            send.disabled = disabled || !value;
        }
    };

    const updateComposerState = () => {
        const input = document.getElementById('chat-input');
        const send = document.getElementById('chat-send');
        if (!input || !send) return;
        const value = (input.value || '').trim();
        const online = !!service.getActiveUser()?.online;
        send.disabled = !online || !value;
    };

    const openConversation = async (user) => {
        const err = document.getElementById('chat-error');
        if (err) err.textContent = '';
        try {
            await service.activateChat(user);
            syncChatPane();
        } catch (error) {
            if (err) err.textContent = error?.message || 'Failed to open conversation';
        }
    };

    const bindUI = () => {
        if (bindUI.bound) return;
        bindUI.bound = true;
        document.addEventListener('click', async (event) => {
            const btn = event.target?.closest?.('#chat-top-btn');
            if (!btn) return;
            ensureShell();
            openDrawer();
            const err = document.getElementById('chat-error');
            if (err) err.textContent = '';
            const box = document.getElementById('chat-messages');
            if (box) box.innerHTML = '';
            syncChatPane();
            try {
                await service.refreshUsers();
            } catch {}
            renderPresencePanels();
        });

        const closeBtn = document.getElementById('chat-close');
        if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
        const overlay = document.getElementById('chat-overlay');
        if (overlay) overlay.addEventListener('click', closeDrawer);
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && isDrawerOpen()) closeDrawer();
        });

        const refresh = document.getElementById('chat-refresh');
        if (refresh) refresh.addEventListener('click', () => service.refreshUsers().catch(() => {}));

        const messagesBox = document.getElementById('chat-messages');
        if (messagesBox) {
            const onScroll = throttle(() => {
                if (messagesBox.scrollTop <= 30) {
                    service.loadMoreMessages().catch(() => {});
                }
            }, 350);
            messagesBox.addEventListener('scroll', onScroll);
        }

        const form = document.getElementById('chat-form');
        if (form) {
            form.addEventListener('submit', async (event) => {
                event.preventDefault();
                const err = document.getElementById('chat-error');
                if (err) err.textContent = '';
                const active = service.getActiveUser();
                if (!active) {
                    if (err) err.textContent = 'Please select a user';
                    syncChatPane();
                    return;
                }
                if (!active.online) {
                    if (err) err.textContent = 'Cannot send messages to offline users';
                    return;
                }
                const input = document.getElementById('chat-input');
                const content = (input?.value || '').trim();
                if (!content) return;
                try {
                    await service.sendMessage(content);
                    if (input) input.value = '';
                    updateComposerState();
                    service.refreshUsers().catch(() => {});
                } catch (error) {
                    if (err) err.textContent = error?.message || 'Failed to send message';
                }
            });
        }

        const input = document.getElementById('chat-input');
        if (input) {
            input.addEventListener('input', updateComposerState);
            input.addEventListener('change', updateComposerState);
            input.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter') return;
                if (event.shiftKey) return;
                event.preventDefault();
                const value = (input.value || '').trim();
                if (!value) return;
                form?.requestSubmit();
            });
        }
    };

    const updateChatVisibility = async () => {
        let authed = !!service.getCurrentUser();
        if (!authed && typeof window.isAuthenticated === 'function') {
            try {
                authed = await window.isAuthenticated();
            } catch {
                authed = false;
            }
        }
        const path = location.pathname.replace(/\/+$/, '') || '/';
        const onAuthPage = path === '/' || path === '/login' || path === '/register';
        const visible = authed && !onAuthPage;
        setTopButtonVisible(visible);
        if (!visible) {
            closeDrawer();
        } else {
            renderPresencePanels();
        }
        document.body.classList.remove('presence-open');
    };

    async function openDMFromGlobal(userId) {
        const numericId = Number(userId);
        if (!numericId) return false;
        ensureShell();
        openDrawer();
        try {
            const session = await service.init();
            if (!session) return false;
            await service.refreshUsers();
        } catch (err) {
            console.error('DMService open error:', err);
            return false;
        }
        const user = service.findUserById(numericId);
        if (!user) return false;
        await openConversation(user);
        const input = document.getElementById('chat-input');
        if (input) input.focus();
        return true;
    }

    service.on('users', renderPresencePanels);
    service.on('unread', renderPresencePanels);
    service.on('active', (user) => {
        if (user) setActiveHeader(user);
        syncChatPane();
        renderPresencePanels();
    });
    service.on('messages:init', (messages) => {
        renderMessageList(Array.isArray(messages) ? messages : []);
        if (service.getActiveUser()) {
            setActiveHeader(service.getActiveUser());
        }
        syncChatPane();
    });
    service.on('messages:append', (message) => {
        if (message) appendMessages([message]);
    });
    service.on('messages:prepend', (messages) => {
        if (messages?.length) prependMessages(messages);
    });
    service.on('messages:clear', () => {
        renderMessageList([]);
        syncChatPane();
    });
    service.on('session', () => {
        updateChatVisibility();
    });

    const boot = () => {
        if (boot.bound) return;
        boot.bound = true;
        ensureShell();
        bindUI();
        service.init().catch((err) => console.error('DMService init error:', err));
        updateChatVisibility();

        window.addEventListener('auth-changed', () => {
            service.init().catch((err) => console.error('DMService re-init error:', err));
            updateChatVisibility();
        });
        window.addEventListener('navigation-changed', updateChatVisibility);
        window.addEventListener('popstate', updateChatVisibility);
        window.addEventListener('hashchange', updateChatVisibility);
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }

    window.refreshUsersPanel = renderInjectedUsersPanel;
    window.openDMWithUser = openDMFromGlobal;
})();
