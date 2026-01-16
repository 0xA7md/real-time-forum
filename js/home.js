// Home page functionality
let postsLoaded = false;

// Inject home page HTML (index.html is just a shell)
(function injectHomePage() {
    if (typeof window.ensurePage !== 'function') return;
    window.ensurePage(
        'home-page',
        'home-page',
        'none',
        `
        <div class="home-header-section">
            <div class="home-badge">Community</div>
            <h2 class="home-page-title">Recent Discussions</h2>
            <p class="home-subtitle">Join the conversation</p>

            <div class="home-controls" role="region" aria-label="Post filter and sort">
                <div class="home-control-group">
                    <label class="form-label" for="post-search">Search</label>
                    <input id="post-search" class="form-input" type="search" placeholder="Search title/content..." />
                </div>

                <div class="home-control-group">
                    <label class="form-label" for="post-filter-category">Category</label>
                    <select id="post-filter-category" class="form-input">
                        <option value="">All</option>
                        <option value="general">General Discussion</option>
                        <option value="technology">Technology</option>
                        <option value="gaming">Gaming</option>
                        <option value="sports">Sports</option>
                        <option value="entertainment">Entertainment</option>
                        <option value="other">Other</option>
                    </select>
                </div>

                <div class="home-control-group">
                    <label class="form-label" for="post-sort">Sort</label>
                    <select id="post-sort" class="form-input">
                        <option value="newest" selected>Newest</option>
                        <option value="oldest">Oldest</option>
                        <option value="title_az">Title (A→Z)</option>
                        <option value="title_za">Title (Z→A)</option>
                    </select>
                </div>

                <button id="post-filter-reset" class="login-btn" type="button">Reset</button>
            </div>
        </div>

        <div id="posts-container" class="posts-container"></div>

        <div id="posts-loading" class="loading-spinner" style="display:none;">
            <p>Loading posts...</p>
        </div>

        <div id="posts-error" class="error-message"></div>
        `
    );
})();

// Cache of posts for client-side filter/sort
let __allPostsCache = [];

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

    __initHomeFilterSortUI();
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
        const url = (typeof apiUrl === 'function') ? apiUrl('/api/posts/get') : '/api/posts/get';
        const response = await fetch(url, {
            method: 'GET',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
            }
        });

        if (!response.ok) {
            throw new Error('Failed to load posts');
        }

        const posts = await response.json();
        loadingSpinner.style.display = 'none';

        __allPostsCache = Array.isArray(posts) ? posts : [];

        if (!__allPostsCache || __allPostsCache.length === 0) {
            __setPostsEmptyState('no-posts');
            return;
        }

        // Render through filter/sort so initial view respects defaults
        __applyHomeFilterSortAndRender();

        return;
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
    const authorId = post.UserID ?? post.userId ?? post.user_id;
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
                    ${authorId ? `
                        <a href="/profile?user=${encodeURIComponent(String(authorId))}" class="post-author" data-author-link>
                            <span class="post-author-avatar" aria-hidden="true">${escapeHtml(authorInitial)}</span>
                            <span class="post-author-handle">@${escapeHtml(authorNick || 'user')}</span>
                        </a>
                        <span class="post-dot" aria-hidden="true">·</span>
                    ` : ''}
                    <span class="post-date">${formattedDate}</span>
                    <span class="post-category">${escapeHtml(post.Category)}</span>
                </div>
                <div class="post-title">${escapeHtml(post.Title)}</div>
            </div>
        </div>
        <div class="post-content">
            ${escapeHtml(post.Content)}
        </div>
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

    // Author link should navigate to profile (and not open the post modal)
    postDiv.querySelector('[data-author-link]')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof navigate === 'function' && authorId) {
            navigate(`/profile?user=${encodeURIComponent(String(authorId))}`, 'profile-page');
        }
    });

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

function __getHomeControls() {
    return {
        searchEl: document.getElementById('post-search'),
        categoryEl: document.getElementById('post-filter-category'),
        sortEl: document.getElementById('post-sort'),
        resetEl: document.getElementById('post-filter-reset'),
        containerEl: document.getElementById('posts-container'),
    };
}

function __normalizeText(v) {
    return (v ?? '').toString().toLowerCase().trim();
}

function __extractPostText(post) {
    // Support backend field names used in this project
    const title = post?.Title ?? post?.title ?? post?.postTitle ?? '';
    const content = post?.Content ?? post?.content ?? post?.body ?? post?.postContent ?? '';
    return `${title} ${content}`;
}

function __extractPostCategory(post) {
    return post?.Category ?? post?.category ?? post?.postCategory ?? '';
}

function __extractPostDateMs(post) {
    const raw = post?.CreatedAt ?? post?.createdAt ?? post?.created_at ?? post?.timestamp ?? post?.date;
    const ms = raw ? Date.parse(raw) : NaN;
    return Number.isFinite(ms) ? ms : 0;
}

