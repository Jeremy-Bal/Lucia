export const API_URL = (
    import.meta.env.VITE_API_URL?.trim() || (import.meta.env.DEV ? 'http://127.0.0.1:3000' : '')
).replace(/\/+$/, '');
