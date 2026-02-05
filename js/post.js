// Render new post page HTML into #app
window.renderNewPostPage = function renderNewPostPage() {
    const app = document.getElementById('app');
    if (!app) return;

    app.innerHTML = `
        <div id="newpost-page" class="newpost-page">
            <div class="newpost-topbar" aria-label="Create post header">
                <a href="/home" class="btn-back" onclick="navigate('/home','home-page'); return false;">Home</a>
                <div class="newpost-topbar-title">
                    <h2 class="newpost-page-title">New Post</h2>
                    <p class="newpost-page-subtitle">Write something worth discussing. Keep it clear, structured, and respectful.</p>
                </div>
            </div>

            <div class="newpost-grid">
                <form id="newpost-form" class="newpost-form newpost-form--pro">
                    <section class="newpost-pane newpost-pane--main glass-card" aria-label="Post editor">
                        <div class="newpost-card-head">
                            <h3 class="newpost-card-title">Post</h3>
                            <p class="newpost-card-subtitle">Add a short title and the main content of your post.</p>
                        </div>

                        <div class="newpost-fields">
                            <div class="newpost-field">
                                <label for="post-title" class="form-label">Title</label>
                                <input type="text" id="post-title" class="form-input" placeholder="Post title" maxlength="50" required>
                            </div>

                            <div class="newpost-field">
                                <label for="post-content" class="form-label">Content</label>
                                <textarea id="post-content" class="form-input post-textarea" placeholder="Write your post..." rows="12" maxlength="5000" required></textarea>
                            </div>
                        </div>
                    </section>

                    <aside class="newpost-pane newpost-pane--side glass-card" aria-label="Post settings">
                        <div class="newpost-card-head">
                            <h3 class="newpost-card-title">Settings</h3>
                            <p class="newpost-card-subtitle">Choose where your post belongs and publish when ready.</p>
                        </div>

                        <div class="newpost-fields newpost-settings">
                            <div class="newpost-field">
                                <label for="post-category" class="form-label">Category</label>
                                <select id="post-category" class="form-input" required>
                                    <option value="general" selected>General Discussion</option>
                                    <option value="technology">Technology</option>
                                    <option value="gaming">Gaming</option>
                                    <option value="sports">Sports</option>
                                    <option value="entertainment">Entertainment</option>
                                    <option value="other">Other</option>
                                </select>
                            </div>

                            <div class="newpost-status" aria-live="polite">
                                <p id="newpost-error" class="error-message"></p>
                                <p id="newpost-success" class="success-message"></p>
                            </div>

                            <div class="newpost-actions" aria-label="Publish actions">
                                <button type="submit" class="newpost-submit-btn">Publish</button>
                                <p class="newpost-actions-hint">You can edit after publishing.</p>
                            </div>
                        </div>

                        <div class="newpost-users" aria-label="Users">
                            <div id="app-users-panel" class="users-panel"></div>
                        </div>
                    </aside>
                </form>
            </div>
        </div>
    `;
};

function initNewPostPage() {
    const form = document.getElementById('newpost-form');
    if (!form) return;
    if (form.dataset.bound === '1') return;
    form.dataset.bound = '1';

    form.addEventListener('submit', handleCreatePost);

    // If DM module is loaded, render the injected users list panel.
    if (typeof window.refreshUsersPanel === 'function') {
        window.refreshUsersPanel();
    }
}

window.initNewPostPage = initNewPostPage;

function normalizePostContent(raw) {
    if (typeof raw !== 'string') return '';
    // Normalize Windows newlines and trim trailing whitespace/newlines only.
    return raw.replace(/\r\n/g, '\n').replace(/[ \t\n\r]+$/g, '');
}

function setFieldError(el, hasError) {
    if (!el) return;
    el.classList.toggle('input-error', !!hasError);
}

function clearNewPostMessages() {
    const errorElement = document.getElementById('newpost-error');
    const successElement = document.getElementById('newpost-success');
    if (errorElement) errorElement.textContent = '';
    if (successElement) successElement.textContent = '';
}

async function handleCreatePost(e) {
    e.preventDefault();

    const titleEl = document.getElementById('post-title');
    const contentEl = document.getElementById('post-content');
    const categoryEl = document.getElementById('post-category');
    const errorElement = document.getElementById('newpost-error');
    const successElement = document.getElementById('newpost-success');

    clearNewPostMessages();
    setFieldError(titleEl, false);
    setFieldError(contentEl, false);
    setFieldError(categoryEl, false);

    const title = (titleEl?.value || '').trim();
    const content = normalizePostContent(contentEl?.value || '');
    const category = (categoryEl?.value || '').trim();

    // Write normalized values back into the form so the user sees what will be sent.
    if (titleEl) titleEl.value = title;
    if (contentEl) contentEl.value = content;

    if (!title) {
        if (errorElement) errorElement.textContent = 'Title is required.';
        setFieldError(titleEl, true);
        titleEl?.focus?.();
        return;
    }
    if (/<[^>]*>/.test(title)) {
        if (errorElement) errorElement.textContent = 'HTML tags are not allowed in the title.';
        setFieldError(titleEl, true);
        titleEl?.focus?.();
        return;
    }
    if (title.length > 50) {
        if (errorElement) errorElement.textContent = 'Title must be 50 characters or less.';
        setFieldError(titleEl, true);
        titleEl?.focus?.();
        return;
    }

    // Required: content must contain something other than whitespace/newlines.
    if (!content || content.trim().length === 0) {
        if (errorElement) errorElement.textContent = 'The post is empty. Content is required.';
        setFieldError(contentEl, true);
        contentEl?.focus?.();
        return;
    }
    if (/<[^>]*>/.test(content)) {
        if (errorElement) errorElement.textContent = 'HTML tags are not allowed in the content.';
        setFieldError(contentEl, true);
        contentEl?.focus?.();
        return;
    }
    if (content.length > 5000) {
        if (errorElement) errorElement.textContent = 'Content must be 5000 characters or less.';
        setFieldError(contentEl, true);
        contentEl?.focus?.();
        return;
    }

    // Client-side category guard (server still validates).
    const allowedCategories = new Set(['general', 'technology', 'gaming', 'sports', 'entertainment', 'other']);
    if (!allowedCategories.has(category)) {
        if (errorElement) errorElement.textContent = 'Invalid category selected.';
        setFieldError(categoryEl, true);
        categoryEl?.focus?.();
        return;
    }

    try {
        const url = (typeof apiUrl === 'function') ? apiUrl('/api/posts') : '/api/posts';
        const response = await fetch(url, {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                title: title,
                content: content,
                category: category
            })
        });

        if (response.ok) {
            successElement.textContent = 'Post created successfully!';
            // Reset form
            document.getElementById('newpost-form').reset();
            setFieldError(titleEl, false);
            setFieldError(contentEl, false);
            setFieldError(categoryEl, false);
            
            // Navigate to home page after a delay
            setTimeout(() => {
                navigate('/home', 'home-page');
                // Note: home page handles loading posts when it becomes visible.
            }, 1500);
        } else {
            const error = await response.text();
            errorElement.textContent = error || 'Failed to create post';
        }
    } catch (error) {
        console.error('Post creation error:', error);
        errorElement.textContent = 'Error creating post. Please try again.';
    }
}
