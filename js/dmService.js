// Data + networking layer for the direct message experience. Handles session state,
// unread counts, history pagination, and the realtime socket without touching the UI.
(function () {
    const API_BASE = `${location.protocol}//${location.host}`;
    const apiUrl = (path) => `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;

    const state = {
        me: null,
        meUserId: null,
        users: [],
        activeUser: null,
        unreadByUser: {},
        nextBeforeId: 0,
        hasMore: false,
        loadingMore: false,
        socket: null,
        drawerOpen: false,
        initPromise: null,
        initializing: false,
    };

    const listeners = new Map();

    const emit = (event, payload) => {
        const handlers = listeners.get(event);
        if (!handlers) return;
        handlers.forEach((handler) => {
            try {
                handler(payload);
            } catch (err) {
                console.error('DMService listener error:', err);
            }
        });
    };

    const on = (event, handler) => {
        if (!listeners.has(event)) listeners.set(event, new Set());
        listeners.get(event).add(handler);
        return () => off(event, handler);
    };

    const off = (event, handler) => {
        const handlers = listeners.get(event);
        if (!handlers) return;
        handlers.delete(handler);
    };

    const getUsersSnapshot = () => state.users.map((user) => ({ ...user }));
    const getActiveUser = () => (state.activeUser ? { ...state.activeUser } : null);
    const getCurrentUser = () => (state.me ? { ...state.me } : null);

    const getUnreadCount = (userId) => {
        const key = String(Number(userId) || 0);
        if (!key || key === '0') return 0;
        return Math.max(0, Number(state.unreadByUser?.[key]) || 0);
    };

    const setUnreadCount = (userId, count) => {
        const key = String(Number(userId) || 0);
        if (!key || key === '0') return;
        if (!state.unreadByUser) state.unreadByUser = {};
        const next = Math.max(0, Number(count) || 0);
        if (next <= 0) {
            delete state.unreadByUser[key];
        } else {
            state.unreadByUser[key] = next;
        }
        emit('unread', { userId: Number(key) || 0, count: getUnreadCount(userId) });
    };

    const incrementUnread = (userId, delta = 1) => {
        const cur = getUnreadCount(userId);
        setUnreadCount(userId, cur + (Number(delta) || 1));
    };

    const clearUnreadForUser = (userId) => {
        setUnreadCount(userId, 0);
    };

    const clearAllUnread = () => {
        state.unreadByUser = {};
        emit('unread', null);
    };

    const teardownSocket = () => {
        if (!state.socket) return;
        try {
            state.socket.onopen = null;
            state.socket.onmessage = null;
            state.socket.onerror = null;
            state.socket.onclose = null;
            state.socket.close();
        } catch {}
        state.socket = null;
    };

    const handleLoggedOutState = () => {
        teardownSocket();
        state.me = null;
        state.meUserId = null;
        state.users = [];
        state.activeUser = null;
        state.nextBeforeId = 0;
        state.hasMore = false;
        state.loadingMore = false;
        state.drawerOpen = false;
        clearAllUnread();
        emit('users', []);
        emit('active', null);
        emit('messages:clear');
    };

    const getMe = async () => {
        try {
            const res = await fetch(apiUrl('/api/session'), { method: 'GET', credentials: 'include' });
            if (!res.ok) {
                state.me = null;
                state.meUserId = null;
                return null;
            }
            const data = await res.json();
            state.me = data?.user || null;
            state.meUserId = state.me?.id ?? state.me?.ID ?? state.me?.userId ?? state.me?.UserID ?? null;
            return state.me;
        } catch {
            state.me = null;
            state.meUserId = null;
            return null;
        }
    };

    const loadUsers = async () => {
        if (!state.meUserId) return [];
        try {
            const res = await fetch(apiUrl('/api/dm/users'), { credentials: 'include' });
            if (res.status === 401) {
                emit('session', null);
                handleLoggedOutState();
                return [];
            }
            if (!res.ok) return state.users;
            const data = await res.json();
            state.users = Array.isArray(data) ? data : [];
            emit('users', getUsersSnapshot());
            return state.users;
        } catch {
            return state.users;
        }
    };

    const loadHistory = async (userId, beforeId = 0) => {
        if (!state.meUserId) return null;
        try {
            const params = new URLSearchParams({ userId });
            if (beforeId) params.set('beforeId', beforeId);
            const res = await fetch(apiUrl(`/api/dm/history?${params}`), { credentials: 'include' });
            if (res.status === 401) {
                emit('session', null);
                handleLoggedOutState();
                return null;
            }
            if (!res.ok) return null;
            const data = await res.json();
            return {
                messages: data?.messages || [],
                hasMore: !!data?.hasMore,
                nextBefore: Number(data?.nextBefore) || 0,
                online: !!data?.online,
            };
        } catch {
            return null;
        }
    };

    const ensureSocket = () => {
        if (state.socket && (state.socket.readyState === WebSocket.OPEN || state.socket.readyState === WebSocket.CONNECTING)) {
            return;
        }
        teardownSocket();
        const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
        state.socket = new WebSocket(wsUrl);

        state.socket.onmessage = (event) => {
            let payload;
            try { payload = JSON.parse(event.data); } catch { return; }
            if (!payload) return;

            if (payload.type === 'presence') {
                const target = state.users.find((u) => Number(u.userId) === Number(payload.userId));
                if (target) target.online = !!payload.online;
                if (state.activeUser && Number(state.activeUser.userId) === Number(payload.userId)) {
                    state.activeUser.online = !!payload.online;
                    emit('active', getActiveUser());
                }
                emit('users', getUsersSnapshot());
                return;
            }

            if (payload.type === 'dm_message') {
                const dm = payload.dm;
                if (!dm) return;
                const mine = Number(dm.senderId) === Number(state.meUserId);
                const otherUserId = mine ? dm.receiverId : dm.senderId;
                const viewingCurrent = state.drawerOpen && state.activeUser && Number(state.activeUser.userId) === Number(otherUserId);

                if (!mine && !viewingCurrent) {
                    incrementUnread(otherUserId, 1);
                }

                if (state.activeUser && (Number(dm.senderId) === Number(state.activeUser.userId) || Number(dm.receiverId) === Number(state.activeUser.userId))) {
                    emit('messages:append', dm);
                }

                loadUsers().catch(() => {});
            }
        };

        state.socket.onclose = () => {
            state.socket = null;
        };
    };

    const activateChat = async (targetUser) => {
        const uid = typeof targetUser === 'object' ? targetUser?.userId : targetUser;
        const numericId = Number(uid);
        if (!numericId) throw new Error('Invalid user');
        const user = typeof targetUser === 'object' && targetUser
            ? targetUser
            : state.users.find((u) => Number(u.userId ?? u.id ?? u.ID) === numericId);
        if (!user) throw new Error('User not found');

        const resolvedId = user.userId ?? user.id ?? user.ID;
        const nickname = user.nickname ?? user.Nickname ?? user.username ?? '';

        clearUnreadForUser(resolvedId);

        state.activeUser = {
            userId: resolvedId,
            nickname,
            online: !!user.online,
        };
        emit('active', getActiveUser());

        const data = await loadHistory(resolvedId, 0);
        if (!data) throw new Error('Failed to load conversation');

        state.activeUser.online = !!data.online;
        emit('active', getActiveUser());

        state.hasMore = !!data.hasMore;
        state.nextBeforeId = Number(data.nextBefore) || 0;
        emit('messages:init', Array.isArray(data.messages) ? data.messages : []);
        return data;
    };

    const loadMoreMessages = async () => {
        if (!state.activeUser || !state.hasMore || state.loadingMore || !state.nextBeforeId) return [];
        state.loadingMore = true;
        emit('status', { hasMore: state.hasMore, loadingMore: true });
        try {
            const data = await loadHistory(state.activeUser.userId, state.nextBeforeId);
            const messages = Array.isArray(data?.messages) ? data.messages : [];
            if (messages.length) emit('messages:prepend', messages);
            state.hasMore = !!data?.hasMore;
            state.nextBeforeId = Number(data?.nextBefore) || 0;
            emit('status', { hasMore: state.hasMore, loadingMore: false });
            return messages;
        } finally {
            state.loadingMore = false;
        }
    };

    const sendMessage = async (content) => {
        if (!state.activeUser) throw new Error('No conversation selected');
        if (/<[^>]*>/.test(content || '')) {
            throw new Error('HTML tags are not allowed');
        }
        const body = JSON.stringify({ userId: state.activeUser.userId, content });
        const res = await fetch(apiUrl('/api/dm/send'), {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body,
        });
        if (res.status === 401) {
            emit('session', null);
            handleLoggedOutState();
            throw new Error('Not authenticated');
        }
        if (!res.ok) {
            const errText = await res.text();
            throw new Error(errText || 'Failed to send message');
        }
        return true;
    };

    const loadInitialState = async () => {
        const me = await getMe();
        emit('session', me);
        if (!me) {
            handleLoggedOutState();
            return null;
        }
        ensureSocket();
        await loadUsers();
        return me;
    };

    const init = async () => {
        if (state.initializing && state.initPromise) return state.initPromise;
        state.initializing = true;
        state.initPromise = loadInitialState().finally(() => {
            state.initializing = false;
        });
        return state.initPromise;
    };

    const hasMoreHistory = () => !!state.hasMore;
    const isLoadingMore = () => !!state.loadingMore;
    const setDrawerOpen = (flag) => {
        state.drawerOpen = !!flag;
    };
    const isDrawerOpen = () => !!state.drawerOpen;
    const findUserById = (userId) => {
        const numericId = Number(userId);
        if (!numericId) return null;
        return state.users.find((u) => Number(u.userId ?? u.id ?? u.ID) === numericId) || null;
    };

    window.DMService = {
        init,
        on,
        off,
        refreshUsers: loadUsers,
        activateChat,
        loadMoreMessages,
        sendMessage,
        getUsersSnapshot,
        getActiveUser,
        getCurrentUser,
        getUnreadCount,
        hasMoreHistory,
        isLoadingMore,
        setDrawerOpen,
        isDrawerOpen,
        findUserById,
        clearUnreadForUser,
    };
})();
