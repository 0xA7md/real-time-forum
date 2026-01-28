// Single-root SPA rendering:
// Pages register templates via ensurePage(), and showPage() replaces #app HTML each time.
// This keeps DevTools clean (only the active page exists in the DOM).
function ensurePage(pageId, className, _initialDisplay, html) {
    if (!pageId) return null;
    if (!window.__pageTemplates) window.__pageTemplates = {};
    window.__pageTemplates[pageId] = {
        className: className || '',
        html: html || '',
    };
    return null;
}

window.ensurePage = ensurePage;

window.registerPageInit = function registerPageInit(pageId, initFn) {
    if (!pageId || typeof initFn !== 'function') return;
    if (!window.__pageInits) window.__pageInits = {};
    window.__pageInits[pageId] = initFn;
};

function renderPage(pageId) {
    const root = document.getElementById('app');
    if (!root) return;

    const tpl = window.__pageTemplates && window.__pageTemplates[pageId];
    if (!tpl) {
        root.innerHTML = `<div class="error-message">Page not found.</div>`;
        return;
    }

    const cls = (tpl.className || '').toString();
    root.innerHTML = `<div id="${pageId}" class="${cls}">${tpl.html || ''}</div>`;
}

function showPage(pageId) {
    renderPage(pageId);

    if (document.documentElement) {
        document.documentElement.classList.remove('app-booting');
    }

    try {
        const init = window.__pageInits && window.__pageInits[pageId];
        if (typeof init === 'function') init();
    } catch (e) {
        console.error('page init error:', pageId, e);
    }

    try {
        window.dispatchEvent(new CustomEvent('page:shown', { detail: { pageId } }));
    } catch {
        // CustomEvent may not exist in older environments; ignore.
    }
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

async function updateAuthUI() {
    const currentUserSpan = document.getElementById('current-user');
    const userNicknameSpan = document.getElementById('user-username');
    const logoutBtn = document.getElementById('logout-btn');
    const loginLink = document.getElementById('login-link');
    const registerLink = document.getElementById('register-link');
    const profileLink = document.getElementById('profile-link');

    const path = location.pathname.replace(/\/+$/, '') || '/';
    const onProfile = path === '/profile';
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
        if (profileLink) profileLink.style.display = onProfile ? 'none' : 'flex';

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
    if (profileLink) profileLink.style.display = 'none';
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

    // Clear presence target to avoid stale updates (profile.js sets this when needed).
    window.__currentProfileUserId = null;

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
        if (typeof window.loadProfilePage === 'function') {
            await window.loadProfilePage();
        }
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

    // Profile page bindings are attached when the profile page is rendered.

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

