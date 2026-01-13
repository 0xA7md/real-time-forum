function showPage(pageId) {
    document.querySelectorAll('[id$="-page"]').forEach(p => {
        p.style.display = 'none';
    });
    document.getElementById(pageId).style.display = 'block';
}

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

    // Hide create-post for guest
    document.querySelectorAll('.create-post-btn').forEach((el) => {
        el.style.display = isGuest ? 'none' : '';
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

    // Always prefer server session state.
    const authed = await isAuthenticated();
    if (authed) {
        localStorage.removeItem('guestMode');

        if (currentUserSpan) currentUserSpan.style.display = 'inline-flex';
        if (logoutBtn) logoutBtn.style.display = 'flex';
        if (loginLink) loginLink.style.display = 'none';
        if (registerLink) registerLink.style.display = 'none';
        if (profileLink) profileLink.style.display = onProfile ? 'none' : 'flex';

        const stored = localStorage.getItem('loggedInUser');
        if (userNicknameSpan) userNicknameSpan.textContent = stored || 'User';

        if (!stored) {
            try {
                // Use the same endpoint list as profile loader (some backends differ)
                let me = await fetch(apiUrl('/api/user/me'), { method: 'GET', credentials: 'include' });
                if (!me.ok) me = await fetch(apiUrl('/api/profile'), { method: 'GET', credentials: 'include' });
                if (!me.ok) me = await fetch(apiUrl('/api/me'), { method: 'GET', credentials: 'include' });
                // Added common variants
                if (!me.ok) me = await fetch(apiUrl('/api/user'), { method: 'GET', credentials: 'include' });
                if (!me.ok) me = await fetch(apiUrl('/api/user/get'), { method: 'GET', credentials: 'include' });
                if (!me.ok) me = await fetch(apiUrl('/api/profile/get'), { method: 'GET', credentials: 'include' });

                if (me.ok) {
                    const u = await me.json();
                    const nick = u.nickname ?? u.Nickname ?? u.NickName ?? u.username ?? u.Username ?? u.name ?? u.Name;
                    if (nick && userNicknameSpan) userNicknameSpan.textContent = nick;
                    if (nick) localStorage.setItem('loggedInUser', nick);
                }
            } catch {
                // ignore
            }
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
    const followersCountEl = document.getElementById('profile-followers-count');
    const followingCountEl = document.getElementById('profile-following-count');
    const postsCountEl = document.getElementById('profile-posts-count');
    const followersBtn = document.getElementById('profile-followers-btn');
    const followingBtn = document.getElementById('profile-following-btn');
    const postsEl = document.getElementById('profile-posts');
    const followBtn = document.getElementById('profile-follow-btn');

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

        const followersList = Array.isArray(u.followers) ? u.followers : [];
        const followingList = Array.isArray(u.following) ? u.following : [];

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

        if (followersBtn) {
            followersBtn.onclick = () => openListModal('Followers', followersList);
        }

        if (followingBtn) {
            followingBtn.onclick = () => openListModal('Following', followingList);
        }

        if (postsEl) {
            postsEl.innerHTML = '';
            (u.posts || []).forEach((p) => {
                const card = document.createElement('div');
                card.className = 'profile-post-card';
                card.innerHTML = `
                    <div class="profile-post-title">${p.title}</div>
                    <p class="profile-post-meta">${p.category || 'General'} · ${new Date(p.created_at).toLocaleString()}</p>
                    <p class="profile-post-snippet">${p.content.slice(0, 160)}${p.content.length > 160 ? '…' : ''}</p>
                `;
                postsEl.appendChild(card);
            });
            if (!postsEl.children.length) {
                const empty = document.createElement('p');
                empty.className = 'muted';
                empty.textContent = 'No posts yet';
                postsEl.appendChild(empty);
            }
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
        localStorage.removeItem('loggedInUser');
        localStorage.removeItem('guestMode');
        updateAuthUI();
        navigate('/login', 'login-page');
    }).catch(err => {
        console.error('Logout error:', err);
        // Even on error, clear local state
        localStorage.removeItem('loggedInUser');
        localStorage.removeItem('guestMode');
        updateAuthUI();
        navigate('/login', 'login-page');
    });
}

async function route() {
    const path = location.pathname.replace(/\/+$/, '') || '/';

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

    if (path === '/home' || path === '/newpost') {
        const ok = await isAuthenticated();
        if (!ok) {
            history.replaceState({}, '', '/login');
            showPage('login-page');
            await updateAuthUI();
            return;
        }

        showPage(path === '/home' ? 'home-page' : 'newpost-page');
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
