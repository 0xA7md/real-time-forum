function showPage(pageId) {
    document.querySelectorAll('[id$="-page"]').forEach(p => {
        p.style.display = 'none';
    });
    document.getElementById(pageId).style.display = 'block';
}

function navigate(path, pageId) {
    history.pushState({}, '', path);
    showPage(pageId);
}

function route() {
    const path = location.pathname;
    if (path === '/login') showPage('login-page');
    else showPage('register-page');
}

window.addEventListener('popstate', route);
document.addEventListener('DOMContentLoaded', route);
