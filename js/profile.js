(function () {
    if (typeof window.__currentProfileUserId === 'undefined') {
        window.__currentProfileUserId = null;
    }

    function setProfileStatusUI(online) {
        const statusPill = document.getElementById('profile-status-pill');
        const statusDot = document.getElementById('profile-status-dot');

        if (statusPill) {
            statusPill.textContent = online ? 'Online' : 'Offline';
            statusPill.classList.toggle('online', online);
        }
        if (statusDot) {
            statusDot.classList.toggle('online', online);
            statusDot.classList.toggle('offline', !online);
        }
    }

    // Called from WebSocket presence messages.
    window.handlePresenceUpdate = function handlePresenceUpdate(userId, online) {
        if (userId == null) return;
        if (window.__currentProfileUserId != null && Number(userId) === Number(window.__currentProfileUserId)) {
            setProfileStatusUI(!!online);
        }
    };

    // Inject profile page HTML
    if (typeof window.ensurePage === 'function') {
        window.ensurePage(
            'profile-page',
            'profile-page',
            'none',
            `
    <div class="profile-shell">
        <div class="profile-topbar">
            <a href="/home" class="btn-back" onclick="navigate('/home','home-page'); return false;">Home</a>
        </div>

        <div class="profile-cover" aria-hidden="true"></div>

        <div class="profile-card">
            <div class="profile-header">
                <div class="profile-avatar-wrap">
                    <img class="profile-avatar" alt="Profile avatar" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E%3Crect width='96' height='96' fill='%231a1a2e'/%3E%3Ccircle cx='48' cy='38' r='18' fill='%2300ff88' fill-opacity='0.35'/%3E%3Cpath d='M20 86c6-18 18-26 28-26s22 8 28 26' fill='%2300d4ff' fill-opacity='0.25'/%3E%3C/svg%3E" />
                    <div class="avatar-status" aria-hidden="true"><div class="status-dot" id="profile-status-dot"></div></div>
                </div>

                <div class="profile-head">
                    <div class="profile-name-row">
                        <h2 class="profile-username" id="profile-nickname">...</h2>
                    </div>
                    <div class="profile-subrow">
                        <span class="profile-handle" id="profile-email">...</span>
                        <span class="profile-status-pill" id="profile-status-pill">Offline</span>
                    </div>

                    <div class="profile-meta">
                        <span class="profile-chip" id="profile-fullname">...</span>
                        <span class="profile-chip" id="profile-age">Age: ...</span>
                        <span class="profile-chip" id="profile-gender">Gender: ...</span>
                    </div>
                </div>
            </div>
        </div>

        <div class="profile-content">
            <div id="profile-error" class="error-message"></div>
        </div>
    </div>
    `
        );
    }

    window.loadProfilePage = async function loadProfilePage() {
        const errEl = document.getElementById('profile-error');
        if (errEl) errEl.textContent = '';

        const nicknameEl = document.getElementById('profile-nickname');
        const emailEl = document.getElementById('profile-email');
        const ageEl = document.getElementById('profile-age');
        const genderEl = document.getElementById('profile-gender');
        const fullnameEl = document.getElementById('profile-fullname');

        window.__currentProfileUserId = null;

        if (nicknameEl && nicknameEl.textContent.trim() === '...') {
            nicknameEl.textContent = localStorage.getItem('loggedInUser') || '—';
        }

        try {
            const res = await fetch(apiUrl('/api/profile'), { method: 'GET', credentials: 'include' });
            if (!res.ok) throw new Error('Failed to load profile');
            const u = await res.json();

            window.__currentProfileUserId = u.id ?? u.User_ID ?? null;

            if (nicknameEl) nicknameEl.textContent = u.nickname || '—';
            if (emailEl) emailEl.textContent = u.email || '—';
            if (ageEl) ageEl.textContent = `Age: ${u.age ?? '—'}`;
            if (genderEl) genderEl.textContent = `Gender: ${u.gender || '—'}`;
            if (fullnameEl) {
                const full = `${u.first_name || ''} ${u.last_name || ''}`.trim();
                fullnameEl.textContent = full || '—';
            }

            const online = !!u.online;
            setProfileStatusUI(online);
        } catch (e) {
            console.error('loadProfilePage error:', e);
            if (errEl) errEl.textContent = e?.message || 'Failed to load profile.';
        }
    };
})();
