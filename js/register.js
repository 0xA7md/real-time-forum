// Render register page HTML into #app
window.renderRegisterPage = function renderRegisterPage() {
    const app = document.getElementById('app');
    if (!app) return;

    app.innerHTML = `
        <div id="register-page" class="register-content">
            <div class="register-form-container">
                <div class="register-header">
                    <div class="register-badge">Create your account</div>
                    <h2 class="register-title">Join the conversation</h2>
                    <p class="register-subtitle">Sign up to post, comment, and chat in real time.</p>
                </div>

                <form id="register-form" class="register-form">
                    <div class="form-row">
                        <div>
                            <label for="nickname" class="form-label">Nickname</label>
                            <input type="text" id="nickname" class="form-input" placeholder="Your nickname" minlength="1" maxlength="15" required>
                        </div>
                        <div>
                            <label for="age" class="form-label">Age</label>
                            <input type="number" id="age" class="form-input" placeholder="Your age" min="1" max="99" step="1" required>
                        </div>
                    </div>

                    <div class="form-row">
                        <div>
                            <label for="gender" class="form-label">Gender</label>
                            <select id="gender" class="form-input" required>
                                <option value="">Select gender</option>
                                <option value="male">Male</option>
                                <option value="female">Female</option>
                            </select>
                        </div>
                        <div>
                            <label for="email" class="form-label">Email</label>
                            <input type="email" id="email" class="form-input" placeholder="you@example.com" required>
                        </div>
                    </div>

                    <div class="form-row">
                        <div>
                            <label for="firstName" class="form-label">First Name</label>
                            <input type="text" id="firstName" class="form-input" placeholder="First name" required>
                        </div>
                        <div>
                            <label for="lastName" class="form-label">Last Name</label>
                            <input type="text" id="lastName" class="form-input" placeholder="Last name" required>
                        </div>
                    </div>

                    <div class="form-row">
                        <div>
                            <label for="password" class="form-label">Password</label>
                            <input type="password" id="password" class="form-input" placeholder="Choose a strong password" minlength="8" maxlength="128" required>
                        </div>

                        <div>
                            <label for="retypePassword" class="form-label">Retype Password</label>
                            <input type="password" id="retypePassword" class="form-input" placeholder="Retype your password" minlength="8" maxlength="128" required>
                        </div>
                    </div>

                    <button type="submit" class="register-submit-btn">Create Account</button>
                </form>

                <p id="register-error" class="error-message"></p>
            </div>
        </div>
    `;
};

function initRegisterPage() {
    const form = document.getElementById('register-form');
    const errorEl = document.getElementById('register-error');

    if (errorEl) errorEl.className = 'error-message';
    if (!form) return;
    if (form.dataset.bound === '1') return;
    form.dataset.bound = '1';

    const setError = (msg) => {
        if (!errorEl) return;
        errorEl.textContent = msg || '';
        errorEl.className = msg ? 'error-message' : '';
    };

    async function registerUser(payload) {
        const url = (typeof apiUrl === 'function') ? apiUrl('/api/register') : '/api/register';
        const res = await fetch(url, {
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

        if (!/^[A-Za-z]+$/.test(nickname)) {
            setError('Nickname must contain English letters only.');
            return;
        }

        if (nickname.length < 1 || nickname.length > 15) {
            setError('Nickname must be 1 to 15 characters long.');
            return;
        }

        if (password !== retypePassword) {
            setError('Passwords do not match.');
            return;
        }

        const age = Number(ageRaw);
        if (!Number.isFinite(age) || !Number.isInteger(age) || age <= 0 || age > 99) {
            setError('Age must be a valid number between 1 and 99.');
            return;
        }

        if (gender !== 'male' && gender !== 'female') {
            setError('Please select a valid gender.');
            return;
        }

        if (!/^\S+@\S+\.\S+$/.test(email)) {
            setError('Please enter a valid email address.');
            return;
        }

        if (!/^[A-Za-z]+$/.test(firstName)) {
            setError('First name must contain English letters only.');
            return;
        }

        if (!/^[A-Za-z]+$/.test(lastName)) {
            setError('Last name must contain English letters only.');
            return;
        }

        if (password.length < 8) {
            setError('Password must be at least 8 characters long.');
            return;
        }

        if (password.length > 128) {
            setError('Password must be 128 characters or less.');
            return;
        }

        if (/[\x00-\x1F\x7F]/.test(password)) {
            setError('Password contains invalid control characters.');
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

            // Let other modules (e.g., chat) re-check the session immediately.
            window.dispatchEvent(new Event('auth-changed'));

            if (typeof updateAuthUI === 'function') updateAuthUI();
            if (typeof navigate === 'function') navigate('/home', 'home-page');
        } catch (err) {
            console.error('Register error:', err);
            setError('Registration failed. Please try again.');
        }
    });
}

window.initRegisterPage = initRegisterPage;
