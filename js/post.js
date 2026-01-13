// Post creation functionality
document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('newpost-form');
    if (!form) return;

    form.addEventListener('submit', (e) => {
        if (typeof window.isGuestMode === 'function' && window.isGuestMode()) {
            e.preventDefault();
            const err = document.getElementById('newpost-error');
            if (err) {
                err.textContent = 'Guest mode: please login or register to create a post.';
            }
            if (typeof window.navigate === 'function') {
                // keep user on page but allow going to login quickly
            }
            return;
        }
    }, true);

    if (form) {
        form.addEventListener('submit', handleCreatePost);
    }
});

async function handleCreatePost(e) {
    e.preventDefault();

    const title = document.getElementById('post-title').value;
    const content = document.getElementById('post-content').value;
    const category = document.getElementById('post-category').value;
    const errorElement = document.getElementById('newpost-error');
    const successElement = document.getElementById('newpost-success');

    // Clear previous messages
    errorElement.textContent = '';
    successElement.textContent = '';

    try {
        const API_BASE = `${location.protocol}//${location.hostname}:8081`;
        const response = await fetch(`${API_BASE}/api/posts`, {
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
