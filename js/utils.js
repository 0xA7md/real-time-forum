// Shared client-side helpers
(function () {
    if (typeof window.escapeHtml === 'function') return;

    window.escapeHtml = function escapeHtml(text) {
        if (text == null) return '';
        const div = document.createElement('div');
        div.textContent = String(text);
        return div.innerHTML;
    };
})();
