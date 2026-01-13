document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('register-form');
    const errorEl = document.getElementById('register-error');

    if (errorEl) errorEl.className = 'error-message';

    if (!form) return;

    const setError = (msg) => {
        if (!errorEl) return;
        errorEl.textContent = msg || '';
        errorEl.className = msg ? 'error-message' : '';
    };

    async function registerUser(payload) {
        const API_BASE = `${location.protocol}//${location.hostname}:8081`;
        const res = await fetch(`${API_BASE}/api/register`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return res;
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        setError('');

        const nickname = (document.getElementById('nickname')?.value || '').trim();
        const email = (document.getElementById('email')?.value || '').trim();
        const password = document.getElementById('password')?.value || '';
        const retypePassword = document.getElementById('retypePassword')?.value || '';
        const ageRaw = (document.getElementById('age')?.value || '').trim();
        const gender = (document.getElementById('gender')?.value || '').trim();
        const firstName = (document.getElementById('firstName')?.value || '').trim();
        const lastName = (document.getElementById('lastName')?.value || '').trim();

        if (!nickname || !email || !password || !retypePassword || !ageRaw || !gender || !firstName || !lastName) {
            setError('Please fill in all fields.');
            return;
        }

        if (password !== retypePassword) {
            setError('Passwords do not match.');
            return;
        }

        const age = Number(ageRaw);
        if (!Number.isFinite(age) || age <= 0 || age > 130) {
            setError('Please enter a valid age.');
            return;
        }

        if (!/^\S+@\S+\.\S+$/.test(email)) {
            setError('Please enter a valid email address.');
            return;
        }

        if (password.length < 6) {
            setError('Password must be at least 6 characters long.');
            return;
        }

        try {
            const res = await registerUser({
                nickname,
                email,
                password,
                age,
                gender,
                first_name: firstName,
                last_name: lastName
            });

            if (!res.ok) {
                const msg = await res.text();
                setError(msg || 'Registration failed.');
                return;
            }

            localStorage.setItem('loggedInUser', nickname);

            if (typeof updateAuthUI === 'function') updateAuthUI();
            if (typeof navigate === 'function') navigate('/home', 'home-page');
        } catch (err) {
            console.error('Register error:', err);
            setError('Registration failed. Please try again.');
        }
    });
});
