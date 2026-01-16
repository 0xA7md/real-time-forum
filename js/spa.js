function showPage(pageId) {
    document.querySelectorAll('[id$="-page"]').forEach(p => {
        p.style.display = 'none';
    });
    document.getElementById(pageId).style.display = 'block';
}

// Page template injection helper. Other page modules (login/register/home/post) inject
// their HTML here so index.html stays as a minimal SPA shell.
function ensurePage(pageId, className, initialDisplay, html) {
    const root = document.getElementById('pages-root');
    if (!root) return null;

    let el = document.getElementById(pageId);
    if (el) return el;

    el = document.createElement('div');
    el.id = pageId;
    if (className) el.className = className;
    el.style.display = initialDisplay ?? 'none';
    el.innerHTML = html || '';
    root.appendChild(el);
    return el;
}

window.ensurePage = ensurePage;

// Hide all pages ASAP to avoid initial flash before route() runs.
(function hidePagesOnBoot() {
    if (document.documentElement) {
        document.documentElement.classList.add('app-booting');
    }
})();

function navigate(path, pageId) {
    history.pushState({}, '', path);
    // Use the router so page-specific loaders (like profile) run.
    route();

    // Some modules (like DM drawer) rely on this because pushState doesn't fire popstate.
    window.dispatchEvent(new Event('navigation-changed'));
}

