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

async function loadProfilePage() {
    const errEl = document.getElementById('profile-error');
    if (errEl) errEl.textContent = '';

    const nicknameEl = document.getElementById('profile-nickname');
    const emailEl = document.getElementById('profile-email');
    const ageEl = document.getElementById('profile-age');
    const genderEl = document.getElementById('profile-gender');
    const fullnameEl = document.getElementById('profile-fullname');

    // Default placeholders
    if (nicknameEl && nicknameEl.textContent.trim() === '...') {
        nicknameEl.textContent = localStorage.getItem('loggedInUser') || '—';
    }

    try {
        // First: try session endpoint to see if it returns user data directly
        const sess = await fetch(apiUrl('/api/session'), { method: 'GET', credentials: 'include' });
        if (sess.ok) {
            const ct = sess.headers.get('content-type') || '';
            if (ct.includes('application/json')) {
                const s = await sess.json();
                const u = s.user || s.User || s;
                const nick = u.nickname ?? u.Nickname ?? u.username ?? u.Username;
                if (nick && nicknameEl) nicknameEl.textContent = nick;

                // If session already provides profile fields, fill them and return.
                const email = u.email ?? u.Email;
                const age = u.age ?? u.Age;
                const gender = u.gender ?? u.Gender;
                const first = u.first_name ?? u.firstName ?? u.FirstName ?? '';
                const last = u.last_name ?? u.lastName ?? u.LastName ?? '';
                const full = `${first} ${last}`.trim();

                if (emailEl && email) emailEl.textContent = email;
                if (ageEl && age != null) ageEl.textContent = `Age: ${age}`;
                if (genderEl && gender) genderEl.textContent = `Gender: ${gender}`;
                if (fullnameEl && full) fullnameEl.textContent = full;

                // If any of these were present, we consider it loaded
                if (email || age != null || gender || full) return;

                // Otherwise continue to try a dedicated profile endpoint.
            }
        }

        // Second: attempt common profile endpoints on same-origin
        const candidates = ['/api/profile', '/api/user/profile', '/api/users/profile', '/api/me/profile', '/api/userinfo'];
        let lastRes;
        for (const p of candidates) {
            lastRes = await fetch(apiUrl(p), { method: 'GET', credentials: 'include' });
            if (lastRes.ok) {
                const u = await lastRes.json();
                if (nicknameEl) nicknameEl.textContent = u.nickname ?? u.Nickname ?? u.username ?? u.Username ?? nicknameEl.textContent;
                if (emailEl) emailEl.textContent = u.email ?? u.Email ?? emailEl.textContent;
                if (ageEl) ageEl.textContent = `Age: ${u.age ?? u.Age ?? '—'}`;
                if (genderEl) genderEl.textContent = `Gender: ${u.gender ?? u.Gender ?? '—'}`;
                const first = u.first_name ?? u.firstName ?? u.FirstName ?? '';
                const last = u.last_name ?? u.lastName ?? u.LastName ?? '';
                const full = `${first} ${last}`.trim();
                if (fullnameEl) fullnameEl.textContent = full || fullnameEl.textContent;
                return;
            }
        }

        const status = lastRes ? lastRes.status : 'unknown';
        const body = lastRes ? await lastRes.text().catch(() => '') : '';
        throw new Error(`Profile endpoint not found. Tried: ${candidates.join(', ')}. Last status: ${status}. ${body}`);
    } catch (e) {
        console.error('loadProfilePage error:', e);
        if (errEl) {
            errEl.textContent = e?.message || 'Failed to load profile.';
        }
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
        await loadProfilePage();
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
