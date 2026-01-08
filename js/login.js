document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('login-form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const data = {
            identifier: document.getElementById('login-identifier').value,
            password: document.getElementById('login-password').value
        };

        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            alert('Login successful');
            // next: navigate('/forum', 'forum-page');
        } else {
            alert(await res.text());
        }
    });
});
