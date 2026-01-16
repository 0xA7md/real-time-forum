// Inject login page HTML (index.html is just a shell)
(function injectLoginPage() {
    if (typeof window.ensurePage !== 'function') return;
    window.ensurePage(
        'login-page',
        'login-content',
        'none',
        `
        <div class="login-form-container">
            <div class="login-header">
                <div class="login-badge">Welcome back</div>
                <h2 class="login-title">Log in</h2>
                <p class="login-subtitle">Access your account to continue.</p>
            </div>

            <form id="login-form" class="login-form">
                <div>
                    <label for="login-identifier" class="form-label">Nickname or Email</label>
                    <input type="text" id="login-identifier" class="form-input" placeholder="Nickname or email" required>
                </div>
                <div>
                    <label for="login-password" class="form-label">Password</label>
                    <input type="password" id="login-password" class="form-input" placeholder="Your password" required>
                </div>
                <button type="submit" class="login-submit-btn">Login</button>
            </form>

            <p id="login-error" class="error-message"></p>

            <button type="button" id="force-login-btn" class="login-submit-btn" style="display:none; margin-top:12px; background:transparent; border:1px solid rgba(255,255,255,0.25);">
                Force login
            </button>
        </div>
        `
    );
})();

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('login-form');
    const errorEl = document.getElementById('login-error');
    const forceBtn = document.getElementById('force-login-btn');

    if (errorEl) errorEl.className = 'error-message';

    if (!form) return;

    async function loginUser(identifier, password, force = false) {
        const url = (typeof apiUrl === 'function') ? apiUrl('/api/login') : '/api/login';
        const res = await fetch(url, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier, password, force })
        });
        return res;
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (errorEl) {
            errorEl.textContent = '';
            errorEl.className = 'error-message';
        }
        if (forceBtn) forceBtn.style.display = 'none';

        const identifierEl = document.getElementById('login-identifier');
        const passwordEl = document.getElementById('login-password');

        const identifier = (identifierEl?.value || '').trim();
        const password = passwordEl?.value || '';

        if (!identifier || !password) {
            if (errorEl) {
                errorEl.textContent = 'Please enter your nickname/email and password.';
                errorEl.className = 'error-message';
            }
            return;
        }

        try {
            const res = await loginUser(identifier, password, false);

            if (!res.ok) {
                const msg = await res.text();
                if (errorEl) {
                    errorEl.textContent = msg || 'Invalid credentials.';
                    errorEl.className = 'error-message';
                }

                // If the account is already logged in elsewhere, allow a force login.
                if (res.status === 409 && forceBtn) {
                    forceBtn.style.display = 'inline-flex';
                    forceBtn.onclick = async () => {
                        forceBtn.disabled = true;
                        try {
                            const forced = await loginUser(identifier, password, true);
                            if (!forced.ok) {
                                const forcedMsg = await forced.text();
                                if (errorEl) {
                                    errorEl.textContent = forcedMsg || 'Unable to force login.';
                                    errorEl.className = 'error-message';
                                }
                                return;
                            }
                            // Trigger the same success flow: just navigate and let header refresh.
                            localStorage.setItem('loggedInUser', identifier);
                            window.dispatchEvent(new Event('auth-changed'));
                            if (typeof updateAuthUI === 'function') updateAuthUI();
                            if (typeof navigate === 'function') navigate('/home', 'home-page');
                        } finally {
                            forceBtn.disabled = false;
                            forceBtn.style.display = 'none';
                        }
                    };
                }
                return;
            }

            // Prefer server nickname to avoid showing email in header
            let nickname = '';
            try {
                const data = await res.json();
                nickname = data?.nickname || '';
            } catch {
                // ignore non-json response
            }

            if (!nickname) {
                try {
                    const meUrl = (typeof apiUrl === 'function') ? apiUrl('/api/user/me') : '/api/user/me';
                    const me = await fetch(meUrl, { method: 'GET', credentials: 'include' });
                    if (me.ok) {
                        const u = await me.json();
                        nickname = u.nickname || u.Nickname || '';
                    }
                } catch {
                    // ignore
                }
            }

            localStorage.setItem('loggedInUser', nickname || identifier);

            // Let other modules (e.g., chat) re-check the session immediately.
            window.dispatchEvent(new Event('auth-changed'));

            if (typeof updateAuthUI === 'function') updateAuthUI();
            if (typeof navigate === 'function') navigate('/home', 'home-page');
        } catch (err) {
            console.error('Login error:', err);
            if (errorEl) {
                errorEl.textContent = 'Login failed. Please try again.';
                errorEl.className = 'error-message';
            }
        }
    });
});
