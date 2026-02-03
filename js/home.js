// Home page functionality

// Render home page HTML into #app
window.renderHomePage = function renderHomePage() {
    const app = document.getElementById('app');
    if (!app) return;

    app.innerHTML = `
        <div id="home-page" class="home-page">
            <div class="home-grid">
                <aside class="home-side glass-card" aria-label="Users">
                    <div id="app-users-panel" class="users-panel users-panel--flush"></div>
                </aside>

                <main class="home-main" aria-label="Posts feed">
                    <div class="home-header-section">
                        <div class="home-badge">Community</div>
                        <h2 class="home-page-title">Recent Discussions</h2>
                        <p class="home-subtitle">Join the conversation</p>

                        <a href="/newpost" class="create-post-btn" onclick="navigate('/newpost', 'newpost-page'); return false;" id="top-create-post">+ Create Post</a>

                        <button id="chat-top-btn" class="chat-top-btn" type="button" style="display:none;" aria-label="Open chat" title="Chat">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                <path d="M7.8 19.5c.9-1 2-1.5 3.4-1.5h4.2c3 0 5.4-2.1 5.4-4.7V8.7C20.8 6.1 18.4 4 15.4 4H8.6C5.6 4 3.2 6.1 3.2 8.7v4.6c0 1.6.9 3 2.4 3.9V20a.9.9 0 0 0 1.5.7l.7-.7Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"></path>
                            </svg>
                        </button>

                        <div class="home-controls" role="region" aria-label="Post filter and sort">
                            <div class="home-control-group">
                                <label class="form-label" for="post-search">Search Query</label>
                                <input id="post-search" class="form-input" type="search" placeholder="Title or content" />
                            </div>

                            <div class="home-control-group">
                                <label class="form-label" for="post-filter-category">Category</label>
                                <select id="post-filter-category" class="form-input">
                                    <option value="">All Categories</option>
                                    <option value="general">General Discussion</option>
                                    <option value="technology">Technology</option>
                                    <option value="gaming">Gaming</option>
                                    <option value="sports">Sports</option>
                                    <option value="entertainment">Entertainment</option>
                                    <option value="other">Other</option>
                                </select>
                            </div>

                            <div class="home-control-group">
                                <label class="form-label" for="post-sort">Sort Order</label>
                                <select id="post-sort" class="form-input">
                                    <option value="newest" selected>Date: Descending</option>
                                    <option value="oldest">Date: Ascending</option>
                                    <option value="title_az">Title: A–Z</option>
                                    <option value="title_za">Title: Z–A</option>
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
                </main>
            </div>
        </div>
    `;
};

// Cache of posts for client-side filter/sort
let __allPostsCache = [];

function initHomePage() {
    __initHomeFilterSortUI();
    loadPosts().catch(() => {});

    // Render injected users panel if DM module is present.
    if (typeof window.refreshUsersPanel === 'function') {
        window.refreshUsersPanel();
    }

    // Let DM drawer re-check visibility now that Home DOM is injected.
    window.dispatchEvent(new Event('navigation-changed'));
}

window.initHomePage = initHomePage;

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


function __getHomeControls() {
    return {
        searchEl: document.getElementById('post-search'),
        categoryEl: document.getElementById('post-filter-category'),
        sortEl: document.getElementById('post-sort'),
        resetEl: document.getElementById('post-filter-reset'),
        containerEl: document.getElementById('posts-container'),
    };
}

const __normalizeText = (v) => (v ?? '').toString().toLowerCase().trim();
const __extractPostText = (post) => `${post?.Title ?? post?.title ?? post?.postTitle ?? ''} ${post?.Content ?? post?.content ?? post?.body ?? post?.postContent ?? ''}`;
const __extractPostCategory = (post) => post?.Category ?? post?.category ?? post?.postCategory ?? '';
const __extractPostDateMs = (post) => {
    const raw = post?.CreatedAt ?? post?.createdAt ?? post?.created_at ?? post?.timestamp ?? post?.date;
    const ms = raw ? Date.parse(raw) : NaN;
    return Number.isFinite(ms) ? ms : 0;
};
const __titleKey = (post) => __normalizeText(post?.Title ?? post?.title ?? post?.postTitle ?? '');
const __sorters = {
    newest: (a, b) => __extractPostDateMs(b) - __extractPostDateMs(a),
    oldest: (a, b) => __extractPostDateMs(a) - __extractPostDateMs(b),
    title_az: (a, b) => __titleKey(a).localeCompare(__titleKey(b)),
    title_za: (a, b) => __titleKey(b).localeCompare(__titleKey(a)),
};

function __setPostsEmptyState(kind) {
    const postsContainer = document.getElementById('posts-container');
    if (!postsContainer) return;
    postsContainer.innerHTML = (kind === 'no-results')
        ? `
            <div class="no-posts">
                <p>No results match your search/filter.</p>
                <p style="opacity:0.8; font-size:13px; margin-top:6px;">Reset filters or refine your query.</p>
            </div>
        `
        : '<div class="no-posts"><p>No posts yet. Be the first to create one!</p></div>';
}

function __renderPostsList(list) {
    const postsContainer = document.getElementById('posts-container');
    if (!postsContainer) return;
    postsContainer.innerHTML = '';
    if (!list || list.length === 0) {
        __setPostsEmptyState((__allPostsCache?.length ?? 0) > 0 ? 'no-results' : 'no-posts');
        return;
    }

    list.forEach((post) => {
        const el = typeof window.createPostElement === 'function' ? window.createPostElement(post) : null;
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

    list.sort(__sorters[sort] || __sorters.newest);

    __renderPostsList(list);
}

function __initHomeFilterSortUI() {
    const { searchEl, categoryEl, sortEl, resetEl } = __getHomeControls();
    if (!searchEl || !categoryEl || !sortEl || !resetEl) return;

    if (searchEl.dataset.bound === '1') return;
    searchEl.dataset.bound = '1';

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

