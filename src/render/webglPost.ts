/**
 * WebGL Post-Processing Compositor for Drowned Hollow.
 * Applies Dread-reactive peripheral chromatic aberration, subtle non-Euclidean
 * micro-warping, oil-slick iridescence shimmer, and flash-blindness afterimages.
 * Falls back cleanly to direct 2D canvas presentation if WebGL is unavailable.
 */

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  v_uv.y = 1.0 - v_uv.y;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_time;
uniform float u_dread;      // 0.0 .. 1.0
uniform float u_flash;      // 0.0 .. 1.0
uniform float u_phaseTint;  // 0: dawn, 1: afternoon, 2: dusk, 3: witching
varying vec2 v_uv;

void main() {
  vec2 centered = v_uv - 0.5;
  float dist = length(centered);

  // Non-Euclidean micro-warp on building/screen angles as Dread rises
  float warpAmp = u_dread * 0.0085;
  vec2 uv = v_uv;
  uv.x += sin(v_uv.y * 11.0 + u_time * 1.4) * warpAmp * dist;
  uv.y += cos(v_uv.x * 9.0 - u_time * 1.1) * warpAmp * dist;

  // Peripheral chromatic aberration
  float ca = (0.0012 + u_dread * 0.0075) * smoothstep(0.18, 0.72, dist);
  vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);

  float r = texture2D(u_tex, clamp(uv + dir * ca, 0.0, 1.0)).r;
  float g = texture2D(u_tex, clamp(uv, 0.0, 1.0)).g;
  float b = texture2D(u_tex, clamp(uv - dir * ca, 0.0, 1.0)).b;
  vec3 col = vec3(r, g, b);

  // Subtle oil-slick peripheral iridescence at high Dread
  float oil = smoothstep(0.35, 0.9, dist) * u_dread * 0.14;
  vec3 irid = vec3(
    0.5 + 0.5 * sin(u_time * 0.9 + dist * 16.0),
    0.5 + 0.5 * sin(u_time * 0.9 + dist * 16.0 + 2.1),
    0.5 + 0.5 * sin(u_time * 0.9 + dist * 16.0 + 4.2)
  );
  col = mix(col, col * (0.75 + 0.5 * irid), oil);

  // Vignette crush
  float vig = smoothstep(0.34, 0.88 - u_dread * 0.14, dist);
  col *= 1.0 - vig * (0.36 + u_dread * 0.34);

  // High-contrast flash-blindness afterimage (lightning / elder sigil)
  if (u_flash > 0.01) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 inverted = vec3(1.0 - smoothstep(0.25, 0.7, luma)) * vec3(0.85, 0.81, 0.72);
    col = mix(col, inverted, min(0.85, u_flash));
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export class WebGLPostProcessor {
  private gl: WebGLRenderingContext | null = null;
  private tex: WebGLTexture | null = null;
  private program: WebGLProgram | null = null;
  private uTime: WebGLUniformLocation | null = null;
  private uDread: WebGLUniformLocation | null = null;
  private uFlash: WebGLUniformLocation | null = null;
  private uPhaseTint: WebGLUniformLocation | null = null;
  public readonly active: boolean;

  constructor(private glCanvas: HTMLCanvasElement) {
    const gl = glCanvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) {
      this.active = false;
      return;
    }

    const vs = this.compile(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      this.active = false;
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      this.active = false;
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      this.active = false;
      return;
    }

    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.gl = gl;
    this.tex = tex;
    this.program = prog;
    this.uTime = gl.getUniformLocation(prog, 'u_time');
    this.uDread = gl.getUniformLocation(prog, 'u_dread');
    this.uFlash = gl.getUniformLocation(prog, 'u_flash');
    this.uPhaseTint = gl.getUniformLocation(prog, 'u_phaseTint');
    this.active = true;
  }

  private compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      return null;
    }
    return sh;
  }

  public render(
    sourceCanvas: HTMLCanvasElement,
    width: number,
    height: number,
    timeSec: number,
    dreadNorm: number,
    flash: number,
    phaseIdx: number
  ): void {
    if (!this.active || !this.gl || !this.tex || !this.program) return;
    const gl = this.gl;
    if (this.glCanvas.width !== width || this.glCanvas.height !== height) {
      this.glCanvas.width = width;
      this.glCanvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);

    gl.uniform1f(this.uTime, timeSec);
    gl.uniform1f(this.uDread, dreadNorm);
    gl.uniform1f(this.uFlash, flash);
    gl.uniform1f(this.uPhaseTint, phaseIdx);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
}
