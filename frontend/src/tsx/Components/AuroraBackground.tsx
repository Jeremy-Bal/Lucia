import { useEffect, useRef, useState, type RefObject } from 'react';

import { initialScene, readScene, cloudSceneKeys, skyQualityKey, skyQualityProfiles, cloudRendererKey, type Scene, type SkyQuality, type CloudRenderer } from '../../auroraSettings';
import { AuroraEditor, type SkyEditor } from './AuroraEditor';

import { createAuroraProgram } from '../../shaders/aurora/program';
import { getCloudNoiseAtlas } from '../../shaders/aurora/cloudNoise';

export function AuroraBackground({ active, transitionMs, sky, skyRef }: { active: boolean; transitionMs: number; sky: string | null; skyRef: RefObject<Scene | null> }) {
    const [editor, setEditor] = useState<SkyEditor | null>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const setPlaybackActive = useRef<((active: boolean, transitionMs: number) => void) | null>(null);

    useEffect(() => {
        const element = canvasRef.current;
        if (!element) return;

        const context = element.getContext('webgl', { alpha: false, antialias: false, depth: false });
        if (!context) return;

        const canvas = element;
        const gl = context;

        const limit = Math.min(8, Math.floor((gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) - 13) / 5));
        if (limit < 1) return;

        let renderer: CloudRenderer = 'layered';
        try {
            if (localStorage.getItem(cloudRendererKey) === 'volumetric') renderer = 'volumetric';
        } catch { /* Utiliser le rendu 2,5D si le stockage est indisponible. */ }

        const buffer = gl.createBuffer();
        if (!buffer) return;

        let program: WebGLProgram;
        try {
            program = createAuroraProgram(gl, renderer, limit);
        } catch (error) {
            console.error(error);
            renderer = renderer === 'layered' ? 'volumetric' : 'layered';
            try {
                program = createAuroraProgram(gl, renderer, limit);
            } catch (fallbackError) {
                gl.deleteBuffer(buffer);
                console.error(fallbackError);
                return;
            }
        }

        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

        const cloudNoise = gl.createTexture()
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, cloudNoise)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 528, 528, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, getCloudNoiseAtlas())
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        function loadScene(value: CloudRenderer, sharedSky?: string | null): Scene {
            try {
                const saved = sharedSky || localStorage.getItem(cloudSceneKeys[value]);
                if (saved) return readScene(saved, limit);
            } catch { /* Utiliser le préréglage du rendu si la sauvegarde est indisponible. */ }
            return initialScene(limit, value);
        }
        const scene = loadScene(renderer, sky);
        const scenes: Partial<Record<CloudRenderer, Scene>> = {};

        skyRef.current = scene;
        let rainTime = 0;
        let paused = false;
        let previous: number | null = null;
        let frame = 0;
        let playbackActive = false;
        let revealStart = 0;
        let revealDuration = 0;
        let quality: SkyQuality = 'balanced';
        try {
            const saved = localStorage.getItem(skyQualityKey);
            if (saved === 'economy' || saved === 'balanced' || saved === 'ultra') quality = saved;
        } catch { /* Utiliser la qualité équilibrée si le stockage est indisponible. */ }
        let profile = skyQualityProfiles[quality];
        let nextFrameAt = 0;
        let cssWidth = canvas.clientWidth;
        let cssHeight = canvas.clientHeight;
        let renderedWidth = 0;
        let renderedHeight = 0;
        let windX = 0;
        let windY = 0;

        const packed = ['Placement', 'Emission', 'Accent', 'Shape', 'Motion']
        const buffers = Object.fromEntries(packed.map(key => [key, new Float32Array(limit * 4)]))
        const names = ['Resolution', 'Reveal', 'Rain', 'Quality', 'Count', 'CloudPlacement', 'Wind', 'RearBank', 'Fill', 'Density', 'Cover', 'Scale', 'CloudDetail', 'BankLight', 'CloudTint', 'Gaps']
        function getUniforms(target: WebGLProgram) {
            return Object.fromEntries([...names, ...packed].map(name =>
                [name, gl.getUniformLocation(target, 'u' + name + (packed.includes(name) ? '[0]' : ''))]));
        }
        let uniforms = getUniforms(program);
        const radians = Math.PI / 180
        function rgb(hex: string) {
            const n = parseInt(hex.slice(1), 16)
            return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
        }
        function uploadSettings() {
            scene.layers.forEach((layer, i) => {
                const index = i * 4
                buffers.Placement.set([layer.x / 100, layer.y / 100, layer.width / 100, layer.height / 100], index)
                buffers.Emission.set([...rgb(layer.color), layer.intensity / 100], index)
                buffers.Accent.set([...rgb(layer.accent), 0], index)
                buffers.Shape.set([layer.angle * radians, layer.curve / 100, layer.wave / 100, layer.fibres / 100], index)
                buffers.Motion.set([layer.phase, layer.pulse / 100, layer.diffusion / 100, 0], index)
            })
            for (const key of packed) gl.uniform4fv(uniforms[key], buffers[key])
            const c = scene.cloud
            const speed = c.speed * 0.00072
            const heading = c.direction * radians
            windX = speed * Math.cos(heading)
            windY = speed * Math.sin(heading)
            gl.uniform1i(uniforms.Count, scene.layers.length)
            gl.uniform4f(uniforms.CloudPlacement, c.x / 100, c.y / 100, c.lowerReach / 100, c.lowerGlow / 100)
            gl.uniform1f(uniforms.RearBank, c.rearBank / 100)
            gl.uniform1f(uniforms.Fill, c.fill / 100)
            gl.uniform1f(uniforms.Density, c.density / 100)
            gl.uniform1f(uniforms.Cover, c.cover / 100)
            gl.uniform1f(uniforms.Scale, c.scale / 100)
            gl.uniform1f(uniforms.CloudDetail, c.detail / 100)
            gl.uniform4f(uniforms.BankLight, c.relief / 100, c.leak / 100, c.reflection / 100, c.opening / 100)
            gl.uniform3fv(uniforms.CloudTint, rgb(c.tint))
            gl.uniform4f(uniforms.Gaps, c.gapAmount / 100, c.gapSize / 100, c.gapLight / 100, c.centralBanks)
        }
        function draw(now = performance.now()) {
            if (!playbackActive || document.hidden) return;

            const ratio = Math.min(window.devicePixelRatio || 1, 1) * profile.scale;
            const width = Math.max(1, Math.round(cssWidth * ratio));
            const height = Math.max(1, Math.round(cssHeight * ratio));
            if (renderedWidth !== width || renderedHeight !== height) {
                if (canvas.width !== width || canvas.height !== height) {
                    canvas.width = width;
                    canvas.height = height;
                }
                renderedWidth = width;
                renderedHeight = height;
                gl.viewport(0, 0, width, height);
                gl.uniform2f(uniforms.Resolution, width, height);
            }
            const progress = revealDuration && !motion.matches ? Math.min(1, Math.max(0, (now - revealStart) / revealDuration)) : 1;
            gl.uniform1f(uniforms.Reveal, progress);
            gl.uniform2f(uniforms.Rain, scene.rain / 100, rainTime);
            gl.uniform3f(uniforms.Wind, scene.wind[0], scene.wind[1], scene.gapPhase)
            gl.uniform4fv(uniforms.Motion, buffers.Motion)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
        }
        function animate(now: number) {
            if (!playbackActive || document.hidden || motion.matches) return;
            const revealing = now < revealStart + revealDuration;
            const interval = 1000 / profile.fps;
            if (now + 1 >= nextFrameAt || (paused && !revealing)) {
                const elapsed = previous === null ? 0 : now - previous;
                const dt = paused ? 0 : Math.min(elapsed / 1000, 0.1);
                previous = now;
                nextFrameAt += interval * Math.max(1, Math.floor((now - nextFrameAt) / interval) + 1);

                if (dt > 0) {
                    if (scene.rain) rainTime += dt;
                    scene.layers.forEach((layer, i) => {
                        layer.phase += dt * layer.speed * 0.0048;
                        buffers.Motion[i * 4] = layer.phase;
                    });
                    scene.gapPhase = (scene.gapPhase + dt * scene.cloud.gapSpeed * 0.0035) % (2 * Math.PI);
                    scene.wind[0] -= dt * windX;
                    scene.wind[1] -= dt * windY;
                }
                draw(now);
            }
            if (!paused || revealing) frame = requestAnimationFrame(animate);
        }

        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const resize = new ResizeObserver(() => {
            cssWidth = canvas.clientWidth;
            cssHeight = canvas.clientHeight;
            draw();
        });

        function updatePlayback() {
            cancelAnimationFrame(frame);
            previous = null;
            if (!playbackActive || document.hidden) return;
            const now = performance.now();
            previous = now;
            nextFrameAt = now + 1000 / profile.fps;
            draw(now);
            if ((!paused || now < revealStart + revealDuration) && !motion.matches) frame = requestAnimationFrame(animate);
        }

        function initializeProgram() {
            gl.useProgram(program);
            gl.uniform1i(gl.getUniformLocation(program, 'uCloudNoise'), 0);
            gl.uniform2f(uniforms.Quality, profile.steps, Number(profile.reuseShadow));
            renderedWidth = 0;
            renderedHeight = 0;
            uploadSettings();
        }

        initializeProgram();
        setEditor({
            scene,
            limit,
            canvas,
            quality,
            renderer,
            setRenderer(value) {
                if (value === renderer) return true;
                let next: WebGLProgram;
                try {
                    next = createAuroraProgram(gl, value, limit);
                } catch (error) {
                    console.error(error);
                    return false;
                }

                const previousProgram = program;
                scenes[renderer] = structuredClone(scene);
                program = next;
                renderer = value;
                Object.assign(scene, scenes[value] ?? loadScene(value));
                uniforms = getUniforms(program);
                initializeProgram();
                gl.deleteProgram(previousProgram);
                try { localStorage.setItem(cloudRendererKey, value); } catch { /* Stockage facultatif. */ }
                updatePlayback();
                return true;
            },
            setQuality(value) {
                quality = value;
                profile = skyQualityProfiles[value];
                gl.uniform2f(uniforms.Quality, profile.steps, Number(profile.reuseShadow));
                try { localStorage.setItem(skyQualityKey, value); } catch { /* Stockage facultatif. */ }
                updatePlayback();
            },
            commit() {
                uploadSettings();
                if (paused || motion.matches) draw();
                try { localStorage.setItem(cloudSceneKeys[renderer], JSON.stringify(scene)); } catch { /* Stockage facultatif. */ }
            },
            pause(value) {
                paused = value;
                updatePlayback();
            }
        });
        setPlaybackActive.current = (active, duration) => {
            revealStart = performance.now();
            revealDuration = duration;
            playbackActive = active;
            updatePlayback();
        };
        resize.observe(canvas);
        motion.addEventListener('change', updatePlayback);
        document.addEventListener('visibilitychange', updatePlayback);

        return () => {
            skyRef.current = null;
            setPlaybackActive.current = null;
            cancelAnimationFrame(frame);
            resize.disconnect();
            motion.removeEventListener('change', updatePlayback);
            document.removeEventListener('visibilitychange', updatePlayback);
            gl.deleteTexture(cloudNoise);
            gl.deleteBuffer(buffer);
            gl.deleteProgram(program);
        };
    }, [sky, skyRef]);

    useEffect(() => {
        setPlaybackActive.current?.(active, transitionMs);
    }, [active, transitionMs]);

    return <>
        <canvas ref={canvasRef} className="aurora-background" data-transition={transitionMs > 0 || undefined} aria-hidden="true" />
        {editor && <AuroraEditor editor={editor} visible={active && transitionMs === 0} />}
    </>;
}
