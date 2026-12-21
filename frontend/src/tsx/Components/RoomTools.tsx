import { useEffect, useEffectEvent, useState } from 'react';

interface RoomToolsProps {
    onFade: (factor: number) => void;
    onSleep: () => void;
}

export function RoomTools({ onFade, onSleep }: RoomToolsProps) {
    const [open, setOpen] = useState(false);
    const [deadline, setDeadline] = useState(0);
    const [remaining, setRemaining] = useState(0);

    const tick = useEffectEvent(() => {
        const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
        setRemaining(seconds);
        if (!seconds) {
            setDeadline(0);
            onSleep();
        } else if (seconds <= 20) {
            onFade(seconds / 20);
        }
    });

    useEffect(() => {
        if (!deadline) return;
        const interval = window.setInterval(() => tick(), 1000);
        return () => window.clearInterval(interval);
    }, [deadline]);

    return (
        <div className="room-tools" onKeyDown={event => {
            if (event.key === 'Escape') setOpen(false);
        }}>
            <button type="button" aria-label="Minuteur" title="Minuteur" aria-expanded={open} onClick={() => setOpen(!open)}>
                <svg className="playback-bar__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="13" r="8" />
                    <path d="M9 2h6m-3 3v8l3 2" />
                </svg>
            </button>
            {deadline > 0 && <small>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</small>}
            {open && <section className="room-tools__panel" aria-label="Arrêt automatique">
                <header><strong>Arrêt automatique</strong><button type="button" aria-label="Fermer" onClick={() => setOpen(false)}>×</button></header>
                <div>
                    {[15, 30, 60, 0].map(minutes => (
                        <button key={minutes} type="button" disabled={!minutes && !deadline} onClick={() => {
                            setDeadline(minutes ? Date.now() + minutes * 60000 : 0);
                            setRemaining(minutes * 60);
                            onFade(1);
                        }}>{minutes ? minutes + ' min' : 'Annuler'}</button>
                    ))}
                </div>
            </section>}
        </div>
    );
}
