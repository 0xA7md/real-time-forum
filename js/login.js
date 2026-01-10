document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('login-form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const identifier = document.getElementById('login-identifier').value;
        const password = document.getElementById('login-password').value;

        // Check if another user is already logged in
        const currentLoggedInUser = localStorage.getItem('loggedInUser');
        
        // Get the user ID for the account trying to login
        const userCheckRes = await fetch('/api/user-check', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier, password })
        });

        if (!userCheckRes.ok) {
            alert(await userCheckRes.text());
            return;
        }

        const userData = await userCheckRes.json();
        
        // If another user is logged in, show error
        if (currentLoggedInUser && currentLoggedInUser !== userData.nickname) {
            alert(`You must logout from "${currentLoggedInUser}" account before you can login to "${userData.nickname}" account.\n\nClick the logout button in the header to switch accounts.`);
            return;
        }

        const data = {
            identifier: identifier,
            password: password
        };

        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            // Store the logged-in user in localStorage
            localStorage.setItem('loggedInUser', userData.nickname);
            alert('Login successful');
            navigate('/home', 'home-page');
        } else {
            alert(await res.text());
        }
    });
});
