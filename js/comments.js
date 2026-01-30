// Per-post comments UI (toggle, load, and submit)

(function () {
    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // With comments shown only in the modal, we no longer need to close other posts' comments.
    function closeAllCommentsExcept(_postIdToKeep) {
        return;
    }

    // Guard comment submission in guest mode
    document.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest && e.target.closest('.comment-submit');
        if (!btn) return;

        if (typeof window.isGuestMode === 'function' && window.isGuestMode()) {
            e.preventDefault();
            e.stopPropagation();
            const errorEl = document.getElementById('comments-error') || document.getElementById('login-error');
            if (errorEl) {
                errorEl.textContent = 'Guest mode: please login or register to comment.';
            }
            if (typeof window.navigate === 'function') {
                window.navigate('/login', 'login-page');
            }
        }
    }, true);

    window.ensureCommentsUI = function ensureCommentsUI(postDiv, postId) {
        let wrap = postDiv.querySelector('[data-comments-wrap]');
        if (wrap) return wrap;

        wrap = document.createElement('div');
        wrap.setAttribute('data-comments-wrap', '1');
        wrap.style.marginTop = '12px';
        wrap.style.display = 'none';

        // Input bar is ABOVE the list (modal-first UX)
        wrap.innerHTML = `
            <div data-comments-header style="display:flex; justify-content:space-between; align-items:center; gap:12px; margin: 4px 0 10px;">
                <div style="font-weight:800;" data-comments-title>Comments (<span data-comments-count>0</span>)</div>
            </div>
            <form data-comment-form class="comment-input-bar">
                <input data-comment-input class="comment-input" type="text" placeholder="Write a comment..." required />
                <button type="submit" class="comment-submit">Post</button>
            </form>
            <div data-comments-error class="error-message"></div>
            <div data-comments-list class="comments-list"></div>
            <div data-comments-actions style="margin-top:10px; display:none; gap:10px;">
                <button type="button" class="reaction-btn" data-comments-show-all>Show all comments</button>
                <button type="button" class="reaction-btn" data-comments-show-less style="display:none;">Show less</button>
            </div>
        `;

        const form = wrap.querySelector('[data-comment-form]');
        const input = wrap.querySelector('[data-comment-input]');
        const errorEl = wrap.querySelector('[data-comments-error]');

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            errorEl.textContent = '';

            const content = (input.value || '').trim();
            if (!content) return;

            try {
                const res = await fetch('/api/comments', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ post_id: Number(postId), content })
                });

                if (!res.ok) {
                    errorEl.textContent = await res.text();
                    return;
                }

                const created = await res.json();
                // Re-load so the "top 3" logic remains consistent
                input.value = '';
                if (typeof window.loadCommentsForPost === 'function') {
                    await window.loadCommentsForPost(postDiv, postId);
                }
            } catch (err) {
                console.error('Comment submit error:', err);
                errorEl.textContent = 'Failed to submit comment. Please try again.';
            }
        });

        postDiv.appendChild(wrap);
        return wrap;
    }

    function appendCommentToList(listEl, c) {
        const row = document.createElement('div');
        row.style.padding = '10px 12px';
        row.style.border = '1px solid rgba(255, 255, 255, 0.08)';
        row.style.borderRadius = '12px';
        row.style.background = 'rgba(255, 255, 255, 0.02)';

        const commentId = c.id ?? c.ID;
        const likes = c.likes ?? c.Likes ?? 0;
        const dislikes = c.dislikes ?? c.Dislikes ?? 0;

        const createdAt = c.created_at || c.createdAt;
        const dateStr = createdAt ? new Date(createdAt).toLocaleString() : '';

        const commentUserId = c.user_id ?? c.userId ?? c.UserID ?? c.UserId;
        const userNameRaw = c.user_name || c.userName || c.nickname || c.Nickname || '';
        const userName = String(userNameRaw || '').trim();
        const userLabel = userName ? '@' + userName : (commentUserId ? 'User #' + String(commentUserId) : 'User');
        const userInitial = (String(userName || userLabel || '?').trim().charAt(0) || '?').toUpperCase();

        row.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
                <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                    <div style="width:26px; height:26px; border-radius:10px; display:grid; place-items:center; font-weight:900; color:#071018; background: var(--primary-gradient); flex-shrink:0;">${escapeHtml(userInitial)}</div>
                    <div style="min-width:0; display:flex; flex-direction:column; gap:2px;">
                        <div style="font-weight:900; font-size:13px; line-height:1.1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(userLabel)}</div>
                        <div style="font-size:12px; color: rgba(255,255,255,0.65);">${escapeHtml(dateStr)}</div>
                    </div>
                </div>
                <div style="display:flex; gap:8px; align-items:center;">
                    <button class="reaction-btn" type="button" data-comment-reaction-btn data-comment-id="${commentId}" data-reaction="like" aria-label="Like" title="Like">
                        <svg class="reaction-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M7 11v10H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h3Zm2 10h8.2a3 3 0 0 0 2.96-2.5l1.1-7A3 3 0 0 0 20.3 8H14V5.2a2.2 2.2 0 0 0-3.9-1.4L9 5.2V21Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
                        </svg>
                        <span class="reaction-count" data-comment-reaction-count="likes">${likes}</span>
                    </button>
                    <button class="reaction-btn" type="button" data-comment-reaction-btn data-comment-id="${commentId}" data-reaction="dislike" aria-label="Dislike" title="Dislike">
                        <svg class="reaction-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M7 13V3H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h3Zm2-10h8.2a3 3 0 0 1 2.96 2.5l1.1 7A3 3 0 0 1 20.3 16H14v2.8a2.2 2.2 0 0 1-3.9 1.4L9 18.8V3Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
                        </svg>
                        <span class="reaction-count" data-comment-reaction-count="dislikes">${dislikes}</span>
                    </button>
                </div>
            </div>
            <div style="white-space: pre-wrap; word-break: break-word; margin-top:8px;">${escapeHtml(c.content || c.Content || '')}</div>
        `;

        // Wire handlers
        row.querySelectorAll('[data-comment-reaction-btn]').forEach((btn) => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                e.stopPropagation();

                const cid = btn.getAttribute('data-comment-id');
                const reactionStr = btn.getAttribute('data-reaction');
                const reaction = reactionStr === 'like' ? 1 : -1;

                try {
                    const res = await fetch('/api/comments?action=react', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ commentId: Number(cid), reaction })
                    });

                    if (!res.ok) {
                        console.warn('Comment reaction failed:', await res.text());
                        return;
                    }

                    const data = await res.json();
                    const likesEl = row.querySelector('[data-comment-reaction-count="likes"]');
                    const dislikesEl = row.querySelector('[data-comment-reaction-count="dislikes"]');
                    if (likesEl) likesEl.textContent = String(data.likes ?? 0);
                    if (dislikesEl) dislikesEl.textContent = String(data.dislikes ?? 0);
                } catch (err) {
                    console.error('Comment reaction error:', err);
                }
            });
        });

        listEl.appendChild(row);
    }

    async function loadCommentsForPost(postDiv, postId, opts) {
        const wrap = window.ensureCommentsUI(postDiv, postId);
        const listEl = wrap.querySelector('[data-comments-list]');
        const errorEl = wrap.querySelector('[data-comments-error]');
        const actionsEl = wrap.querySelector('[data-comments-actions]');
        const showAllBtn = wrap.querySelector('[data-comments-show-all]');
        const showLessBtn = wrap.querySelector('[data-comments-show-less]');
        const countEl = wrap.querySelector('[data-comments-count]');

        listEl.innerHTML = '';
        errorEl.textContent = '';
        if (actionsEl) actionsEl.style.display = 'none';

        try {
            const res = await fetch(`/api/comments?post_id=${encodeURIComponent(postId)}`, { method: 'GET' });
            if (!res.ok) {
                errorEl.textContent = await res.text();
                return;
            }

            const comments = await res.json();
            const total = Array.isArray(comments) ? comments.length : 0;

            // Keep the home feed counter in sync too
            document.querySelectorAll(`.post-card[data-post-id="${String(postId)}"] [data-comment-count]`).forEach((el) => {
                el.textContent = String(total);
            });
            if (countEl) countEl.textContent = String(total);

            if (!comments || total === 0) {
                const empty = document.createElement('div');
                empty.style.color = 'rgba(255,255,255,0.65)';
                empty.style.fontSize = '13px';
                empty.textContent = 'No comments yet.';
                listEl.appendChild(empty);
                return;
            }

            const showAll = !!(opts && opts.showAll);
            const toRender = showAll ? comments : comments.slice(Math.max(total - 3, 0));

            toRender.forEach(c => appendCommentToList(listEl, c));

            if (actionsEl && showAllBtn && showLessBtn) {
                if (!showAll && total > 3) {
                    actionsEl.style.display = 'flex';
                    showAllBtn.style.display = 'inline-flex';
                    showLessBtn.style.display = 'none';
                    showAllBtn.onclick = async (e) => {
                        e.preventDefault();
                        await loadCommentsForPost(postDiv, postId, { showAll: true });
                    };
                } else if (showAll && total > 3) {
                    actionsEl.style.display = 'flex';
                    showAllBtn.style.display = 'none';
                    showLessBtn.style.display = 'inline-flex';
                    showLessBtn.onclick = async (e) => {
                        e.preventDefault();
                        await loadCommentsForPost(postDiv, postId, { showAll: false });
                    };
                } else {
                    actionsEl.style.display = 'none';
                }
            }
        } catch (err) {
            console.error('Load comments error:', err);
            errorEl.textContent = 'Failed to load comments. Please try again.';
        }
    }

    // Expose a direct loader for the modal
    window.loadCommentsForPost = async function loadCommentsForPostPublic(postDiv, postId, opts) {
        await loadCommentsForPost(postDiv, postId, opts);
    }

    window.toggleCommentsForPost = async function toggleCommentsForPost(postDiv, postId) {
        // Kept for compatibility, but modal uses loadCommentsForPost directly.
        closeAllCommentsExcept(postId);

        const wrap = window.ensureCommentsUI(postDiv, postId);
        const isOpen = wrap.style.display !== 'none';
        wrap.style.display = isOpen ? 'none' : 'block';

        if (!isOpen) {
            await loadCommentsForPost(postDiv, postId);
        }
    }

    window.getCommentsCountForPost = async function getCommentsCountForPost(postId) {
        try {
            const res = await fetch(`/api/comments?post_id=${encodeURIComponent(postId)}`, { method: 'GET' });
            if (!res.ok) return 0;
            const comments = await res.json();
            return Array.isArray(comments) ? comments.length : 0;
        } catch {
            return 0;
        }
    }
})();