function __setPostsEmptyState(kind) {
    const postsContainer = document.getElementById('posts-container');
    if (!postsContainer) return;

    if (kind === 'no-results') {
        postsContainer.innerHTML = `
            <div class="no-posts">
                <p>No results match your search/filter.</p>
                <p style="opacity:0.8; font-size:13px; margin-top:6px;">Try clearing the search, choosing "All" categories, or changing the sort.</p>
            </div>
        `;
        return;
    }

    // Default: empty feed
    postsContainer.innerHTML = '<div class="no-posts"><p>No posts yet. Be the first to create one!</p></div>';
}

function __renderPostsList(list) {
    const postsContainer = document.getElementById('posts-container');
    if (!postsContainer) return;

    postsContainer.innerHTML = '';

    if (!list || list.length === 0) {
        // If there are posts in cache, it's a "no results" case; otherwise it's "no posts".
        __setPostsEmptyState((__allPostsCache?.length ?? 0) > 0 ? 'no-results' : 'no-posts');
        return;
    }

    list.forEach((post) => {
        const el = (typeof window.createPostElement === 'function')
            ? window.createPostElement(post)
            : (typeof createPostElement === 'function' ? createPostElement(post) : null);
        if (el) postsContainer.appendChild(el);
    });
}

function __applyHomeFilterSortAndRender() {
    const { searchEl, categoryEl, sortEl } = __getHomeControls();
    const q = __normalizeText(searchEl?.value);
    const cat = (categoryEl?.value ?? '').toString();
    const sort = (sortEl?.value ?? 'newest').toString();

    let list = Array.isArray(__allPostsCache) ? [...__allPostsCache] : [];

    if (cat) {
        list = list.filter(p => __extractPostCategory(p) === cat);
    }

    if (q) {
        list = list.filter(p => __normalizeText(__extractPostText(p)).includes(q));
    }

    if (sort === 'newest') {
        list.sort((a, b) => __extractPostDateMs(b) - __extractPostDateMs(a));
    } else if (sort === 'oldest') {
        list.sort((a, b) => __extractPostDateMs(a) - __extractPostDateMs(b));
    } else if (sort === 'title_az') {
        list.sort((a, b) => (__normalizeText(a?.Title ?? a?.title ?? a?.postTitle ?? '')).localeCompare(__normalizeText(b?.Title ?? b?.title ?? b?.postTitle ?? '')));
    } else if (sort === 'title_za') {
        list.sort((a, b) => (__normalizeText(b?.Title ?? b?.title ?? b?.postTitle ?? '')).localeCompare(__normalizeText(a?.Title ?? a?.title ?? a?.postTitle ?? '')));
    }

    __renderPostsList(list);
}

function __initHomeFilterSortUI() {
    const { searchEl, categoryEl, sortEl, resetEl } = __getHomeControls();
    if (!searchEl || !categoryEl || !sortEl || !resetEl) return;

    const handler = () => __applyHomeFilterSortAndRender();

    searchEl.addEventListener('input', handler);
    categoryEl.addEventListener('change', handler);
    sortEl.addEventListener('change', handler);

    resetEl.addEventListener('click', () => {
        searchEl.value = '';
        categoryEl.value = '';
        sortEl.value = 'newest';
        __applyHomeFilterSortAndRender();
    });
}

// Hook into existing load flow: wrap the project post-loading function to cache posts.
// If your file already has a "loadPosts" function, we decorate it.
if (typeof loadPosts === 'function') {
    const __origLoadPosts = loadPosts;
    loadPosts = async function (...args) {
        const result = await __origLoadPosts.apply(this, args);

        // Try to capture posts from common patterns
        // 1) if original returns an array
        if (Array.isArray(result)) {
            __allPostsCache = result;
            __applyHomeFilterSortAndRender();
            return result;
        }

        // 2) if original stored posts in a global
        if (Array.isArray(window.posts)) {
            __allPostsCache = window.posts;
            __applyHomeFilterSortAndRender();
        }

        return result;
    };
}

// If the project renders posts via a direct function call without returning data,
// try to decorate a common render entry point as well.
if (typeof renderPosts === 'function') {
    const __origRenderPosts = renderPosts;
    renderPosts = function (posts, ...rest) {
        if (Array.isArray(posts)) __allPostsCache = posts;
        return __origRenderPosts.call(this, posts, ...rest);
    };
}

if (typeof displayPosts === 'function') {
    const __origDisplayPosts = displayPosts;
    displayPosts = function (posts, ...rest) {
        if (Array.isArray(posts)) __allPostsCache = posts;
        return __origDisplayPosts.call(this, posts, ...rest);
    };
}
