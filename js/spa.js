function showPage(pageId) {
    document.querySelectorAll('[id$="-page"]').forEach(p => {
        p.style.display = 'none';
    });
    document.getElementById(pageId).style.display = 'block';
}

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

// Guest mode helpers
function isGuestMode() {
    return localStorage.getItem('guestMode') === 'true';
}

window.continueAsGuest = function continueAsGuest() {
    // Clear any stale auth UI assumptions, but keep it minimal.
    localStorage.setItem('guestMode', 'true');

    // If your app stores a token/user, avoid clobbering it here.
    // Guest mode just affects UI/permissions.

    if (typeof navigate === 'function') {
        navigate('/home', 'home-page');
    } else {
        history.pushState({}, '', '/home');
    }

    // Apply UI immediately if possible
    if (typeof window.applyAuthUI === 'function') {
        window.applyAuthUI();
    }
};

// Expose for other scripts
window.isGuestMode = isGuestMode;

// Centralized UI toggles for auth vs guest
window.applyAuthUI = function applyAuthUI() {
    const isGuest = isGuestMode();

    const loginLink = document.getElementById('login-link');
    const registerLink = document.getElementById('register-link');
    const profileLink = document.getElementById('profile-link');
    const logoutBtn = document.getElementById('logout-btn');
    const currentUser = document.getElementById('current-user');

    // Hide create-post on auth pages (landing/login/register) regardless of auth state
    const path = location.pathname.replace(/\/+$/, '') || '/';
    const onAuthPage = path === '/' || path === '/login' || path === '/register';

    if (isGuest) {
        if (currentUser) {
            currentUser.style.display = 'inline-flex';
            const nick = document.getElementById('user-username');
            if (nick) nick.textContent = 'Guest';
        }
        if (loginLink) loginLink.style.display = 'inline-flex';
        if (registerLink) registerLink.style.display = 'inline-flex';
        if (profileLink) profileLink.style.display = 'none';
        if (logoutBtn) logoutBtn.style.display = 'none';
    }

    // Hide create-post for guest OR on auth pages
    document.querySelectorAll('.create-post-btn').forEach((el) => {
        el.style.display = (isGuest || onAuthPage) ? 'none' : '';
    });
};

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
    // (Also hide in guest mode.)
    const hideCreatePost = !authed || isGuestMode() || onAuthPage;
    document.querySelectorAll('.create-post-btn').forEach((el) => {
        el.style.display = hideCreatePost ? 'none' : '';
    });

    if (authed) {
        localStorage.removeItem('guestMode');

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

    // Not authenticated. If user explicitly chose guest mode, show guest UI.
    if (isGuestMode()) {
        if (currentUserSpan) currentUserSpan.style.display = 'inline-flex';
        if (userNicknameSpan) userNicknameSpan.textContent = 'Guest';
        if (logoutBtn) logoutBtn.style.display = 'none';
        if (loginLink) loginLink.style.display = 'inline-flex';
        if (registerLink) registerLink.style.display = 'inline-flex';
        if (profileLink) profileLink.style.display = 'none';
        return;
    }

    // Not authenticated and not guest
    if (currentUserSpan) currentUserSpan.style.display = 'none';
    if (logoutBtn) logoutBtn.style.display = 'none';
    if (loginLink) loginLink.style.display = 'inline-flex';
    if (registerLink) registerLink.style.display = 'inline-flex';
    if (profileLink) profileLink.style.display = 'none';
}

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

        // Chat button: only for other users, only when authenticated (not guest)
        let canChat = false;
        try {
            canChat = !isGuestMode() && (await isAuthenticated()) && typeof window.openDMWithUser === 'function';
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
        localStorage.removeItem('guestMode');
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
        localStorage.removeItem('guestMode');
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
        showPage(ok ? 'home-page' : 'landing-page');
        await updateAuthUI();
        return;
    }

    if (path === '/register') {
        showPage('register-page');
        await updateAuthUI();
        return;
    }

    if (path === '/login') {
        showPage('login-page');
        await updateAuthUI();
        return;
    }

    if (path === '/home') {
        const ok = await isAuthenticated();
        if (!ok && !isGuestMode()) {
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

    showPage('landing-page');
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
            else navigate('/', 'landing-page');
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

    // Apply guest mode UI only if not authenticated
    isAuthenticated().then((ok) => {
        if (ok) {
            localStorage.removeItem('guestMode');
        } else if (isGuestMode()) {
            window.applyAuthUI();
        }
    }).catch(() => {
        if (isGuestMode()) window.applyAuthUI();
    });

    // Initial routing
    route();

    // If a session already exists, clear guest flag early
    isAuthenticated().then((ok) => {
        if (ok) localStorage.removeItem('guestMode');
    }).catch(() => {});
});
