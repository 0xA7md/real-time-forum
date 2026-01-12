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

function updateAuthUI() {
    const loggedInUser = localStorage.getItem('loggedInUser');
    const currentUserSpan = document.getElementById('current-user');
    const userNicknameSpan = document.getElementById('user-nickname');
    const logoutBtn = document.getElementById('logout-btn');
    const loginLink = document.getElementById('login-link');
    const registerLink = document.getElementById('register-link');

    if (loggedInUser) {
        // User is logged in
        currentUserSpan.style.display = 'inline-flex';
        logoutBtn.style.display = 'flex';
        loginLink.style.display = 'none';
        registerLink.style.display = 'none';
        userNicknameSpan.textContent = loggedInUser;
    } else {
        // User is not logged in
        currentUserSpan.style.display = 'none';
        logoutBtn.style.display = 'none';
        loginLink.style.display = 'inline-flex';
        registerLink.style.display = 'inline-flex';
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

    // Initial routing
    route();
});
