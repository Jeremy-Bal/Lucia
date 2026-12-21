import vertexShader from './sky.vert.glsl?raw';
import sharedShader from './sky.shared.glsl?raw';
import layeredClouds from './clouds.layered.glsl?raw';
import volumetricClouds from './clouds.volumetric.glsl?raw';
import mainShader from './sky.main.glsl?raw';
import type { CloudRenderer } from '../../auroraSettings';

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Impossible de créer le shader.');

    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error(message ?? 'Compilation du shader impossible.');
    }

    return shader;
}

export function createAuroraProgram(gl: WebGLRenderingContext, renderer: CloudRenderer, limit: number): WebGLProgram {
    const program = gl.createProgram();
    if (!program) throw new Error('Impossible de créer le programme WebGL.');

    try {
        const clouds = renderer === 'layered' ? layeredClouds : volumetricClouds;
        const fragment = [sharedShader, clouds, mainShader].join('\n')
            .replace('#define MAX_AURORAS 8', `#define MAX_AURORAS ${limit}`);
        const sources = [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragment]] as const;

        for (const [type, source] of sources) {
            const shader = compileShader(gl, type, source);
            gl.attachShader(program, shader);
            gl.deleteShader(shader);
        }

        gl.bindAttribLocation(program, 0, 'position');
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            throw new Error(gl.getProgramInfoLog(program) ?? 'Liaison du shader impossible.');
        }

        return program;
    } catch (error) {
        gl.deleteProgram(program);
        throw error;
    }
}
