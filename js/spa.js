// Single-root SPA rendering:
// Each page provides window.render*Page() to inject HTML into #app,
// and window.init*Page() to bind events after injection.
function __clearBootingClass() {
    if (document.documentElement) {
        document.documentElement.classList.remove('app-booting');
    }
}

function __renderNotFound() {
    const root = document.getElementById('app');
    if (!root) return;
    root.innerHTML = `<div class="error-message">Page not found.</div>`;
}

// Hide all pages ASAP to avoid initial flash before route() runs.
(function hidePagesOnBoot() {
    if (document.documentElement) {
        document.documentElement.classList.add('app-booting');
    }
})();

function navigate(path, _pageId) {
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
// (Profile page code updates this. Keeping it on window makes it accessible across files.)
if (typeof window.__currentProfileUserId === 'undefined') {
    window.__currentProfileUserId = null;
}
// FLAG: No internal references found; retained as possible public API for external modules.

async function isAuthenticated() {
    try {
        const res = await fetch(apiUrl('/api/session'), { method: 'GET', credentials: 'include' });
        return res.ok;
    } catch {
        return false;
    }
}

// Used by profile.js and any other modules that need auth state.
window.isAuthenticated = isAuthenticated;
// FLAG: No internal references found; retained as possible public API for external modules.

async function updateAuthUI() {
    const currentUserSpan = document.getElementById('current-user');
    const userNicknameSpan = document.getElementById('user-username');
    const logoutBtn = document.getElementById('logout-btn');
    const loginLink = document.getElementById('login-link');
    const registerLink = document.getElementById('register-link');

    const path = location.pathname.replace(/\/+$/, '') || '/';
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

        // Refresh nickname from server.
        try {
            const me = await fetch(apiUrl('/api/user/me'), { method: 'GET', credentials: 'include' });
            if (me.ok) {
                const u = await me.json();
                const nick = u.nickname ?? u.Nickname ?? u.NickName ?? u.username ?? u.Username ?? u.name ?? u.Name;
                if (nick) {
                    localStorage.setItem('loggedInUser', nick);
                    if (userNicknameSpan) userNicknameSpan.textContent = nick;
                }
            }
        } catch {
            // ignore
        }

        if (userNicknameSpan && !userNicknameSpan.textContent) {
            userNicknameSpan.textContent = localStorage.getItem('loggedInUser') || 'User';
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

    // Clear presence target (kept for compatibility).
    window.__currentProfileUserId = null;

    if (path === '/') {
        const ok = await isAuthenticated();
        if (ok) {
            history.replaceState({}, '', '/home');
            if (typeof window.renderHomePage === 'function') window.renderHomePage();
            if (typeof window.initHomePage === 'function') window.initHomePage();
        } else {
            history.replaceState({}, '', '/login');
            if (typeof window.renderLoginPage === 'function') window.renderLoginPage();
            if (typeof window.initLoginPage === 'function') window.initLoginPage();
        }
        await updateAuthUI();
        __clearBootingClass();
        return;
    }

    if (path === '/register') {
        const ok = await isAuthenticated();
        if (ok) {
            history.replaceState({}, '', '/home');
            if (typeof window.renderHomePage === 'function') window.renderHomePage();
            if (typeof window.initHomePage === 'function') window.initHomePage();
        } else {
            if (typeof window.renderRegisterPage === 'function') window.renderRegisterPage();
            if (typeof window.initRegisterPage === 'function') window.initRegisterPage();
        }
        await updateAuthUI();
        __clearBootingClass();
        return;
    }

    if (path === '/login') {
        const ok = await isAuthenticated();
        if (ok) {
            history.replaceState({}, '', '/home');
            if (typeof window.renderHomePage === 'function') window.renderHomePage();
            if (typeof window.initHomePage === 'function') window.initHomePage();
        } else {
            if (typeof window.renderLoginPage === 'function') window.renderLoginPage();
            if (typeof window.initLoginPage === 'function') window.initLoginPage();
        }
        await updateAuthUI();
        __clearBootingClass();
        return;
    }

    if (path === '/home') {
        const ok = await isAuthenticated();
        if (!ok) {
            history.replaceState({}, '', '/login');
            if (typeof window.renderLoginPage === 'function') window.renderLoginPage();
            if (typeof window.initLoginPage === 'function') window.initLoginPage();
            await updateAuthUI();
            __clearBootingClass();
            return;
        }

        if (typeof window.renderHomePage === 'function') window.renderHomePage();
        if (typeof window.initHomePage === 'function') window.initHomePage();
        await updateAuthUI();
        __clearBootingClass();
        return;
    }

    if (path === '/newpost') {
        const ok = await isAuthenticated();
        if (!ok) {
            history.replaceState({}, '', '/login');
            if (typeof window.renderLoginPage === 'function') window.renderLoginPage();
            if (typeof window.initLoginPage === 'function') window.initLoginPage();
            await updateAuthUI();
            __clearBootingClass();
            return;
        }

        if (typeof window.renderNewPostPage === 'function') window.renderNewPostPage();
        if (typeof window.initNewPostPage === 'function') window.initNewPostPage();
        await updateAuthUI();
        __clearBootingClass();
        return;
    }

    // Unknown route: send to login or home depending on auth.
    const ok = await isAuthenticated();
    if (ok) {
        history.replaceState({}, '', '/home');
        if (typeof window.renderHomePage === 'function') window.renderHomePage();
        if (typeof window.initHomePage === 'function') window.initHomePage();
    } else {
        history.replaceState({}, '', '/login');
        if (typeof window.renderLoginPage === 'function') window.renderLoginPage();
        if (typeof window.initLoginPage === 'function') window.initLoginPage();
    }
    await updateAuthUI();
    __clearBootingClass();
}

window.navigate = navigate;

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

