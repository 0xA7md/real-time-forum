// Likes/Dislikes (reactions) client + realtime updates via WebSocket
// Globals:
// - window.initReactionsSocket()
// - window.attachReactionHandlers(root)
// - window.updateReactionUI(postId, likes, dislikes)

let reactionsSocket;

// Track current user's reactions for each post
const userReactions = {}; // { postId: reaction (1, -1, or 0) }

window.setUserReaction = function(postId, reaction) {
    userReactions[postId] = reaction;
}

window.getUserReaction = function(postId) {
    return userReactions[postId] || 0;
}

window.initReactionsSocket = function initReactionsSocket() {
    // Avoid double-connect
    if (reactionsSocket && (reactionsSocket.readyState === WebSocket.OPEN || reactionsSocket.readyState === WebSocket.CONNECTING)) {
        return reactionsSocket;
    }

    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    reactionsSocket = new WebSocket(`${proto}://${location.host}/ws`);

    reactionsSocket.addEventListener('message', (ev) => {
        try {
            const msg = JSON.parse(ev.data);
            if (msg && msg.type === 'reaction_update') {
                window.updateReactionUI(msg.postId, msg.likes, msg.dislikes);
            } else if (msg && msg.type === 'post_created') {
                // New post created by another user
                window.addNewPostToFeed(msg.post);
            } else if (msg && (msg.type === 'presence' || msg.type === 'presence_update')) {
                if (typeof window.handlePresenceUpdate === 'function') {
                    window.handlePresenceUpdate(msg.userId, !!msg.online);
                }
            }
        } catch (e) {
            console.warn('Bad WS message', e);
        }
    });

    return reactionsSocket;
}

// Guard reactions in guest mode
document.addEventListener('click', (e) => {
  const btn = e.target && e.target.closest && e.target.closest('[data-reaction-btn]');
  if (!btn) return;

  if (typeof window.isGuestMode === 'function' && window.isGuestMode()) {
    e.preventDefault();
    e.stopPropagation();
    if (typeof window.navigate === 'function') {
      window.navigate('/login', 'login-page');
    }
  }
}, true);

window.attachReactionHandlers = function attachReactionHandlers(root = document) {
    root.querySelectorAll('[data-reaction-btn]').forEach((btn) => {
        if (btn.dataset.bound === '1') return;
        btn.dataset.bound = '1';

        btn.addEventListener('click', async () => {
            const postId = btn.getAttribute('data-post-id');
            const reactionStr = btn.getAttribute('data-reaction'); // 'like' | 'dislike'
            if (!postId || !reactionStr) return;

            const reaction = reactionStr === 'like' ? 1 : -1;

            // Prevent toggling other users' reactions
            if (window.getUserReaction(postId) === reaction) {
                return;
            }

            const res = await fetch('/api/react', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ postId: Number(postId), reaction })
            });

            if (!res.ok) {
                console.warn('Reaction failed:', await res.text());
                return;
            }

            // Update UI immediately with response
            try {
                const data = await res.json();
                window.updateReactionUI(data.postId, data.likes, data.dislikes);
            } catch {
                // ignore
            }
        });
    });
}

window.updateReactionUI = function updateReactionUI(postId, likes, dislikes) {
    if (postId == null) return;

    // Update any UI instance (feed cards, modals, etc.) that carries this postId.
    document.querySelectorAll(`[data-post-id="${postId}"]`).forEach((node) => {
        const likesEl = node.querySelector('[data-reaction-count="likes"]');
        const dislikesEl = node.querySelector('[data-reaction-count="dislikes"]');

        if (likesEl) likesEl.textContent = String(likes ?? 0);
        if (dislikesEl) dislikesEl.textContent = String(dislikes ?? 0);
    });
}

window.addNewPostToFeed = function addNewPostToFeed(post) {
    if (!post) return;
    
    const postsContainer = document.getElementById('posts-container');
    if (!postsContainer) return;

    // If showing "no posts" message, clear it
    const noPostsEl = postsContainer.querySelector('.no-posts');
    if (noPostsEl) {
        noPostsEl.remove();
    }

    // Create post element (reuse the function from home.js)
    if (typeof window.createPostElement === 'function') {
        const postElement = window.createPostElement(post);
        
        // Insert at the top (newest first)
        if (postsContainer.firstChild) {
            postsContainer.insertBefore(postElement, postsContainer.firstChild);
        } else {
            postsContainer.appendChild(postElement);
        }
    }
}

window.closeReactionsSocket = function closeReactionsSocket() {
    if (reactionsSocket) {
        try { reactionsSocket.close(); } catch (e) { /* ignore */ }
        reactionsSocket = null;
    }
}
