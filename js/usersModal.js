(function () {
    const API_BASE = `${location.protocol}//${location.host}`;
    const apiUrl = (p) => `${API_BASE}${p.startsWith('/') ? '' : '/'}${p}`;

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = (text ?? '').toString();
        return div.innerHTML;
    }

    function closeModal() {
        const overlay = document.getElementById('all-users-modal');
        if (!overlay) return;
        overlay.style.display = 'none';
        overlay.setAttribute('aria-hidden', 'true');
    }

    function openModal() {
        const overlay = document.getElementById('all-users-modal');
        if (!overlay) return;
        overlay.style.display = 'flex';
        overlay.setAttribute('aria-hidden', 'false');
    }

    async function loadUsers() {
        const body = document.getElementById('all-users-modal-body');
        if (!body) return;

        body.innerHTML = '<div class="profile-modal-empty">Loading...</div>';

        try {
            const res = await fetch(apiUrl('/api/users'), { method: 'GET', credentials: 'include' });
            if (!res.ok) {
                const msg = await res.text();
                body.innerHTML = `<div class="profile-modal-empty">${escapeHtml(msg || 'Failed to load users')}</div>`;
                return;
            }

            const users = await res.json();
            if (!Array.isArray(users) || users.length === 0) {
                body.innerHTML = '<div class="profile-modal-empty">No users found.</div>';
                return;
            }

            body.innerHTML = '';
            users.forEach((u) => {
                const id = u.id ?? u.ID;
                const nick = u.nickname ?? u.Nickname ?? 'user';
                const online = !!(u.online ?? u.Online);

                const row = document.createElement('div');
                row.className = 'profile-modal-row profile-modal-row--split';

                row.innerHTML = `
                    <span class="user-status-dot ${online ? 'online' : 'offline'}" aria-hidden="true"></span>
                    <span class="profile-modal-name">@${escapeHtml(nick)}</span>
                    <span class="profile-modal-actions">
                        <button type="button" class="profile-modal-action-btn" data-action="dm" ${online ? '' : 'disabled'}>DM</button>
                        <button type="button" class="profile-modal-action-btn" data-action="view">View</button>
                    </span>
                `;

                row.addEventListener('click', (e) => {
                    const action = e?.target?.getAttribute?.('data-action');

                    // DM: open the chat sidebar on this user
                    if (action === 'dm') {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!id) return;

                        closeModal();
                        if (typeof window.openDMWithUser === 'function') {
                            window.openDMWithUser(id);
                        }
                        return;
                    }

                    // View profile (default)
                    if (action === 'view' || !action) {
                        e.preventDefault();
                        closeModal();
                        if (typeof navigate === 'function' && id) {
                            navigate(`/profile?user=${encodeURIComponent(String(id))}`, 'profile-page');
                        }
                    }
                });

                body.appendChild(row);
            });
        } catch (e) {
            body.innerHTML = '<div class="profile-modal-empty">Failed to load users.</div>';
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const btn = document.getElementById('all-users-btn');
        const overlay = document.getElementById('all-users-modal');
        const closeBtn = document.getElementById('all-users-modal-close');

        if (btn) {
            btn.addEventListener('click', async () => {
                openModal();
                await loadUsers();
            });
        }

        if (closeBtn) closeBtn.addEventListener('click', closeModal);
        if (overlay) {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) closeModal();
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeModal();
        });
    });
})();