// Backend API base
// NOTE: Use same-origin so routes resolve correctly behind the same server.
const API_BASE = `${location.protocol}//${location.host}`;
function apiUrl(path) {
    if (!path) return API_BASE;
    return path.startsWith('http') ? path : `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;
}

// Track which profile is currently displayed to route live presence updates.
let currentProfileUserId = null;

function setProfileChatButtonUI(targetUserId, online, visible) {
    const btn = document.getElementById('profile-chat-btn');
    if (!btn) return;

    btn.style.display = visible ? 'inline-flex' : 'none';
    btn.disabled = !online;
    if (targetUserId != null) btn.dataset.userId = String(targetUserId);
    btn.title = online ? 'Chat' : 'User is offline';
    btn.setAttribute('aria-label', online ? 'Open chat' : 'Chat unavailable (offline)');

    btn.onclick = async () => {
        if (btn.disabled) return;
        const uid = btn.dataset.userId;
        if (!uid) return;
        if (typeof window.openDMWithUser === 'function') {
            await window.openDMWithUser(uid);
        }
    };
}

function setProfileStatusUI(online) {
    const statusPill = document.getElementById('profile-status-pill');
    const statusDot = document.getElementById('profile-status-dot');

    if (statusPill) {
        statusPill.textContent = online ? 'Online' : 'Offline';
        statusPill.classList.toggle('online', online);
    }
    if (statusDot) {
        statusDot.classList.toggle('online', online);
        statusDot.classList.toggle('offline', !online);
    }
}

// Called from WebSocket presence messages.
window.handlePresenceUpdate = function handlePresenceUpdate(userId, online) {
    if (userId == null) return;
    if (currentProfileUserId != null && Number(userId) === Number(currentProfileUserId)) {
        setProfileStatusUI(!!online);

        // Keep profile Chat button in sync with live presence
        const btn = document.getElementById('profile-chat-btn');
        if (btn && btn.style.display !== 'none') {
            btn.disabled = !online;
            btn.title = online ? 'Chat' : 'User is offline';
            btn.setAttribute('aria-label', online ? 'Open chat' : 'Chat unavailable (offline)');
        }
    }
};

async function isAuthenticated() {
    try {
        const res = await fetch(apiUrl('/api/session'), { method: 'GET', credentials: 'include' });
        return res.ok;
    } catch {
        return false;
    }
}

async function updateAuthUI() {
    const currentUserSpan = document.getElementById('current-user');
    const userNicknameSpan = document.getElementById('user-username');
    const logoutBtn = document.getElementById('logout-btn');
    const loginLink = document.getElementById('login-link');
    const registerLink = document.getElementById('register-link');
    const profileLink = document.getElementById('profile-link');

    const path = location.pathname.replace(/\/+$/, '') || '/';
    const onProfile = path === '/profile';
    const params = new URLSearchParams(location.search);
    const viewingOtherProfileByQuery = onProfile && !!params.get('user');
    const onAuthPage = path === '/' || path === '/login' || path === '/register';

    // Always prefer server session state.
    const authed = await isAuthenticated();

    // Keep Create Post hidden unless authenticated AND not on auth pages.
    const hideCreatePost = !authed || onAuthPage;
    document.querySelectorAll('.create-post-btn').forEach((el) => {
        el.style.display = hideCreatePost ? 'none' : '';
    });

    if (authed) {
        if (currentUserSpan) currentUserSpan.style.display = 'inline-flex';
        if (logoutBtn) logoutBtn.style.display = 'flex';
        if (loginLink) loginLink.style.display = 'none';
        if (registerLink) registerLink.style.display = 'none';
        // Keep Profile visible on other users' profiles so you can jump back to your own.
        if (profileLink) profileLink.style.display = (onProfile && !viewingOtherProfileByQuery) ? 'none' : 'flex';

            // Always refresh nickname from server so we don't display email identifiers.
            try {
                // Use the same endpoint list as profile loader (some backends differ)
                let me = await fetch(apiUrl('/api/user/me'), { method: 'GET', credentials: 'include' });
                if (!me.ok) me = await fetch(apiUrl('/api/profile'), { method: 'GET', credentials: 'include' });
                if (!me.ok) me = await fetch(apiUrl('/api/me'), { method: 'GET', credentials: 'include' });
                if (!me.ok) me = await fetch(apiUrl('/api/user'), { method: 'GET', credentials: 'include' });
                if (!me.ok) me = await fetch(apiUrl('/api/user/get'), { method: 'GET', credentials: 'include' });
                if (!me.ok) me = await fetch(apiUrl('/api/profile/get'), { method: 'GET', credentials: 'include' });

                if (me.ok) {
                    const u = await me.json();
                    const nick = u.nickname ?? u.Nickname ?? u.NickName ?? u.username ?? u.Username ?? u.name ?? u.Name;
                    if (nick) {
                        localStorage.setItem('loggedInUser', nick);
                        if (userNicknameSpan) userNicknameSpan.textContent = nick;
                    } else {
                        const stored = localStorage.getItem('loggedInUser');
                        if (userNicknameSpan) userNicknameSpan.textContent = stored || 'User';
                    }
                } else {
                    const stored = localStorage.getItem('loggedInUser');
                    if (userNicknameSpan) userNicknameSpan.textContent = stored || 'User';
                }
            } catch {
                const stored = localStorage.getItem('loggedInUser');
                if (userNicknameSpan) userNicknameSpan.textContent = stored || 'User';
            }

        // Warm up realtime socket for authenticated users (presence + reactions)
        if (typeof window.initReactionsSocket === 'function') {
            window.initReactionsSocket();
        }

        return;
    }

    // Not authenticated
    if (currentUserSpan) currentUserSpan.style.display = 'none';
    if (logoutBtn) logoutBtn.style.display = 'none';
    if (loginLink) loginLink.style.display = 'inline-flex';
    if (registerLink) registerLink.style.display = 'inline-flex';
    if (profileLink) profileLink.style.display = 'none';
}

// Inject profile page HTML (kept here because profile routing/logic lives in spa.js)
ensurePage(
    'profile-page',
    'profile-page',
    'none',
    `
    <div class="profile-shell">
        <div class="profile-topbar">
            <a href="/home" class="btn-back" onclick="navigate('/home','home-page'); return false;">Home</a>
        </div>

        <div class="profile-cover" aria-hidden="true"></div>

        <div class="profile-card">
            <div class="profile-header">
                <div class="profile-avatar-wrap">
                    <img class="profile-avatar" alt="Profile avatar" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E%3Crect width='96' height='96' fill='%231a1a2e'/%3E%3Ccircle cx='48' cy='38' r='18' fill='%2300ff88' fill-opacity='0.35'/%3E%3Cpath d='M20 86c6-18 18-26 28-26s22 8 28 26' fill='%2300d4ff' fill-opacity='0.25'/%3E%3C/svg%3E" />
                    <div class="avatar-status" aria-hidden="true"><div class="status-dot" id="profile-status-dot"></div></div>
                </div>

                <div class="profile-head">
                    <div class="profile-name-row">
                        <h2 class="profile-username" id="profile-nickname">...</h2>
                        <div class="profile-action-buttons" aria-label="Profile actions">
                            <button id="profile-chat-btn" class="profile-chat-btn" type="button" style="display:none;" disabled aria-label="Open chat" title="Chat">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                    <path d="M7.8 19.5c.9-1 2-1.5 3.4-1.5h4.2c3 0 5.4-2.1 5.4-4.7V8.7C20.8 6.1 18.4 4 15.4 4H8.6C5.6 4 3.2 6.1 3.2 8.7v4.6c0 1.6.9 3 2.4 3.9V20a.9.9 0 0 0 1.5.7l.7-.7Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                                </svg>
                            </button>
                            <button id="profile-follow-btn" class="follow-btn" style="display:none;">Follow</button>
                        </div>
                    </div>
                    <div class="profile-subrow">
                        <span class="profile-handle" id="profile-email">...</span>
                        <span class="profile-status-pill" id="profile-status-pill">Offline</span>
                    </div>

                    <div class="profile-statsbar" role="group" aria-label="Profile stats">
                        <button type="button" class="profile-stat" id="profile-followers-btn" aria-haspopup="dialog">
                            <span class="profile-stat-value" id="profile-followers-count">0</span>
                            <span class="profile-stat-label">Followers</span>
                        </button>
                        <button type="button" class="profile-stat" id="profile-following-btn" aria-haspopup="dialog">
                            <span class="profile-stat-value" id="profile-following-count">0</span>
                            <span class="profile-stat-label">Following</span>
                        </button>
                        <div class="profile-stat profile-stat-static" aria-label="Posts">
                            <span class="profile-stat-value" id="profile-posts-count">0</span>
                            <span class="profile-stat-label">Posts</span>
                        </div>
                    </div>

                    <div class="profile-meta">
                        <span class="profile-chip" id="profile-fullname">...</span>
                        <span class="profile-chip" id="profile-age">Age: ...</span>
                        <span class="profile-chip" id="profile-gender">Gender: ...</span>
                    </div>
                </div>
            </div>
        </div>

        <div class="profile-content">
            <div class="profile-section">
                <div class="profile-section-header">
                    <h3 class="profile-section-title">Posts</h3>
                    <div class="profile-posts-actions" aria-label="Post list controls">
                        <button type="button" id="profile-posts-show-less" class="login-btn" style="display:none;">Show less</button>
                        <button type="button" id="profile-posts-show-more" class="login-btn" style="display:none;">Show more</button>
                        <button type="button" id="profile-posts-show-all" class="login-btn" style="display:none;">Show all</button>
                    </div>
                </div>

                <div class="home-controls profile-posts-controls" role="region" aria-label="Profile post filter and sort">
                    <div class="home-control-group">
                        <label class="form-label" for="profile-post-search">Search</label>
                        <input id="profile-post-search" class="form-input" type="search" placeholder="Search title/content..." />
                    </div>

                    <div class="home-control-group">
                        <label class="form-label" for="profile-post-filter-category">Category</label>
                        <select id="profile-post-filter-category" class="form-input">
                            <option value="">All</option>
                            <option value="general">General Discussion</option>
                            <option value="technology">Technology</option>
                            <option value="gaming">Gaming</option>
                            <option value="sports">Sports</option>
                            <option value="entertainment">Entertainment</option>
                            <option value="other">Other</option>
                        </select>
                    </div>

                    <div class="home-control-group">
                        <label class="form-label" for="profile-post-sort">Sort</label>
                        <select id="profile-post-sort" class="form-input">
                            <option value="newest" selected>Newest</option>
                            <option value="oldest">Oldest</option>
                            <option value="title_az">Title (A→Z)</option>
                            <option value="title_za">Title (Z→A)</option>
                        </select>
                    </div>

                    <button id="profile-post-filter-reset" class="login-btn" type="button">Reset</button>
                </div>

                <div id="profile-posts" class="posts-container profile-posts-container"></div>
            </div>

            <div id="profile-error" class="error-message"></div>
        </div>
    </div>

    <div id="profile-list-modal" class="profile-modal-overlay" style="display:none;" aria-hidden="true">
        <div class="profile-modal" role="dialog" aria-modal="true" aria-labelledby="profile-modal-title">
            <div class="profile-modal-header">
                <h3 id="profile-modal-title" class="profile-modal-title">List</h3>
                <button type="button" id="profile-modal-close" class="profile-modal-close">Close</button>
            </div>
            <div id="profile-modal-body" class="profile-modal-body"></div>
        </div>
    </div>
    `
);

async function loadProfilePage(targetUserId) {
    const errEl = document.getElementById('profile-error');
    if (errEl) errEl.textContent = '';

    const nicknameEl = document.getElementById('profile-nickname');
    const emailEl = document.getElementById('profile-email');
    const ageEl = document.getElementById('profile-age');
    const genderEl = document.getElementById('profile-gender');
    const fullnameEl = document.getElementById('profile-fullname');
    const statusPill = document.getElementById('profile-status-pill');
    const statusDot = document.getElementById('profile-status-dot');
    currentProfileUserId = null; // Clear the current profile user ID when loading a new profile
    const followersCountEl = document.getElementById('profile-followers-count');
    const followingCountEl = document.getElementById('profile-following-count');
    const postsCountEl = document.getElementById('profile-posts-count');
    const followersBtn = document.getElementById('profile-followers-btn');
    const followingBtn = document.getElementById('profile-following-btn');
    const postsEl = document.getElementById('profile-posts');
    const followBtn = document.getElementById('profile-follow-btn');
    const chatBtn = document.getElementById('profile-chat-btn');

    const modalOverlay = document.getElementById('profile-list-modal');
    const modalTitle = document.getElementById('profile-modal-title');
    const modalBody = document.getElementById('profile-modal-body');
    const modalClose = document.getElementById('profile-modal-close');

    if (nicknameEl && nicknameEl.textContent.trim() === '...') {
        nicknameEl.textContent = localStorage.getItem('loggedInUser') || '—';
    }

    try {
        const qs = targetUserId ? `?userId=${encodeURIComponent(targetUserId)}` : '';
        const res = await fetch(apiUrl(`/api/profile${qs}`), { method: 'GET', credentials: 'include' });
        if (!res.ok) throw new Error('Failed to load profile');
        const u = await res.json();

        // Global header: hide Profile link only on *your own* profile.
        // When viewing someone else, keep it visible as a quick jump back.
        const headerProfileLink = document.getElementById('profile-link');
        if (headerProfileLink) {
            headerProfileLink.style.display = u.is_self ? 'none' : 'flex';
        }

        const followersList = Array.isArray(u.followers) ? u.followers : [];
        const followingList = Array.isArray(u.following) ? u.following : [];

        currentProfileUserId = u.id ?? u.User_ID ?? null;

        let escHandler = null;

        function closeListModal() {
            if (!modalOverlay) return;
            modalOverlay.style.display = 'none';
            modalOverlay.setAttribute('aria-hidden', 'true');

            if (escHandler) {
                document.removeEventListener('keydown', escHandler);
                escHandler = null;
            }
        }

        function openListModal(title, list) {
            if (!modalOverlay || !modalTitle || !modalBody) return;
            modalTitle.textContent = title;
            modalBody.innerHTML = '';

            if (!escHandler) {
                escHandler = (e) => {
                    if (e.key === 'Escape') closeListModal();
                };
                document.addEventListener('keydown', escHandler);
            }

            if (!list || list.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'profile-modal-empty';
                empty.textContent = `No ${title.toLowerCase()} yet.`;
                modalBody.appendChild(empty);
            } else {
                list.forEach((p) => {
                    const row = document.createElement('button');
                    row.type = 'button';
                    row.className = 'profile-modal-row';
                    row.innerHTML = `
                        <span class="profile-modal-avatar" aria-hidden="true"></span>
                        <span class="profile-modal-name">@${(p.nickname || '').toString()}</span>
                        <span class="profile-modal-action">View</span>
                    `;
                    row.addEventListener('click', () => {
                        closeListModal();
                        if (p.id) navigate(`/profile?user=${encodeURIComponent(p.id)}`, 'profile-page');
                    });
                    modalBody.appendChild(row);
                });
            }

            modalOverlay.style.display = 'flex';
            modalOverlay.setAttribute('aria-hidden', 'false');
        }

        // Wire modal close controls
        if (modalClose) modalClose.onclick = () => closeListModal();
        if (modalOverlay) {
            modalOverlay.onclick = (e) => {
                if (e.target === modalOverlay) closeListModal();
            };
        }

        if (nicknameEl) nicknameEl.textContent = u.nickname || '—';
        if (emailEl) emailEl.textContent = u.email || '—';
        if (ageEl) ageEl.textContent = `Age: ${u.age ?? '—'}`;
        if (genderEl) genderEl.textContent = `Gender: ${u.gender || '—'}`;
        if (fullnameEl) {
            const full = `${u.first_name || ''} ${u.last_name || ''}`.trim();
            fullnameEl.textContent = full || '—';
        }

        if (followersCountEl) followersCountEl.textContent = u.followers_count ?? 0;
        if (followingCountEl) followingCountEl.textContent = u.following_count ?? 0;
        if (postsCountEl) postsCountEl.textContent = (u.posts || []).length;

        const online = !!u.online;
        setProfileStatusUI(online);

        // Chat button: only for other users, only when authenticated
        let canChat = false;
        try {
            canChat = (await isAuthenticated()) && typeof window.openDMWithUser === 'function';
        } catch {
            canChat = false;
        }

        setProfileChatButtonUI(u.id, online, !!canChat && !u.is_self);

        // Ensure the button exists but isn't clickable while offline
        if (chatBtn && chatBtn.style.display !== 'none') {
            chatBtn.disabled = !online;
        }

        if (followersBtn) {
            followersBtn.onclick = () => openListModal('Followers', followersList);
        }

        if (followingBtn) {
            followingBtn.onclick = () => openListModal('Following', followingList);
        }

        if (postsEl) {
            const showMoreBtn = document.getElementById('profile-posts-show-more');
            const showLessBtn = document.getElementById('profile-posts-show-less');
            const showAllBtn = document.getElementById('profile-posts-show-all');

            const searchEl = document.getElementById('profile-post-search');
            const categoryEl = document.getElementById('profile-post-filter-category');
            const sortEl = document.getElementById('profile-post-sort');
            const resetEl = document.getElementById('profile-post-filter-reset');

            // Reset visibility on each profile load
            const posts = Array.isArray(u.posts) ? u.posts : [];
            let visibleCount = 3;
            let showAllMode = false;

            const toHomeShape = (p) => {
                const postId = p.id ?? p.postId ?? p.PostID ?? p.PostId;
                return {
                    PostID: postId,
                    UserID: p.user_id ?? u.id,
                    Nickname: p.nickname ?? u.nickname,
                    Title: p.title,
                    Content: p.content,
                    Category: p.category,
                    CreatedAt: p.created_at,
                    Likes: p.likes ?? 0,
                    Dislikes: p.dislikes ?? 0,
                    CommentsCount: p.comments_count ?? p.commentsCount ?? 0,
                };
            };

            const normalize = (v) => (v ?? '').toString().toLowerCase().trim();

            function getFilteredSorted() {
                const q = normalize(searchEl?.value);
                const cat = normalize(categoryEl?.value);
                const sort = normalize(sortEl?.value) || 'newest';

                let out = posts.slice();

                if (cat) {
                    out = out.filter((p) => normalize(p.category) === cat);
                }

                if (q) {
                    out = out.filter((p) => {
                        const t = normalize(p.title);
                        const c = normalize(p.content);
                        return t.includes(q) || c.includes(q);
                    });
                }

                const dateMs = (p) => {
                    const raw = p.created_at;
                    const ms = raw ? Date.parse(raw) : NaN;
                    return Number.isFinite(ms) ? ms : 0;
                };

                if (sort === 'oldest') {
                    out.sort((a, b) => dateMs(a) - dateMs(b));
                } else if (sort === 'title_az') {
                    out.sort((a, b) => normalize(a.title).localeCompare(normalize(b.title)));
                } else if (sort === 'title_za') {
                    out.sort((a, b) => normalize(b.title).localeCompare(normalize(a.title)));
                } else {
                    // newest
                    out.sort((a, b) => dateMs(b) - dateMs(a));
                }

                return out;
            }

            function render() {
                postsEl.innerHTML = '';

                const filtered = getFilteredSorted();
                const effectiveVisible = showAllMode ? filtered.length : Math.min(visibleCount, filtered.length);
                const slice = filtered.slice(0, effectiveVisible);

                slice.forEach((p) => {
                    const shaped = toHomeShape(p);
                    let el = null;
                    if (typeof window.createPostElement === 'function') {
                        el = window.createPostElement(shaped);
                    } else {
                        // Fallback: minimal clickable card if home renderer isn't available
                        el = document.createElement('div');
                        el.className = 'profile-post-card';
                        el.setAttribute('data-post-id', String(shaped.PostID ?? ''));
                        el.setAttribute('tabindex', '0');
                        el.setAttribute('role', 'button');
                        el.innerHTML = `
                            <div class="profile-post-title">${shaped.Title}</div>
                            <p class="profile-post-meta">${shaped.Category || 'General'} · ${new Date(shaped.CreatedAt).toLocaleString()}</p>
                            <p class="profile-post-snippet">${(shaped.Content || '').slice(0, 160)}${(shaped.Content || '').length > 160 ? '…' : ''}</p>
                        `;
                        el.addEventListener('click', async () => {
                            if (typeof window.openPostModal === 'function') await window.openPostModal(shaped);
                        });
                        el.addEventListener('keydown', async (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                if (typeof window.openPostModal === 'function') await window.openPostModal(shaped);
                            }
                        });
                    }
                    if (el) postsEl.appendChild(el);
                });

                if (!postsEl.children.length) {
                    const empty = document.createElement('p');
                    empty.className = 'muted';
                    empty.textContent = 'No posts yet';
                    postsEl.appendChild(empty);
                }

                // Button state

                const canShowMore = !showAllMode && visibleCount < filtered.length;
                const canShowLess = filtered.length > 3 && (showAllMode || visibleCount > 3);
                const canShowAll = !showAllMode && filtered.length > 3;

                if (showMoreBtn) showMoreBtn.style.display = canShowMore ? 'inline-flex' : 'none';
                if (showLessBtn) showLessBtn.style.display = canShowLess ? 'inline-flex' : 'none';
                if (showAllBtn) showAllBtn.style.display = canShowAll ? 'inline-flex' : 'none';
            }

            if (showMoreBtn) {
                showMoreBtn.onclick = () => {
                    showAllMode = false;
                    visibleCount = Math.min(visibleCount + 3, getFilteredSorted().length);
                    render();
                };
            }

            if (showLessBtn) {
                showLessBtn.onclick = () => {
                    visibleCount = 3;
                    showAllMode = false;
                    render();
                };
            }

            if (showAllBtn) {
                showAllBtn.onclick = () => {
                    showAllMode = true;
                    render();
                };
            }

            const onFilterChange = () => {
                // Always apply filters to ALL posts, then paginate from the top
                visibleCount = 3;
                showAllMode = false;
                render();
            };

            if (searchEl) searchEl.oninput = onFilterChange;
            if (categoryEl) categoryEl.onchange = onFilterChange;
            if (sortEl) sortEl.onchange = onFilterChange;

            if (resetEl) {
                resetEl.onclick = () => {
                    if (searchEl) searchEl.value = '';
                    if (categoryEl) categoryEl.value = '';
                    if (sortEl) sortEl.value = 'newest';
                    visibleCount = 3;
                    showAllMode = false;
                    render();
                };
            }

            render();
        }

        if (followBtn) {
            followBtn.style.display = u.is_self ? 'none' : 'inline-flex';
            followBtn.dataset.userId = u.id;
            followBtn.textContent = u.is_following ? 'Following' : 'Follow';
            followBtn.classList.toggle('is-following', !!u.is_following);
        }
    } catch (e) {
        console.error('loadProfilePage error:', e);
        if (errEl) errEl.textContent = e?.message || 'Failed to load profile.';
    }
}

function logout() {
    // Call logout endpoint
    fetch(apiUrl('/api/logout'), { method: 'POST', credentials: 'include' }).then(() => {
        if (typeof window.closeReactionsSocket === 'function') {
            window.closeReactionsSocket();
        }
        localStorage.removeItem('loggedInUser');
        updateAuthUI();

        // Let DM sidebar react immediately
        window.dispatchEvent(new Event('auth-changed'));

        navigate('/login', 'login-page');
    }).catch(err => {
        console.error('Logout error:', err);
        // Even on error, clear local state
        if (typeof window.closeReactionsSocket === 'function') {
            window.closeReactionsSocket();
        }
        localStorage.removeItem('loggedInUser');
        updateAuthUI();

        // Let DM sidebar react immediately
        window.dispatchEvent(new Event('auth-changed'));

        navigate('/login', 'login-page');
    });
}

async function route() {
    const path = location.pathname.replace(/\/+$/, '') || '/';

    // Unless viewing a profile, clear presence target to avoid stale updates.
    currentProfileUserId = null;

    if (path === '/') {
        const ok = await isAuthenticated();
        if (ok) {
            history.replaceState({}, '', '/home');
            showPage('home-page');
        } else {
            history.replaceState({}, '', '/login');
            showPage('login-page');
        }
        await updateAuthUI();
        return;
    }

    if (path === '/register') {
        const ok = await isAuthenticated();
        if (ok) {
            history.replaceState({}, '', '/home');
            showPage('home-page');
        } else {
            showPage('register-page');
        }
        await updateAuthUI();
        return;
    }

    if (path === '/login') {
        const ok = await isAuthenticated();
        if (ok) {
            history.replaceState({}, '', '/home');
            showPage('home-page');
        } else {
            showPage('login-page');
        }
        await updateAuthUI();
        return;
    }

    if (path === '/home') {
        const ok = await isAuthenticated();
        if (!ok) {
            history.replaceState({}, '', '/login');
            showPage('login-page');
            await updateAuthUI();
            return;
        }

        showPage('home-page');
        await updateAuthUI();
        return;
    }

    if (path === '/newpost') {
        const ok = await isAuthenticated();
        if (!ok) {
            history.replaceState({}, '', '/login');
            showPage('login-page');
            await updateAuthUI();
            return;
        }

        showPage('newpost-page');
        await updateAuthUI();
        return;
    }

    if (path === '/profile') {
        const ok = await isAuthenticated();
        if (!ok) {
            history.replaceState({}, '', '/login');
            showPage('login-page');
            await updateAuthUI();
            return;
        }

        showPage('profile-page');
        await updateAuthUI();
        const params = new URLSearchParams(location.search);
        const targetUserId = params.get('user');
        await loadProfilePage(targetUserId);
        return;
    }

    // Unknown route: send to login or home depending on auth.
    const ok = await isAuthenticated();
    if (ok) {
        history.replaceState({}, '', '/home');
        showPage('home-page');
    } else {
        history.replaceState({}, '', '/login');
        showPage('login-page');
    }
    await updateAuthUI();
}

window.addEventListener('popstate', route);
document.addEventListener('DOMContentLoaded', () => {
    // Set up logout button
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', logout);
    }

    // Update UI on page load
    updateAuthUI();

    // Follow button
    const followBtn = document.getElementById('profile-follow-btn');
    if (followBtn) {
        followBtn.addEventListener('click', async () => {
            const targetId = followBtn.dataset.userId;
            if (!targetId) return;
            const currentlyFollowing = followBtn.classList.contains('is-following');
            followBtn.disabled = true;
            try {
                const res = await fetch(apiUrl('/api/follow'), {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ target_id: Number(targetId), action: currentlyFollowing ? 'unfollow' : 'follow' }),
                });
                if (!res.ok) throw new Error('Follow failed');
                const data = await res.json();
                followBtn.classList.toggle('is-following', !!data.is_following);
                followBtn.textContent = data.is_following ? 'Following' : 'Follow';
                const followersCountEl = document.getElementById('profile-followers-count');
                if (followersCountEl && data.followers_count != null) followersCountEl.textContent = data.followers_count;
            } catch (err) {
                console.error(err);
                alert('Unable to update follow status');
            } finally {
                followBtn.disabled = false;
            }
        });
    }

    // Attach handlers to logo
    const logo = document.getElementById('app-logo');
    if (logo) {
        const goHome = async () => {
            const ok = await isAuthenticated();
            if (ok) navigate('/home', 'home-page');
            else navigate('/login', 'login-page');
        };
        logo.addEventListener('click', goHome);
        logo.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                goHome();
            }
        });
    }

    // (Create-post preview removed)

    // Initial routing
    route();
});
