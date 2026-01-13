function showPage(pageId) {
    document.querySelectorAll('[id$="-page"]').forEach(p => {
        p.style.display = 'none';
    });
    document.getElementById(pageId).style.display = 'block';
}

function navigate(path, pageId) {
    history.pushState({}, '', path);
    showPage(pageId);
}

async function isAuthenticated() {
    try {
        const res = await fetch('/api/session', { method: 'GET' });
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

    // If user is logged in, existing app logic should override this.
    // We only handle pure guest mode state here.
    if (isGuest) {
        if (currentUser) {
            currentUser.style.display = 'inline-flex';
            const nick = document.getElementById('user-nickname');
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

function updateAuthUI() {
    const loggedInUser = localStorage.getItem('loggedInUser');
    const currentUserSpan = document.getElementById('current-user');
    const userNicknameSpan = document.getElementById('user-nickname');
    const logoutBtn = document.getElementById('logout-btn');
    const loginLink = document.getElementById('login-link');
    const registerLink = document.getElementById('register-link');
    const profileLink = document.getElementById('profile-link');

    const path = location.pathname.replace(/\/+$/, '') || '/';
    const onProfile = path === '/profile';

    if (loggedInUser) {
        // User is logged in
        currentUserSpan.style.display = 'inline-flex';
        logoutBtn.style.display = 'flex';
        loginLink.style.display = 'none';
        registerLink.style.display = 'none';
        userNicknameSpan.textContent = loggedInUser;
        if (profileLink) profileLink.style.display = onProfile ? 'none' : 'flex';
    } else {
        // User is not logged in
        currentUserSpan.style.display = 'none';
        logoutBtn.style.display = 'none';
        loginLink.style.display = 'inline-flex';
        registerLink.style.display = 'inline-flex';
        if (profileLink) profileLink.style.display = 'none';
    }
}

async function loadProfilePage() {
    const errEl = document.getElementById('profile-error');
    if (errEl) errEl.textContent = '';

    const nicknameEl = document.getElementById('profile-nickname');
    const emailEl = document.getElementById('profile-email');
    const ageEl = document.getElementById('profile-age');
    const genderEl = document.getElementById('profile-gender');
    const fullnameEl = document.getElementById('profile-fullname');

    try {
        const res = await fetch('/api/user/me', { method: 'GET' });
        if (!res.ok) throw new Error(await res.text());
        const u = await res.json();

        if (nicknameEl) nicknameEl.textContent = u.nickname ?? '—';
        if (emailEl) emailEl.textContent = u.email ?? '—';
        if (ageEl) ageEl.textContent = `Age: ${u.age ?? '—'}`;
        if (genderEl) genderEl.textContent = `Gender: ${u.gender ?? '—'}`;

        const full = `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim();
        if (fullnameEl) fullnameEl.textContent = full || '—';
    } catch (e) {
        console.error('loadProfilePage error:', e);
        if (errEl) errEl.textContent = 'Failed to load profile.';
    }
}

function logout() {
    // Call logout endpoint
    fetch('/api/logout', { method: 'POST' }).then(() => {
        localStorage.removeItem('loggedInUser');
        updateAuthUI();
        navigate('/login', 'login-page');
    }).catch(err => {
        console.error('Logout error:', err);
        // Even on error, clear local state
        localStorage.removeItem('loggedInUser');
        updateAuthUI();
        navigate('/login', 'login-page');
    });
}

async function route() {
    const path = location.pathname.replace(/\/+$/, '') || '/';

    // Debug (remove later if you want)
    console.log('Routing to:', path);

    if (path === '/') {
        const ok = await isAuthenticated();
        showPage(ok ? 'home-page' : 'landing-page');
        updateAuthUI();
        return;
    }

    if (path === '/register') {
        showPage('register-page');
        updateAuthUI();
        return;
    }

    if (path === '/login') {
        showPage('login-page');
        updateAuthUI();
        return;
    }

    if (path === '/home' || path === '/newpost') {
        const ok = await isAuthenticated();
        if (!ok) {
            history.replaceState({}, '', '/login');
            showPage('login-page');
            updateAuthUI();
            return;
        }

        showPage(path === '/home' ? 'home-page' : 'newpost-page');
        updateAuthUI();
        return;
    }

    if (path === '/profile') {
        const ok = await isAuthenticated();
        if (!ok) {
            history.replaceState({}, '', '/login');
            showPage('login-page');
            updateAuthUI();
            return;
        }

        showPage('profile-page');
        updateAuthUI();
        await loadProfilePage();
        return;
    }

    showPage('landing-page');
    updateAuthUI();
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

    // Apply guest mode UI if applicable
    if (isGuestMode()) {
        window.applyAuthUI();
    }

    // Initial routing
    route();
});
