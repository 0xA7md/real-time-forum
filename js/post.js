// Post creation functionality
document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('newpost-form');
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
        const response = await fetch('/api/posts', {
            method: 'POST',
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
