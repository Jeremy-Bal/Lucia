import { useEffect, useState } from 'react';

type Session = { authenticated: false } | {
    authenticated: true;
    user: { id: string; name: string | null };
};

const apiUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:3000';
const googleAuthUrl = `${apiUrl.replace(/\/+$/, '')}/auth/google`;
const callbackErrors = new Map([
    ['expired', 'La connexion a expiré. Réessaie.'],
    ['denied', 'Connexion Google annulée.'],
    ['failed', 'La connexion Google a échoué. Réessaie.']
]);

export function GoogleLogin() {
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(true);
    const [loggingOut, setLoggingOut] = useState(false);
    const [error, setError] = useState(() => {
        const status = new URLSearchParams(window.location.search).get('googleAuth');
        return callbackErrors.get(status ?? '') ?? '';
    });

    useEffect(() => {
        const url = new URL(window.location.href);

        if (url.searchParams.has('googleAuth')) {
            url.searchParams.delete('googleAuth');
            window.history.replaceState(window.history.state, '', url);
        }

        const controller = new AbortController();

        async function loadSession() {
            try {
                const response = await fetch(`${googleAuthUrl}/me`, {
                    credentials: 'include',
                    signal: controller.signal
                });

                if (!response.ok) throw new Error('Session inaccessible');

                const data: Session = await response.json();
                setSession(data);
            } catch {
                if (!controller.signal.aborted) setError('Impossible de vérifier la session.');
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        void loadSession();
        return () => controller.abort();
    }, []);

    async function logout() {
        setLoggingOut(true);
        setError('');

        try {
            const response = await fetch(`${googleAuthUrl}/logout`, {
                method: 'POST',
                credentials: 'include'
            });

            if (!response.ok) throw new Error('Déconnexion impossible');

            setSession({ authenticated: false });
        } catch {
            setError('Impossible de te déconnecter. Réessaie.');
        } finally {
            setLoggingOut(false);
        }
    }

    if (loading) return <p role="status">Vérification de la session…</p>;

    return (
        <div className="account">
            {session?.authenticated ? (
                <>
                    {session.user.name && <span>{session.user.name}</span>}
                    <button type="button" disabled={loggingOut} onClick={logout}>
                        {loggingOut ? 'Déconnexion…' : 'Se déconnecter'}
                    </button>
                </>
            ) : (
                <a className="account__login" href={googleAuthUrl}>
                    {/* --- Icône Google --- */}
                    <img src="icons/google-g.png" alt="" width={18} height={18} />
                    Se connecter avec Google
                </a>
            )}
            {error && <p role="status">{error}</p>}
        </div>
    );
}
