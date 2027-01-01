/** A small WebGL2 renderer made for machines: metal, enamel, planets, and one light with shadows. */
import type { Camera } from './camera';
import { lookAt, multiply, normalize, ortho, type Mat4, type Vec3 } from './math';
import type { MeshData } from './meshes';
import { DEPTH_FRAGMENT, DEPTH_VERTEX, FRAGMENT, VERTEX } from './shaders';

export type Kind = 'metal' | 'ground' | 'dial' | 'planet' | 'stone';
const KINDS: Record<Kind, number> = { metal: 0, ground: 1, dial: 2, planet: 3, stone: 4 };

export interface Material {
  kind: Kind;
  /** Linear RGB. */
  color: Vec3;
  /** Second planet colour; for the ground, the centre and radius of its pool of light. */
  color2?: Vec3;
  rough?: number;
  /** Strength of the lathe marks on flat faces; for planets, 1 means bands instead of land. */
  turned?: number;
  /** Key of a texture given to `setFace`. */
  face?: string;
}

export interface Part {
  mesh: string;
  material: Material;
  model: Mat4;
  /** Light added on top, for picking a part out. */
  glow?: Vec3;
  /** Parts that don't cast shadows, such as the ground. */
  flat?: boolean;
  hidden?: boolean;
}

interface GpuMesh {
  vao: WebGLVertexArrayObject;
  buffers: WebGLBuffer[];
  count: number;
}

const SHADOW_SIZE = 2048;
/** Meshes to keep ready. Trying one tooth count after another makes a new one each time. */
const KEEP = 48;
const NO_GLOW: Vec3 = [0, 0, 0];

export class Renderer {
  private gl: WebGL2RenderingContext;
  private main!: Program;
  private depth!: Program;
  private shadowMap!: WebGLTexture;
  private shadowBuffer!: WebGLFramebuffer;
  private blank!: WebGLTexture;
  private readonly meshes = new Map<string, GpuMesh>();
  private readonly recipes = new Map<string, () => MeshData>();
  private readonly faces = new Map<string, WebGLTexture>();
  private readonly faceSources = new Map<string, HTMLCanvasElement>();
  private readonly lamp = normalize([0.42, 0.3, 1.15]);
  private lost = false;
  /** Called when what's on screen is out of date, so the owner can redraw. */
  onStale: (() => void) | null = null;

