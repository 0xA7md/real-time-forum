// Home page functionality
let postsLoaded = false;

document.addEventListener('DOMContentLoaded', () => {
    const homePageElement = document.getElementById('home-page');
    if (homePageElement) {
        // Load posts when home page is displayed
        observePageChange();

        // If user refreshed on /home, the page is shown immediately by the router.
        // Ensure we load posts once on initial load.
        const path = location.pathname.replace(/\/+$/, '') || '/';
        if (path === '/home') {
            const displayStyle = window.getComputedStyle(homePageElement).display;
            if (displayStyle !== 'none' && !postsLoaded) {
                postsLoaded = true;
                loadPosts();
            }
        }
    }
});

function observePageChange() {
    const homePageElement = document.getElementById('home-page');
    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            if (mutation.attributeName === 'style') {
                const displayStyle = window.getComputedStyle(homePageElement).display;
                if (displayStyle !== 'none' && !postsLoaded) {
                    postsLoaded = true;
                    loadPosts();
                } else if (displayStyle === 'none') {
                    postsLoaded = false;
                }
            }
        });
    });

    observer.observe(homePageElement, { attributes: true, attributeFilter: ['style'] });
}

async function loadPosts() {
    const postsContainer = document.getElementById('posts-container');
    const loadingSpinner = document.getElementById('posts-loading');
    const errorElement = document.getElementById('posts-error');

    // Ensure spinner starts hidden/visible correctly
    loadingSpinner.style.display = 'block';
    errorElement.textContent = '';
    postsContainer.innerHTML = '';

    try {
        const response = await fetch('/api/posts/get', {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
            }
        });

        if (!response.ok) {
            throw new Error('Failed to load posts');
        }

        const posts = await response.json();
        loadingSpinner.style.display = 'none';

        if (!posts || posts.length === 0) {
            postsContainer.innerHTML = '<div class="no-posts"><p>No posts yet. Be the first to create one!</p></div>';
            return;
        }

        // Display posts
        posts.forEach(async (post) => {
            const postElement = createPostElement(post);
            postsContainer.appendChild(postElement);

            // If backend doesn't provide a count, compute it client-side (best-effort)
            const postId = post.PostID ?? post.PostId ?? post.postId;
            const countSpan = postElement.querySelector('[data-comment-count]');
            const provided = post.CommentsCount ?? post.commentsCount ?? post.comments_count ?? post.commentCount;
            if (countSpan && (provided === undefined || provided === null)) {
                if (typeof window.getCommentsCountForPost === 'function') {
                    const c = await window.getCommentsCountForPost(postId);
                    countSpan.textContent = String(c);
                }
            }
        });
    } catch (error) {
        console.error('Error loading posts:', error);
        loadingSpinner.style.display = 'none';
        errorElement.textContent = 'Failed to load posts. Please try again.';
    }
}

window.createPostElement = function createPostElement(post) {
    const postDiv = document.createElement('div');
    postDiv.className = 'post-card';
    postDiv.setAttribute('data-post-id', String(post.PostID ?? post.PostId ?? post.postId ?? ''));

    const postId = post.PostID ?? post.PostId ?? post.postId;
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
                <div class="post-title">${escapeHtml(post.Title)}</div>
                <div class="post-info">
                    <span class="post-category">${escapeHtml(post.Category)}</span>
                    <span class="post-date">${formattedDate}</span>
                </div>
            </div>
        </div>
        <div class="post-content">
            ${escapeHtml(post.Content)}
        </div>
        <div class="post-footer">
            <div class="post-reactions">
                <button class="reaction-btn" data-reaction-btn data-post-id="${postId}" data-reaction="like">Like (<span data-reaction-count="likes">${likes}</span>)</button>
                <button class="reaction-btn" data-reaction-btn data-post-id="${postId}" data-reaction="dislike">Dislike (<span data-reaction-count="dislikes">${dislikes}</span>)</button>
                <button class="reaction-btn" type="button" data-focus-post>Comments (<span data-comment-count>${commentsCount ?? 0}</span>)</button>
            </div>
        </div>
    `;

    // Open focused modal when clicking the post card (but not when clicking buttons/inputs)
    postDiv.addEventListener('click', async (e) => {
        if (e.target && (e.target.closest('button') || e.target.closest('a') || e.target.closest('form') || e.target.closest('input') || e.target.closest('textarea') || e.target.closest('select'))) {
            return;
        }
        if (typeof window.openPostModal === 'function') {
            await window.openPostModal(post);
        }
    });

    // Comment button just focuses (opens modal)
    postDiv.querySelector('[data-focus-post]')?.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof window.openPostModal === 'function') {
            await window.openPostModal(post);
        }
    });

    if (typeof window.attachReactionHandlers === 'function') {
        window.attachReactionHandlers(postDiv);
    }

    if (typeof window.initReactionsSocket === 'function') {
        window.initReactionsSocket();
    }

    // NOTE: no inline comments on the home feed (comments only in modal)

    return postDiv;
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
