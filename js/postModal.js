// Focused post modal (popup)
(function () {
    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function closeModal(overlay) {
        if (!overlay) return;
        overlay.remove();
        document.body.style.overflow = '';
    }

    window.openPostModal = async function openPostModal(post) {
        // Close any existing modal
        const existing = document.querySelector('.post-modal-overlay');
        if (existing) existing.remove();

        const postId = post.PostID ?? post.PostId ?? post.postId;
        const formattedDate = post.CreatedAt ? new Date(post.CreatedAt).toLocaleString() : '';

        const overlay = document.createElement('div');
        overlay.className = 'post-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');

        const modal = document.createElement('div');
        modal.className = 'post-modal';

        modal.innerHTML = `
            <div class="post-modal-header">
                <div>
                    <div class="post-modal-title">${escapeHtml(post.Title || '')}</div>
                    <div class="post-modal-meta" style="display:flex; gap:10px; flex-wrap:wrap; margin-top:8px; color: rgba(255,255,255,0.7); font-size: 12px;">
                        <span class="post-category">${escapeHtml(post.Category || '')}</span>
                        <span>${escapeHtml(formattedDate)}</span>
                    </div>
                </div>
                <button type="button" class="post-modal-close" data-close>Close</button>
            </div>
            <div class="post-content" style="margin-bottom: 12px;">${escapeHtml(post.Content || '')}</div>
            <div data-modal-comments></div>
        `;

        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        document.body.style.overflow = 'hidden';

        // Close handlers
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal(overlay);
        });

        modal.querySelector('[data-close]')?.addEventListener('click', () => closeModal(overlay));

        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                closeModal(overlay);
                document.removeEventListener('keydown', onKeyDown);
            }
        };
        document.addEventListener('keydown', onKeyDown);

        // Render comments inside modal using existing comments module
        const host = modal.querySelector('[data-modal-comments]');
        if (host && typeof window.ensureCommentsUI === 'function') {
            const fakePostDiv = document.createElement('div');
            fakePostDiv.className = 'post-card';
            fakePostDiv.setAttribute('data-post-id', String(postId));
            host.appendChild(fakePostDiv);

            const wrap = window.ensureCommentsUI(fakePostDiv, postId);
            if (wrap) wrap.style.display = 'block';

            if (typeof window.loadCommentsForPost === 'function') {
                await window.loadCommentsForPost(fakePostDiv, postId, { showAll: false });
            }
        }
    }
})();