  /** Null when the device has no WebGL2. */
  static create(canvas: HTMLCanvasElement): Renderer | null {
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'low-power',
    });
    if (!gl) return null;
    try {
      return new Renderer(canvas, gl);
    } catch {
      return null;
    }
  }

  private constructor(
    readonly canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
  ) {
    this.gl = gl;
    this.init();
    canvas.addEventListener('webglcontextlost', this.handleLost);
    canvas.addEventListener('webglcontextrestored', this.handleRestored);
  }

  private readonly handleLost = (e: Event): void => {
    e.preventDefault();
    this.lost = true;
  };

  private readonly handleRestored = (): void => {
    this.meshes.clear();
    this.faces.clear();
    this.init();
    this.lost = false;
    for (const [key, source] of this.faceSources) this.setFace(key, source);
    this.onStale?.();
  };

  private init(): void {
    const gl = this.gl;
    this.main = new Program(gl, VERTEX, FRAGMENT);
    this.depth = new Program(gl, DEPTH_VERTEX, DEPTH_FRAGMENT);

    this.shadowMap = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowBuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowMap, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.blank = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.blank);
    const white = new Uint8Array([255, 255, 255, 255]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, white);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
  }

  /** Registers how to build a mesh. It is only built when something first draws it. */
  define(key: string, build: () => MeshData): string {
    if (!this.recipes.has(key)) this.recipes.set(key, build);
    return key;
  }

  /** Uploads a square canvas as a dial face. */
  setFace(key: string, source: HTMLCanvasElement): void {
    const gl = this.gl;
    this.faceSources.set(key, source);
    const old = this.faces.get(key);
    const texture = old ?? gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.faces.set(key, texture);
  }

  hasFace(key: string): boolean {
    return this.faceSources.has(key);
  }

  private mesh(key: string): GpuMesh | null {
    const ready = this.meshes.get(key);
    if (ready) return ready;
    const recipe = this.recipes.get(key);
    if (!recipe) return null;
    const gl = this.gl;
    const data = recipe();
    const vao = gl.createVertexArray();
    const vertices = gl.createBuffer();
    const indices = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const made = { vao, buffers: [vertices, indices], count: data.indices.length };
    this.meshes.set(key, made);
    return made;
  }

  /** Matches the canvas to its size on screen. Returns true when it changed. */
  resize(): boolean {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * ratio));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * ratio));
    if (this.canvas.width === w && this.canvas.height === h) return false;
    this.canvas.width = w;
    this.canvas.height = h;
    return true;
  }

  /** Draws one frame. `focus` is the centre and radius of everything that should cast shadows. */
  draw(parts: readonly Part[], camera: Camera, focus: { at: Vec3; radius: number }): void {
    if (this.lost) return;
    const gl = this.gl;
    const { at, radius } = focus;
    const far = radius * 4;
    const lampAt: Vec3 = [
      at[0] + this.lamp[0] * radius * 2,
      at[1] + this.lamp[1] * radius * 2,
      at[2] + this.lamp[2] * radius * 2,
    ];
    const light = multiply(ortho(radius, 0.1, far), lookAt(lampAt, at, [0, 1, 0]));

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowBuffer);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    this.depth.use();
    gl.uniformMatrix4fv(this.depth.at('uCamera'), false, light);
    for (const p of parts) {
      if (p.flat || p.hidden) continue;
      const mesh = this.mesh(p.mesh);
      if (!mesh) continue;
      gl.uniformMatrix4fv(this.depth.at('uModel'), false, p.model);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.enable(gl.CULL_FACE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(BACKDROP[0], BACKDROP[1], BACKDROP[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const m = this.main;
    m.use();
    gl.uniformMatrix4fv(m.at('uCamera'), false, camera.matrix());
    gl.uniformMatrix4fv(m.at('uLight'), false, light);
    gl.uniform3fv(m.at('uEye'), camera.eye);
    gl.uniform3fv(m.at('uSun'), this.lamp);
    gl.uniform3f(m.at('uRoom'), at[0], at[1], radius);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
    gl.uniform1i(m.at('uShadow'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.uniform1i(m.at('uFace'), 1);
    for (const p of parts) {
      if (p.hidden) continue;
      const mesh = this.mesh(p.mesh);
      if (!mesh) continue;
      const mat = p.material;
      gl.bindTexture(gl.TEXTURE_2D, (mat.face && this.faces.get(mat.face)) || this.blank);
      gl.uniformMatrix4fv(m.at('uModel'), false, p.model);
      gl.uniform1i(m.at('uKind'), KINDS[mat.kind]);
      gl.uniform3fv(m.at('uColor'), mat.color);
      gl.uniform3fv(m.at('uColor2'), mat.color2 ?? mat.color);
      gl.uniform1f(m.at('uRough'), mat.rough ?? 0.3);
      gl.uniform1f(m.at('uTurned'), mat.turned ?? 0);
      gl.uniform3fv(m.at('uGlow'), mat.kind === 'ground' ? BACKDROP : (p.glow ?? NO_GLOW));
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    }
    gl.bindVertexArray(null);
    if (this.meshes.size > KEEP) this.forgetUnused(parts);
  }

  /** Frees the meshes that nothing in `parts` needs. They're built again if something does. */
  private forgetUnused(parts: readonly Part[]): void {
    const used = new Set(parts.map((p) => p.mesh));
    for (const [key, mesh] of this.meshes) {
      if (used.has(key)) continue;
      this.gl.deleteVertexArray(mesh.vao);
      for (const b of mesh.buffers) this.gl.deleteBuffer(b);
      this.meshes.delete(key);
    }
  }

  dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.handleLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleRestored);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

/** The page's background colour, so that the bench melts into it. Already in sRGB. */
const BACKDROP: Vec3 = [15 / 255, 26 / 255, 28 / 255];

class Program {
  private readonly program: WebGLProgram;
  private readonly locations = new Map<string, WebGLUniformLocation | null>();

  constructor(
    private readonly gl: WebGL2RenderingContext,
    vertex: string,
    fragment: string,
  ) {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getShaderInfoLog(shader) ?? 'shader failed to compile');
      }
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'program failed to link');
    }
    this.program = program;
  }

  use(): void {
    this.gl.useProgram(this.program);
  }

  at(name: string): WebGLUniformLocation | null {
    let l = this.locations.get(name);
    if (l === undefined) {
      l = this.gl.getUniformLocation(this.program, name);
      this.locations.set(name, l);
    }
    return l;
  }
}
