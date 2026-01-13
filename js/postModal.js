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
        const authorId = post.UserID ?? post.userId ?? post.user_id;
        const authorNick = post.Nickname ?? post.nickname ?? post.userNickname ?? post.user_nickname;
        const authorInitial = (authorNick || 'U').toString().trim().slice(0, 1).toUpperCase();
        const formattedDate = post.CreatedAt ? new Date(post.CreatedAt).toLocaleString() : '';

        const likes = post.Likes ?? post.likes ?? 0;
        const dislikes = post.Dislikes ?? post.dislikes ?? 0;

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
                        ${authorId ? `<a href="/profile?user=${encodeURIComponent(String(authorId))}" class="post-author" data-author-link><span class="post-author-avatar" aria-hidden="true">${escapeHtml(authorInitial)}</span><span class="post-author-handle">@${escapeHtml(authorNick || 'user')}</span></a>` : ''}
                        <span>${escapeHtml(formattedDate)}</span>
                    </div>
                </div>
                <button type="button" class="post-modal-close" data-close>Close</button>
            </div>
            <div class="post-content" style="margin-bottom: 12px;">${escapeHtml(post.Content || '')}</div>
            <div class="post-footer" style="margin-bottom: 12px;">
                <div class="post-reactions">
                    <button class="reaction-btn" data-reaction-btn data-post-id="${escapeHtml(String(postId))}" data-reaction="like">Like (<span data-reaction-count="likes">${escapeHtml(String(likes))}</span>)</button>
                    <button class="reaction-btn" data-reaction-btn data-post-id="${escapeHtml(String(postId))}" data-reaction="dislike">Dislike (<span data-reaction-count="dislikes">${escapeHtml(String(dislikes))}</span>)</button>
                    <button class="reaction-btn" type="button" data-focus-post>Comments</button>
                </div>
            </div>
            <div data-modal-comments></div>
        `;

        // Author link should navigate to profile (and not close modal)
        modal.querySelector('[data-author-link]')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            closeModal(overlay);
            if (typeof navigate === 'function' && authorId) {
                navigate(`/profile?user=${encodeURIComponent(String(authorId))}`, 'profile-page');
            }
        });

        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        document.body.style.overflow = 'hidden';

        // Reactions inside modal
        modal.querySelector('[data-focus-post]')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            modal.querySelector('[data-modal-comments]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });

        if (typeof window.attachReactionHandlers === 'function') {
            window.attachReactionHandlers(modal);
        }

        if (typeof window.initReactionsSocket === 'function') {
            window.initReactionsSocket();
        }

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
