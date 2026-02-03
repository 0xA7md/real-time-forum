// Shared post card factory so multiple pages can render feed entries consistently.
(function () {
    const escapeHtml = (value) => {
        if (typeof window.escapeHtml === 'function') return window.escapeHtml(value);
        if (value == null) return '';
        const div = document.createElement('div');
        div.textContent = value;
        return div.innerHTML;
    };

    async function openPost(post, e, skipTargetGuard = false) {
        if (!skipTargetGuard && e?.target && (
            e.target.closest('button') ||
            e.target.closest('a') ||
            e.target.closest('form') ||
            e.target.closest('input') ||
            e.target.closest('textarea') ||
            e.target.closest('select')
        )) {
            return;
        }
        if (typeof window.openPostModal === 'function') {
            await window.openPostModal(post);
        }
    }

    window.createPostElement = function createPostElement(post) {
        const postDiv = document.createElement('div');
        postDiv.className = 'post-card';
        postDiv.setAttribute('data-post-id', String(post.PostID ?? post.PostId ?? post.postId ?? ''));

        const postId = post.PostID ?? post.PostId ?? post.postId;
        const authorNick = post.Nickname ?? post.nickname ?? post.userNickname ?? post.user_nickname;
        const authorInitial = (authorNick || 'U').toString().trim().slice(0, 1).toUpperCase();
        const likes = post.Likes ?? post.likes ?? 0;
        const dislikes = post.Dislikes ?? post.dislikes ?? 0;
        const commentsCount = post.CommentsCount ?? post.commentsCount ?? post.comments_count ?? post.commentCount;

        const formattedDate = new Date(post.CreatedAt).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

        postDiv.innerHTML = `
            <div class="post-header">
                <div class="post-meta">
                    <div class="post-info">
                        <span class="post-user">
                            <span class="post-user-avatar" aria-hidden="true">${escapeHtml(authorInitial)}</span>
                            <span class="post-author-handle">@${escapeHtml(authorNick || 'user')}</span>
                        </span>
                        <span class="post-date">${formattedDate}</span>
                        <span class="post-category">${escapeHtml(post.Category)}</span>
                    </div>
                    <div class="post-title">${escapeHtml(post.Title)}</div>
                </div>
            </div>
            <div class="post-content">${escapeHtml(post.Content)}</div>
            <div class="post-footer">
                <div class="post-reactions">
                    <button class="reaction-btn" data-reaction-btn data-post-id="${postId}" data-reaction="like" aria-label="Like" title="Like">
                        <svg class="reaction-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M7 11v10H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h3Zm2 10h8.2a3 3 0 0 0 2.96-2.5l1.1-7A3 3 0 0 0 20.3 8H14V5.2a2.2 2.2 0 0 0-3.9-1.4L9 5.2V21Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
                        </svg>
                        <span class="reaction-count" data-reaction-count="likes">${likes}</span>
                    </button>
                    <button class="reaction-btn" data-reaction-btn data-post-id="${postId}" data-reaction="dislike" aria-label="Dislike" title="Dislike">
                        <svg class="reaction-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M7 13V3H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h3Zm2-10h8.2a3 3 0 0 1 2.96 2.5l1.1 7A3 3 0 0 1 20.3 16H14v2.8a2.2 2.2 0 0 1-3.9 1.4L9 18.8V3Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
                        </svg>
                        <span class="reaction-count" data-reaction-count="dislikes">${dislikes}</span>
                    </button>
                    <button class="reaction-btn" type="button" data-focus-post aria-label="Comments" title="Comments">
                        <svg class="reaction-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path d="M7.8 19.5c.9-1 2-1.5 3.4-1.5h4.2c3 0 5.4-2.1 5.4-4.7V8.7C20.8 6.1 18.4 4 15.4 4H8.6C5.6 4 3.2 6.1 3.2 8.7v4.6c0 1.6.9 3 2.4 3.9V20a.9.9 0 0 0 1.5.7l.7-.7Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                        <span class="reaction-count" data-comment-count>${commentsCount ?? 0}</span>
                    </button>
                </div>
            </div>
        `;

        postDiv.addEventListener('click', (e) => { openPost(post, e); });
        postDiv.querySelector('[data-focus-post]')?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            openPost(post, e, true);
        });

        if (typeof window.attachReactionHandlers === 'function') {
            window.attachReactionHandlers(postDiv);
        }
        if (typeof window.initReactionsSocket === 'function') {
            window.initReactionsSocket();
        }
        return postDiv;
    };
})();
