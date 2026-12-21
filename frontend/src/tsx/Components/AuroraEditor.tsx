import { useEffect, useReducer, useRef, useState } from 'react';
import { auroraGroups, cloudGroups, defaultAurora, initialScene, readScene, skyQualityProfiles, type Scene, type SkyQuality, type CloudRenderer } from '../../auroraSettings';

export interface SkyEditor {
    scene: Scene;
    limit: number;
    canvas: HTMLCanvasElement;
    quality: SkyQuality;
    setQuality: (quality: SkyQuality) => void;
    renderer: CloudRenderer;
    setRenderer: (renderer: CloudRenderer) => boolean;
    commit: () => void;
    pause: (value: boolean) => void;
}

export function AuroraEditor({ editor, visible }: { editor: SkyEditor; visible: boolean }) {
    const { scene, limit, canvas } = editor;
    const [open, setOpen] = useState(false);
    const [cloud, setCloud] = useState(false);
    const [index, setIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    const [quality, setQuality] = useState(editor.quality);
    const [renderer, setRenderer] = useState(editor.renderer);
    const [error, setError] = useState('');
    const file = useRef<HTMLInputElement>(null);
    const [, refresh] = useReducer((revision: number) => revision + 1, 0);
    const layer = scene.layers[index];
    const target: Record<string, number | string> | undefined = cloud ? scene.cloud : layer;

    function commit() {
        editor.commit();
        refresh();
    }

    useEffect(() => {
        if (!open || !visible || !target) return;
        let drag: { id: number; x: number; y: number; px: number; py: number } | null = null;
        function start(event: PointerEvent) {
            if (!event.isPrimary || event.button !== 0 || !target) return;
            drag = { id: event.pointerId, x: Number(target.x), y: Number(target.y), px: event.clientX, py: event.clientY };
            canvas.setPointerCapture(event.pointerId);
        }
        function move(event: PointerEvent) {
            if (!drag || drag.id !== event.pointerId || !target) return;
            const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)));
            target.x = clamp(drag.x + 100 * (event.clientX - drag.px) / canvas.clientWidth);
            target.y = clamp(drag.y + 100 * (event.clientY - drag.py) / canvas.clientHeight);
            editor.commit();
            refresh();
        }
        function stop() { drag = null; }
        canvas.addEventListener('pointerdown', start);
        canvas.addEventListener('pointermove', move);
        canvas.addEventListener('lostpointercapture', stop);
        return () => {
            canvas.removeEventListener('pointerdown', start);
            canvas.removeEventListener('pointermove', move);
            canvas.removeEventListener('lostpointercapture', stop);
        };
    }, [canvas, editor, open, target, visible]);

    function replaceScene(next: Scene) {
        Object.assign(scene, next);
        setIndex(0);
        setError('');
        commit();
    }

    function add(copy: boolean) {
        if (scene.layers.length >= limit) return;
        const count = scene.layers.length;
        const next = copy && layer ? { ...layer } : { ...defaultAurora, phase: count * 2.4 };
        if (!copy && count) next.x = 23 + (count * 37 + 27) % 60;
        scene.layers.push(next);
        setIndex(count);
        commit();
    }

    function save() {
        const url = URL.createObjectURL(new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'ciel-lucia.json';
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    if (!visible) return null;

    return <details className="sky-editor" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
        <summary>Réglages du ciel</summary>
        <div className="sky-editor__body">
            <fieldset>
                <legend>Qualité graphique</legend>
                <div className="sky-editor__quality">
                    {([
                        ['economy', 'Économie'],
                        ['balanced', 'Équilibré'],
                        ['ultra', 'Ultra']
                    ] as const).map(([value, name]) => (
                        <button key={value} type="button" aria-pressed={quality === value} onClick={() => {
                            editor.setQuality(value);
                            setQuality(value);
                        }}>
                            <span>{name}</span>
                            <small>{Math.round(skyQualityProfiles[value].scale * 100)} % · {skyQualityProfiles[value].fps} FPS</small>
                        </button>
                    ))}
                </div>
            </fieldset>
            <fieldset>
                <legend>Rendu des nuages</legend>
                <div className="sky-editor__quality sky-editor__quality--renderer">
                    {([
                        ['layered', '2,5D', 'Optimisé'],
                        ['volumetric', 'Volumétrique', 'Original']
                    ] as const).map(([value, name, description]) => (
                        <button key={value} type="button" aria-pressed={renderer === value} onClick={() => {
                            if (editor.setRenderer(value)) {
                                setRenderer(value);
                                setIndex(0);
                                setError('');
                            } else {
                                setError('Impossible de charger ce rendu sur ce navigateur.');
                            }
                        }}>
                            <span>{name}</span>
                            <small>{description}</small>
                        </button>
                    ))}
                </div>
            </fieldset>
            <fieldset>
                <legend>Ambiance du ciel</legend>
                <label>Pluie
                    <input type="range" min="0" max="100" value={scene.rain} onChange={event => {
                        scene.rain = event.target.valueAsNumber;
                        commit();
                    }} />
                    <output>{scene.rain} %</output>
                </label>
            </fieldset>
            <div className="sky-editor__actions">
                <button aria-pressed={!cloud} onClick={() => setCloud(false)}>Aurores</button>
                <button aria-pressed={cloud} onClick={() => setCloud(true)}>Nuages</button>
            </div>
            {!cloud && <div className="sky-editor__actions">
                <select aria-label="Aurore sélectionnée" value={index} disabled={!layer} onChange={event => setIndex(Number(event.target.value))}>
                    {scene.layers.map((_, i) => <option key={i} value={i}>Aurore {i + 1}</option>)}
                </select>
                <button disabled={scene.layers.length >= limit} onClick={() => add(false)}>Ajouter</button>
                <button disabled={!layer || scene.layers.length >= limit} onClick={() => add(true)}>Dupliquer</button>
                <button disabled={!layer} onClick={() => {
                    scene.layers.splice(index, 1);
                    setIndex(Math.max(0, index - 1));
                    commit();
                }}>Retirer</button>
            </div>}
            {target && (cloud ? cloudGroups : auroraGroups).map(([group, fields]) =>
                <fieldset key={group}><legend>{group || (cloud ? 'Nuages' : 'Aurore')}</legend>
                    {fields.map(([key, label, min, max, unit = ' %']) =>
                        <label key={key}>{label}
                            <input type={min === undefined ? 'color' : 'range'} min={min} max={max} value={target[key]}
                                onChange={event => {
                                    target[key] = min === undefined ? event.target.value : event.target.valueAsNumber;
                                    commit();
                                }} />
                            {min !== undefined && <output>{target[key]}{unit}</output>}
                        </label>
                    )}
                </fieldset>
            )}
            <div className="sky-editor__actions">
                <button onClick={() => { editor.pause(!paused); setPaused(!paused); }}>{paused ? 'Reprendre' : 'Pause'}</button>
                <button onClick={save}>Exporter</button>
                <button onClick={() => file.current?.click()}>Importer</button>
                <button onClick={() => {
                    if (window.confirm('Rétablir les réglages par défaut de ce rendu ?')) replaceScene(initialScene(limit, renderer));
                }}>Réglages par défaut</button>
                <input ref={file} type="file" accept=".json,application/json" hidden onChange={async event => {
                    const selected = event.target.files?.[0];
                    event.target.value = '';
                    if (!selected) return;
                    try { replaceScene(readScene(await selected.text(), limit)); }
                    catch { setError('Import impossible. Vérifie le format et le nombre d’aurores.'); }
                }} />
            </div>
            {error && <p role="alert">{error}</p>}
        </div>
    </details>;
}
