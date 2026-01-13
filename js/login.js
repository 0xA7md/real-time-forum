document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('login-form');
    const errorEl = document.getElementById('login-error');

    if (errorEl) errorEl.className = 'error-message';

    if (!form) return;

    async function loginUser(identifier, password) {
        const API_BASE = `${location.protocol}//${location.hostname}:8081`;
        const res = await fetch(`${API_BASE}/api/login`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier, password })
        });
        return res;
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (errorEl) {
            errorEl.textContent = '';
            errorEl.className = 'error-message';
        }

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
            const res = await loginUser(identifier, password);

            if (!res.ok) {
                const msg = await res.text();
                if (errorEl) {
                    errorEl.textContent = msg || 'Invalid credentials.';
                    errorEl.className = 'error-message';
                }
                return;
            }

            // If backend returns nickname, store it; otherwise fall back to identifier.
            let nickname = '';
            try {
                const data = await res.json();
                nickname = data?.nickname || '';
            } catch {
                // ignore non-json response
            }

            localStorage.setItem('loggedInUser', nickname || identifier);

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
