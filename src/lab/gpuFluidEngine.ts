/**
 * Dual-backend real-time Navier-Stokes fluid & live video compositor.
 * - Primary backend: WebGPU (WGSL + zero-copy importExternalTexture + rgba16float fluid grid)
 * - Automatic fallback: WebGL2 (GLSL 300 es + EXT_color_buffer_float Navier-Stokes, or analytic fluid shader if float FBOs unavailable)
 */

export type GpuBackendKind = 'webgpu' | 'webgl2-fluid' | 'webgl2-ripple' | 'canvas2d';
export type FluidIntensity = 'off' | 'subtle' | 'intense';
export type GpuStageMode = 'fluid-refract' | 'fluid-brush';

export interface GpuEngineOptions {
  mode: GpuStageMode;
  fluidIntensity: FluidIntensity;
  opticalGrain: boolean;
  chromaticStrength: number;
  ambientPulse: boolean;
  brushPersist: boolean;
  splitWipe?: number | null; // 0..1 when classic A/B wipe is active
}

export interface GpuEngineStatus {
  backend: GpuBackendKind;
  fps: number;
  simResolution: string;
}

export interface GpuFluidController {
  updateOptions: (partial: Partial<GpuEngineOptions>) => void;
  setVideos: (primary: HTMLVideoElement | null, secondary?: HTMLVideoElement | null) => void;
  splash: (nx: number, ny: number, dx: number, dy: number, radius?: number) => void;
  clearDye: () => void;
  /** Pause/resume the render loop (e.g. when the canvas scrolls off screen). */
  setActive: (active: boolean) => void;
  destroy: () => void;
}

// Minimal local WebGPU type subset so strict TS compiles cleanly without @webgpu/types
interface WgpuAdapter {
  requestDevice(): Promise<WgpuDevice>;
}
interface WgpuCanvasContext {
  configure(config: { device: WgpuDevice; format: string; alphaMode?: string }): void;
  getCurrentTexture(): WgpuTexture;
}
interface WgpuTexture {
  createView(): WgpuTextureView;
  destroy(): void;
}
interface WgpuTextureView {}
interface WgpuExternalTexture {}
interface WgpuBuffer {
  destroy(): void;
}
interface WgpuSampler {}
interface WgpuShaderModule {}
interface WgpuBindGroup {}
interface WgpuBindGroupLayout {}
interface WgpuPipelineLayout {}
interface WgpuRenderPipeline {
  getBindGroupLayout(index: number): WgpuBindGroupLayout;
}
interface WgpuRenderPassEncoder {
  setPipeline(pipeline: WgpuRenderPipeline): void;
  setBindGroup(index: number, bindGroup: WgpuBindGroup): void;
  draw(vertexCount: number): void;
  end(): void;
}
interface WgpuCommandEncoder {
  beginRenderPass(desc: {
    colorAttachments: Array<{
      view: WgpuTextureView;
      loadOp: 'clear' | 'load';
      storeOp: 'store';
      clearValue?: { r: number; g: number; b: number; a: number };
    }>;
  }): WgpuRenderPassEncoder;
  finish(): unknown;
}
interface WgpuDevice {
  queue: {
    writeBuffer(buffer: WgpuBuffer, offset: number, data: ArrayBufferView): void;
    submit(commands: unknown[]): void;
  };
  createShaderModule(desc: { code: string }): WgpuShaderModule;
  createTexture(desc: {
    size: [number, number];
    format: string;
    usage: number;
  }): WgpuTexture;
  createBuffer(desc: { size: number; usage: number }): WgpuBuffer;
  createSampler(desc: {
    magFilter: 'linear' | 'nearest';
    minFilter: 'linear' | 'nearest';
    addressModeU: 'clamp-to-edge';
    addressModeV: 'clamp-to-edge';
  }): WgpuSampler;
  createBindGroupLayout(desc: { entries: Array<Record<string, unknown>> }): WgpuBindGroupLayout;
  createPipelineLayout(desc: { bindGroupLayouts: WgpuBindGroupLayout[] }): WgpuPipelineLayout;
  createRenderPipeline(desc: Record<string, unknown>): WgpuRenderPipeline;
  createBindGroup(desc: {
    layout: WgpuBindGroupLayout;
    entries: Array<{ binding: number; resource: unknown }>;
  }): WgpuBindGroup;
  createCommandEncoder(): WgpuCommandEncoder;
  importExternalTexture(desc: { source: HTMLVideoElement }): WgpuExternalTexture;
  pushErrorScope(filter: 'validation' | 'out-of-memory' | 'internal'): void;
  popErrorScope(): Promise<{ message: string } | null>;
  destroy(): void;
}
interface NavigatorWithGpu extends Navigator {
  gpu?: {
    requestAdapter(options?: { powerPreference?: 'high-performance' | 'low-power' }): Promise<WgpuAdapter | null>;
    getPreferredCanvasFormat(): string;
  };
}

interface SplatImpulse {
  x: number;
  y: number;
  dx: number;
  dy: number;
  radius: number;
}

const FULLSCREEN_VERT_WGSL = /* wgsl */ `
struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VSOut {
  var positions = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  let p = positions[vid];
  var out: VSOut;
  out.pos = vec4<f32>(p, 0.0, 1.0);
  // Flip Y so uv(0,0) matches top-left of DOM / video textures
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}
`;

const SIM_SHADERS_WGSL = /* wgsl */ `
${FULLSCREEN_VERT_WGSL}

struct SimUniforms {
  texel: vec2<f32>,
  dt: f32,
  dissipation: f32,
  point: vec2<f32>,
  force: vec2<f32>,
  radius: f32,
  aspect: f32,
  curlStrength: f32,
  modeFlag: f32,
};

@group(0) @binding(0) var<uniform> u: SimUniforms;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var texA: texture_2d<f32>;
@group(0) @binding(3) var texB: texture_2d<f32>;

@fragment
fn fs_splat(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let base = textureSample(texA, samp, uv);
  var d = uv - u.point;
  d.x *= u.aspect;
  let falloff = exp(-dot(d, d) / max(u.radius, 0.0002));
  if (u.modeFlag > 0.5) {
    // Dye / fluid reveal mask splat
    let added = clamp(falloff * 1.15, 0.0, 1.0);
    let nextR = clamp(base.r + added * (1.0 - base.r * 0.35), 0.0, 1.0);
    let nextG = clamp(base.g + added * length(u.force) * 0.08, 0.0, 1.0);
    return vec4<f32>(nextR, nextG, base.b, 1.0);
  }
  let vel = base.xy + u.force * falloff;
  return vec4<f32>(clamp(vel, vec2<f32>(-18.0), vec2<f32>(18.0)), 0.0, 1.0);
}

@fragment
fn fs_advect(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let vel = textureSample(texA, samp, uv).xy;
  let prevUv = clamp(uv - vel * u.dt * u.texel * 28.0, vec2<f32>(0.002), vec2<f32>(0.998));
  let sampled = textureSample(texB, samp, prevUv);
  return sampled * u.dissipation;
}

@fragment
fn fs_divergence(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let l = textureSample(texA, samp, uv - vec2<f32>(u.texel.x, 0.0)).x;
  let r = textureSample(texA, samp, uv + vec2<f32>(u.texel.x, 0.0)).x;
  let t = textureSample(texA, samp, uv - vec2<f32>(0.0, u.texel.y)).y;
  let b = textureSample(texA, samp, uv + vec2<f32>(0.0, u.texel.y)).y;
  let div = 0.5 * ((r - l) + (b - t));
  return vec4<f32>(div, 0.0, 0.0, 1.0);
}

@fragment
fn fs_jacobi(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let l = textureSample(texA, samp, uv - vec2<f32>(u.texel.x, 0.0)).x;
  let r = textureSample(texA, samp, uv + vec2<f32>(u.texel.x, 0.0)).x;
  let t = textureSample(texA, samp, uv - vec2<f32>(0.0, u.texel.y)).x;
  let b = textureSample(texA, samp, uv + vec2<f32>(0.0, u.texel.y)).x;
  let div = textureSample(texB, samp, uv).x;
  let p = (l + r + t + b - div) * 0.25;
  return vec4<f32>(p, 0.0, 0.0, 1.0);
}

@fragment
fn fs_grad_sub(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let l = textureSample(texB, samp, uv - vec2<f32>(u.texel.x, 0.0)).x;
  let r = textureSample(texB, samp, uv + vec2<f32>(u.texel.x, 0.0)).x;
  let t = textureSample(texB, samp, uv - vec2<f32>(0.0, u.texel.y)).x;
  let b = textureSample(texB, samp, uv + vec2<f32>(0.0, u.texel.y)).x;
  var vel = textureSample(texA, samp, uv).xy;
  vel -= vec2<f32>(r - l, b - t) * 0.5;
  // Subtle curl boost for liquid swirl
  let curl = (b - t) - (r - l);
  vel += vec2<f32>(curl, -curl) * u.curlStrength * u.dt;
  return vec4<f32>(vel, 0.0, 1.0);
}
`;

const DISPLAY_SINGLE_WGSL = /* wgsl */ `
${FULLSCREEN_VERT_WGSL}

struct DisplayUniforms {
  time: f32,
  warpStrength: f32,
  chromaStrength: f32,
  grainStrength: f32,
  videoAspect: f32,
  canvasAspect: f32,
  splitWipe: f32,
  modeBrush: f32,
};

@group(0) @binding(0) var<uniform> d: DisplayUniforms;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var velTex: texture_2d<f32>;
@group(0) @binding(3) var dyeTex: texture_2d<f32>;
@group(0) @binding(4) var videoPrimary: texture_external;

fn coverUv(uv: vec2<f32>, vAsp: f32, cAsp: f32) -> vec2<f32> {
  var out = uv;
  if (cAsp > vAsp) {
    let scale = vAsp / cAsp;
    out.y = (uv.y - 0.5) * scale + 0.5;
  } else {
    let scale = cAsp / vAsp;
    out.x = (uv.x - 0.5) * scale + 0.5;
  }
  return clamp(out, vec2<f32>(0.001), vec2<f32>(0.999));
}

fn hash12(p: vec2<f32>) -> f32 {
  var p3 = fract(vec3<f32>(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

@fragment
fn fs_display(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let vel = textureSample(velTex, samp, uv).xy;
  let dye = textureSample(dyeTex, samp, uv).rg;
  let baseUv = coverUv(uv, d.videoAspect, d.canvasAspect);
  // Cap refraction so strong fluid reads as glass, not a smear across the frame
  let rawDisp = vel * d.warpStrength;
  let disp = rawDisp * min(1.0, 0.04 / max(length(rawDisp), 0.00001));
  let speed = clamp(length(vel) * 0.22, 0.0, 1.0);
  let rawChroma = (disp * 0.45 + vec2<f32>(0.0022, 0.0) * (speed + dye.r * 0.4)) * d.chromaStrength;
  let chroma = rawChroma * min(1.0, 0.006 / max(length(rawChroma), 0.00001));

  let uvR = clamp(baseUv + disp + chroma, vec2<f32>(0.001), vec2<f32>(0.999));
  let uvG = clamp(baseUv + disp, vec2<f32>(0.001), vec2<f32>(0.999));
  let uvB = clamp(baseUv + disp - chroma, vec2<f32>(0.001), vec2<f32>(0.999));

  let r = textureSampleBaseClampToEdge(videoPrimary, samp, uvR).r;
  let g = textureSampleBaseClampToEdge(videoPrimary, samp, uvG).g;
  let b = textureSampleBaseClampToEdge(videoPrimary, samp, uvB).b;
  var col = vec3<f32>(r, g, b);

  // Subtle specular caustic glint along high-velocity fluid ridges
  let vx = textureSample(velTex, samp, uv + vec2<f32>(0.006, 0.0)).xy - vel;
  let vy = textureSample(velTex, samp, uv + vec2<f32>(0.0, 0.006)).xy - vel;
  let n = normalize(vec3<f32>(-(vx.x + vy.x) * 4.5, -(vx.y + vy.y) * 4.5, 1.0));
  let spec = pow(max(dot(n, normalize(vec3<f32>(0.35, -0.45, 0.82))), 0.0), 18.0) * speed * d.warpStrength * 26.0;
  col += vec3<f32>(0.96, 0.94, 0.90) * clamp(spec, 0.0, 0.22);

  // Subtle 35mm cinema grain + optical vignette
  if (d.grainStrength > 0.001) {
    let grain = (hash12(uv * 1100.0 + vec2<f32>(d.time * 47.0, d.time * 31.0)) - 0.5) * d.grainStrength;
    col += vec3<f32>(grain);
  }
  let vig = 1.0 - dot((uv - 0.5) * 1.15, (uv - 0.5) * 1.15) * 0.22;
  col *= clamp(vig, 0.72, 1.0);

  return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`;

const DISPLAY_DUAL_WGSL = /* wgsl */ `
${FULLSCREEN_VERT_WGSL}

struct DisplayUniforms {
  time: f32,
  warpStrength: f32,
  chromaStrength: f32,
  grainStrength: f32,
  videoAspect: f32,
  canvasAspect: f32,
  splitWipe: f32,
  modeBrush: f32,
};

@group(0) @binding(0) var<uniform> d: DisplayUniforms;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var velTex: texture_2d<f32>;
@group(0) @binding(3) var dyeTex: texture_2d<f32>;
@group(0) @binding(4) var videoPrimary: texture_external;
@group(0) @binding(5) var videoSecondary: texture_external;

fn coverUv(uv: vec2<f32>, vAsp: f32, cAsp: f32) -> vec2<f32> {
  var out = uv;
  if (cAsp > vAsp) {
    let scale = vAsp / cAsp;
    out.y = (uv.y - 0.5) * scale + 0.5;
  } else {
    let scale = cAsp / vAsp;
    out.x = (uv.x - 0.5) * scale + 0.5;
  }
  return clamp(out, vec2<f32>(0.001), vec2<f32>(0.999));
}

fn hash12(p: vec2<f32>) -> f32 {
  var p3 = fract(vec3<f32>(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

@fragment
fn fs_display_dual(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
  let vel = textureSample(velTex, samp, uv).xy;
  let dye = textureSample(dyeTex, samp, uv).r;
  let baseUv = coverUv(uv, d.videoAspect, d.canvasAspect);
  // Cap refraction so strong fluid reads as glass, not a smear across the frame
  let rawDisp = vel * d.warpStrength;
  let disp = rawDisp * min(1.0, 0.04 / max(length(rawDisp), 0.00001));

  let uvFinal = clamp(baseUv + disp * 0.85, vec2<f32>(0.001), vec2<f32>(0.999));
  let uvClay = clamp(baseUv + disp * 0.35, vec2<f32>(0.001), vec2<f32>(0.999));

  let colFinal = textureSampleBaseClampToEdge(videoPrimary, samp, uvFinal).rgb;
  let colClay = textureSampleBaseClampToEdge(videoSecondary, samp, uvClay).rgb;

  var mask = smoothstep(0.14, 0.56, dye);
  if (d.splitWipe >= 0.0) {
    mask = 1.0 - smoothstep(d.splitWipe - 0.003, d.splitWipe + 0.003, uv.x);
  }

  // Fluid edge meniscus highlights where Final melts into Clay
  let edge = smoothstep(0.10, 0.34, dye) * (1.0 - smoothstep(0.36, 0.62, dye));
  var col = mix(colFinal, colClay, mask);
  if (d.splitWipe < 0.0) {
    col += vec3<f32>(0.98, 0.86, 0.68) * edge * 0.32 * max(d.chromaStrength, 0.35);
  } else {
    let line = 1.0 - smoothstep(0.0, 0.0025, abs(uv.x - d.splitWipe));
    col = mix(col, vec3<f32>(0.98, 0.98, 0.96), line);
  }

  if (d.grainStrength > 0.001) {
    let grain = (hash12(uv * 1100.0 + vec2<f32>(d.time * 41.0, d.time * 29.0)) - 0.5) * d.grainStrength;
    col += vec3<f32>(grain);
  }
  return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`;

// GLSL 300 es Shaders for WebGL2 Backend
const VERT_GL2 = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
  vec2 p = pos[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const FRAG_SPLAT_GL2 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTexA;
uniform vec2 uPoint;
uniform vec2 uForce;
uniform float uRadius;
uniform float uAspect;
uniform float uModeDye;
void main() {
  vec4 base = texture(uTexA, vUv);
  vec2 d = vUv - uPoint;
  d.x *= uAspect;
  float falloff = exp(-dot(d, d) / max(uRadius, 0.0002));
  if (uModeDye > 0.5) {
    float added = clamp(falloff * 1.15, 0.0, 1.0);
    float nextR = clamp(base.r + added * (1.0 - base.r * 0.35), 0.0, 1.0);
    fragColor = vec4(nextR, base.g, 0.0, 1.0);
    return;
  }
  vec2 vel = clamp(base.xy + uForce * falloff, vec2(-18.0), vec2(18.0));
  fragColor = vec4(vel, 0.0, 1.0);
}
`;

const FRAG_ADVECT_GL2 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uDt;
uniform float uDissipation;
void main() {
  vec2 vel = texture(uVelocity, vUv).xy;
  vec2 prevUv = clamp(vUv - vel * uDt * uTexel * 28.0, vec2(0.002), vec2(0.998));
  fragColor = texture(uSource, prevUv) * uDissipation;
}
`;

const FRAG_DIV_GL2 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVelocity;
uniform vec2 uTexel;
void main() {
  float l = texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).x;
  float r = texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uVelocity, vUv - vec2(0.0, uTexel.y)).y;
  float t = texture(uVelocity, vUv + vec2(0.0, uTexel.y)).y;
  fragColor = vec4(0.5 * ((r - l) + (t - b)), 0.0, 0.0, 1.0);
}
`;

const FRAG_JACOBI_GL2 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
uniform vec2 uTexel;
void main() {
  float l = texture(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
  float r = texture(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uPressure, vUv - vec2(0.0, uTexel.y)).x;
  float t = texture(uPressure, vUv + vec2(0.0, uTexel.y)).x;
  float div = texture(uDivergence, vUv).x;
  fragColor = vec4((l + r + b + t - div) * 0.25, 0.0, 0.0, 1.0);
}
`;

const FRAG_GRAD_GL2 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVelocity;
uniform sampler2D uPressure;
uniform vec2 uTexel;
uniform float uDt;
uniform float uCurlStrength;
void main() {
  float l = texture(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
  float r = texture(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uPressure, vUv - vec2(0.0, uTexel.y)).x;
  float t = texture(uPressure, vUv + vec2(0.0, uTexel.y)).x;
  vec2 vel = texture(uVelocity, vUv).xy - 0.5 * vec2(r - l, t - b);
  float curl = (t - b) - (r - l);
  vel += vec2(curl, -curl) * uCurlStrength * uDt;
  fragColor = vec4(vel, 0.0, 1.0);
}
`;

const FRAG_DISPLAY_GL2 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVel;
uniform sampler2D uDye;
uniform sampler2D uVideoA;
uniform sampler2D uVideoB;
uniform float uTime;
uniform float uWarp;
uniform float uChroma;
uniform float uGrain;
uniform float uVideoAspect;
uniform float uCanvasAspect;
uniform float uHasDual;
uniform float uSplitWipe;

vec2 coverUv(vec2 uv, float vAsp, float cAsp) {
  vec2 outUv = uv;
  if (cAsp > vAsp) {
    float scale = vAsp / cAsp;
    outUv.y = (uv.y - 0.5) * scale + 0.5;
  } else {
    float scale = cAsp / vAsp;
    outUv.x = (uv.x - 0.5) * scale + 0.5;
  }
  return clamp(outUv, vec2(0.001), vec2(0.999));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uvTop = vec2(vUv.x, 1.0 - vUv.y);
  vec2 vel = texture(uVel, vUv).xy;
  vec2 dye = texture(uDye, vUv).rg;
  vec2 baseUv = coverUv(uvTop, uVideoAspect, uCanvasAspect);
  vec2 rawDisp = vec2(vel.x, -vel.y) * uWarp;
  vec2 disp = rawDisp * min(1.0, 0.04 / max(length(rawDisp), 0.00001));

  if (uHasDual > 0.5) {
    vec3 colFinal = texture(uVideoA, clamp(baseUv + disp * 0.85, vec2(0.001), vec2(0.999))).rgb;
    vec3 colClay = texture(uVideoB, clamp(baseUv + disp * 0.35, vec2(0.001), vec2(0.999))).rgb;
    float mask = smoothstep(0.14, 0.56, dye.r);
    if (uSplitWipe >= 0.0) {
      mask = 1.0 - smoothstep(uSplitWipe - 0.003, uSplitWipe + 0.003, uvTop.x);
    }
    float edge = smoothstep(0.10, 0.34, dye.r) * (1.0 - smoothstep(0.36, 0.62, dye.r));
    vec3 col = mix(colFinal, colClay, mask);
    if (uSplitWipe < 0.0) {
      col += vec3(0.98, 0.86, 0.68) * edge * 0.32 * max(uChroma, 0.35);
    } else {
      float line = 1.0 - smoothstep(0.0, 0.0025, abs(uvTop.x - uSplitWipe));
      col = mix(col, vec3(0.98, 0.98, 0.96), line);
    }
    if (uGrain > 0.001) {
      col += vec3((hash12(uvTop * 1100.0 + vec2(uTime * 41.0, uTime * 29.0)) - 0.5) * uGrain);
    }
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    return;
  }

  float speed = clamp(length(vel) * 0.22, 0.0, 1.0);
  vec2 rawChroma = (disp * 0.45 + vec2(0.0022, 0.0) * (speed + dye.r * 0.4)) * uChroma;
  vec2 chroma = rawChroma * min(1.0, 0.006 / max(length(rawChroma), 0.00001));
  float r = texture(uVideoA, clamp(baseUv + disp + chroma, vec2(0.001), vec2(0.999))).r;
  float g = texture(uVideoA, clamp(baseUv + disp, vec2(0.001), vec2(0.999))).g;
  float b = texture(uVideoA, clamp(baseUv + disp - chroma, vec2(0.001), vec2(0.999))).b;
  vec3 col = vec3(r, g, b);

  vec2 vx = texture(uVel, vUv + vec2(0.006, 0.0)).xy - vel;
  vec2 vy = texture(uVel, vUv + vec2(0.0, 0.006)).xy - vel;
  vec3 n = normalize(vec3(-(vx.x + vy.x) * 4.5, -(vx.y + vy.y) * 4.5, 1.0));
  float spec = pow(max(dot(n, normalize(vec3(0.35, -0.45, 0.82))), 0.0), 18.0) * speed * uWarp * 26.0;
  col += vec3(0.96, 0.94, 0.90) * clamp(spec, 0.0, 0.22);

  if (uGrain > 0.001) {
    col += vec3((hash12(uvTop * 1100.0 + vec2(uTime * 47.0, uTime * 31.0)) - 0.5) * uGrain);
  }
  float vig = 1.0 - dot((uvTop - 0.5) * 1.15, (uvTop - 0.5) * 1.15) * 0.22;
  col *= clamp(vig, 0.72, 1.0);
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// Analytic WebGL2 fallback when float FBOs are unsupported (software/headless GPU)
const FRAG_RIPPLE_GL2 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVideoA;
uniform sampler2D uVideoB;
uniform vec4 uTrails[16]; // xy = pos (top-left uv), z = strength, w = age
uniform float uTime;
uniform float uWarp;
uniform float uChroma;
uniform float uGrain;
uniform float uVideoAspect;
uniform float uCanvasAspect;
uniform float uHasDual;
uniform float uSplitWipe;

vec2 coverUv(vec2 uv, float vAsp, float cAsp) {
  vec2 outUv = uv;
  if (cAsp > vAsp) {
    float scale = vAsp / cAsp;
    outUv.y = (uv.y - 0.5) * scale + 0.5;
  } else {
    float scale = cAsp / vAsp;
    outUv.x = (uv.x - 0.5) * scale + 0.5;
  }
  return clamp(outUv, vec2(0.001), vec2(0.999));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uvTop = vec2(vUv.x, 1.0 - vUv.y);
  vec2 baseUv = coverUv(uvTop, uVideoAspect, uCanvasAspect);
  vec2 disp = vec2(0.0);
  float mask = 0.0;

  for (int i = 0; i < 16; i++) {
    vec4 t = uTrails[i];
    if (t.z > 0.005) {
      vec2 d = uvTop - t.xy;
      d.x *= uCanvasAspect;
      float dist = length(d);
      float wave = sin(dist * 24.0 - t.w * 7.0) * exp(-dist * 5.2) * t.z;
      disp += normalize(d + vec2(0.0001)) * wave * uWarp * 4.5;
      mask = max(mask, exp(-dist * dist * 16.0) * t.z);
    }
  }

  if (uHasDual > 0.5) {
    vec3 colA = texture(uVideoA, clamp(baseUv + disp, vec2(0.001), vec2(0.999))).rgb;
    vec3 colB = texture(uVideoB, clamp(baseUv + disp * 0.4, vec2(0.001), vec2(0.999))).rgb;
    float m = smoothstep(0.15, 0.55, mask);
    if (uSplitWipe >= 0.0) {
      m = 1.0 - smoothstep(uSplitWipe - 0.003, uSplitWipe + 0.003, uvTop.x);
    }
    vec3 col = mix(colA, colB, m);
    if (uGrain > 0.001) {
      col += vec3((hash12(uvTop * 1100.0 + vec2(uTime * 37.0, uTime * 23.0)) - 0.5) * uGrain);
    }
    fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    return;
  }

  vec2 ch = disp * 0.65 * uChroma;
  float r = texture(uVideoA, clamp(baseUv + disp + ch, vec2(0.001), vec2(0.999))).r;
  float g = texture(uVideoA, clamp(baseUv + disp, vec2(0.001), vec2(0.999))).g;
  float b = texture(uVideoA, clamp(baseUv + disp - ch, vec2(0.001), vec2(0.999))).b;
  vec3 col = vec3(r, g, b);
  if (uGrain > 0.001) {
    col += vec3((hash12(uvTop * 1100.0 + vec2(uTime * 37.0, uTime * 23.0)) - 0.5) * uGrain);
  }
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compileGlProgram(
  gl: WebGL2RenderingContext,
  vsSource: string,
  fsSource: string,
): WebGLProgram | null {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  if (!vs || !fs) return null;
  gl.shaderSource(vs, vsSource);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.shaderSource(fs, fsSource);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function getWarpAmount(intensity: FluidIntensity, mode: GpuStageMode): number {
  if (intensity === 'off') return 0;
  if (mode === 'fluid-brush') return intensity === 'intense' ? 0.011 : 0.005;
  return intensity === 'intense' ? 0.018 : 0.0075;
}

export function createGpuFluidEngine(
  canvas: HTMLCanvasElement,
  initialOptions: GpuEngineOptions,
  onStatus?: (status: GpuEngineStatus) => void,
): GpuFluidController {
  let opts: GpuEngineOptions = { ...initialOptions };
  let primaryVideo: HTMLVideoElement | null = null;
  let secondaryVideo: HTMLVideoElement | null = null;
  let destroyed = false;
  let rafId = 0;
  // Off-screen canvases stop their loop entirely so mobile scroll keeps the GPU to itself
  let active = true;
  let loop: FrameRequestCallback | null = null;
  const schedule = (fn: FrameRequestCallback) => {
    loop = fn;
    if (active && !destroyed) rafId = requestAnimationFrame(fn);
  };
  let activeCleanup: (() => void) | null = null;
  let clearDyeRequested = false;

  const queue: SplatImpulse[] = [];
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const simSize = isMobile ? 128 : 224;

  // Pointer & touch tracking
  let lastPtr: { x: number; y: number } | null = null;
  let lastInteractionAt = performance.now();

  const pushPointer = (clientX: number, clientY: number, boost = 1) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const ny = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    const dx = lastPtr ? (nx - lastPtr.x) * 26 * boost : 0.6 * boost;
    const dy = lastPtr ? (ny - lastPtr.y) * 26 * boost : -0.6 * boost;
    lastPtr = { x: nx, y: ny };
    lastInteractionAt = performance.now();
    if (opts.fluidIntensity !== 'off' || opts.mode === 'fluid-brush') {
      const mult = opts.fluidIntensity === 'intense' ? 1.45 : 1.0;
      queue.push({
        x: nx,
        y: ny,
        dx: Math.max(-14, Math.min(14, dx * mult)),
        dy: Math.max(-14, Math.min(14, dy * mult)),
        radius: opts.mode === 'fluid-brush' ? 0.0095 : 0.0055,
      });
      if (queue.length > 10) queue.shift();
    }
  };

  const onPointerMove = (e: PointerEvent) => pushPointer(e.clientX, e.clientY, 1);
  const onPointerDown = (e: PointerEvent) => {
    lastPtr = null;
    pushPointer(e.clientX, e.clientY, 1.9);
  };
  const onPointerLeave = () => {
    lastPtr = null;
  };

  canvas.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('pointerdown', onPointerDown, { passive: true });
  canvas.addEventListener('pointerleave', onPointerLeave, { passive: true });

  // Resize observer keeps crisp DPR capped at 1.5 for 60fps fluid speed
  const syncCanvasSize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(2, Math.floor(rect.width * dpr));
    const h = Math.max(2, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };
  syncCanvasSize();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncCanvasSize) : null;
  ro?.observe(canvas);

  // FPS reporter
  let frames = 0;
  let lastFpsAt = performance.now();
  const reportFps = (backend: GpuBackendKind, resLabel: string) => {
    frames += 1;
    const now = performance.now();
    if (now - lastFpsAt >= 650) {
      const fps = Math.round((frames * 1000) / (now - lastFpsAt));
      frames = 0;
      lastFpsAt = now;
      onStatus?.({ backend, fps: Math.min(120, fps), simResolution: resLabel });
    }
  };

  const maybeInjectAmbient = (timeSec: number) => {
    if (reducedMotion || !opts.ambientPulse) return;
    if (opts.fluidIntensity === 'off' && opts.mode !== 'fluid-brush') return;
    const idleMs = performance.now() - lastInteractionAt;
    if (idleMs < 1400) return;
    // Gentle organic studio fluid ribbon when idle
    const cx = 0.5 + Math.sin(timeSec * 0.65) * 0.28;
    const cy = 0.5 + Math.cos(timeSec * 0.92) * 0.22;
    const dx = Math.cos(timeSec * 0.65) * (opts.fluidIntensity === 'intense' ? 4.2 : 2.1);
    const dy = -Math.sin(timeSec * 0.92) * (opts.fluidIntensity === 'intense' ? 4.2 : 2.1);
    queue.push({
      x: cx,
      y: cy,
      dx,
      dy,
      radius: opts.mode === 'fluid-brush' ? 0.008 : 0.005,
    });
  };

  // --- BACKEND 1: WEBGPU (WGSL) ---
  async function tryInitWebGPU(): Promise<boolean> {
    const nav = navigator as NavigatorWithGpu;
    if (!nav.gpu) return false;
    try {
      const adapter = await nav.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter || destroyed) return false;
      const device = await adapter.requestDevice();
      if (destroyed) {
        device.destroy();
        return false;
      }
      const ctx = canvas.getContext('webgpu') as unknown as WgpuCanvasContext | null;
      if (!ctx) {
        device.destroy();
        return false;
      }
      const format = nav.gpu.getPreferredCanvasFormat();
      ctx.configure({ device, format, alphaMode: 'opaque' });

      device.pushErrorScope('validation');

      const simMod = device.createShaderModule({ code: SIM_SHADERS_WGSL });
      const dispSingleMod = device.createShaderModule({ code: DISPLAY_SINGLE_WGSL });
      const dispDualMod = device.createShaderModule({ code: DISPLAY_DUAL_WGSL });

      // Explicit layout: with 'auto', entry points that skip texB (splat, divergence)
      // drop binding 3 and every bind group in the frame becomes invalid.
      const FRAGMENT_STAGE = 0x2;
      const simBindLayout = device.createBindGroupLayout({
        entries: [
          { binding: 0, visibility: FRAGMENT_STAGE, buffer: { type: 'uniform' } },
          { binding: 1, visibility: FRAGMENT_STAGE, sampler: { type: 'filtering' } },
          { binding: 2, visibility: FRAGMENT_STAGE, texture: { sampleType: 'float' } },
          { binding: 3, visibility: FRAGMENT_STAGE, texture: { sampleType: 'float' } },
        ],
      });
      const simPipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [simBindLayout] });

      const makeSimPipeline = (entryPoint: string) =>
        device.createRenderPipeline({
          layout: simPipelineLayout,
          vertex: { module: simMod, entryPoint: 'vs_main' },
          fragment: {
            module: simMod,
            entryPoint,
            targets: [{ format: 'rgba16float' }],
          },
          primitive: { topology: 'triangle-list' },
        });

      const splatPipe = makeSimPipeline('fs_splat');
      const advectPipe = makeSimPipeline('fs_advect');
      const divPipe = makeSimPipeline('fs_divergence');
      const jacobiPipe = makeSimPipeline('fs_jacobi');
      const gradPipe = makeSimPipeline('fs_grad_sub');

      const displaySinglePipe = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module: dispSingleMod, entryPoint: 'vs_main' },
        fragment: {
          module: dispSingleMod,
          entryPoint: 'fs_display',
          targets: [{ format }],
        },
        primitive: { topology: 'triangle-list' },
      });

      const displayDualPipe = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module: dispDualMod, entryPoint: 'vs_main' },
        fragment: {
          module: dispDualMod,
          entryPoint: 'fs_display_dual',
          targets: [{ format }],
        },
        primitive: { topology: 'triangle-list' },
      });

      const valErr = await device.popErrorScope();
      if (valErr || destroyed) {
        device.destroy();
        return false;
      }

      const TEX_USAGE = 0x04 | 0x10; // TEXTURE_BINDING | RENDER_ATTACHMENT
      const makeField = () => {
        const tex = device.createTexture({
          size: [simSize, simSize],
          format: 'rgba16float',
          usage: TEX_USAGE,
        });
        return { tex, view: tex.createView() };
      };
      const makePair = () => ({ read: makeField(), write: makeField() });
      const swap = (p: { read: { tex: WgpuTexture; view: WgpuTextureView }; write: { tex: WgpuTexture; view: WgpuTextureView } }) => {
        const tmp = p.read;
        p.read = p.write;
        p.write = tmp;
      };

      const velocity = makePair();
      const dye = makePair();
      const pressure = makePair();
      const divergence = makeField();

      const sampler = device.createSampler({
        magFilter: 'linear',
        minFilter: 'linear',
        addressModeU: 'clamp-to-edge',
        addressModeV: 'clamp-to-edge',
      });

      const BUF_USAGE = 0x40 | 0x08; // UNIFORM | COPY_DST
      const uSplatVel = device.createBuffer({ size: 64, usage: BUF_USAGE });
      const uSplatDye = device.createBuffer({ size: 64, usage: BUF_USAGE });
      const uAdvectVel = device.createBuffer({ size: 64, usage: BUF_USAGE });
      const uAdvectDye = device.createBuffer({ size: 64, usage: BUF_USAGE });
      const uDiv = device.createBuffer({ size: 64, usage: BUF_USAGE });
      const uJacobi = device.createBuffer({ size: 64, usage: BUF_USAGE });
      const uGrad = device.createBuffer({ size: 64, usage: BUF_USAGE });
      const uDisplay = device.createBuffer({ size: 64, usage: BUF_USAGE });

      const simData = new Float32Array(12);
      const dispData = new Float32Array(8);
      const writeSimUniform = (
        buf: WgpuBuffer,
        dt: number,
        dissipation: number,
        px: number,
        py: number,
        fx: number,
        fy: number,
        radius: number,
        aspect: number,
        curl: number,
        modeFlag: number,
      ) => {
        simData[0] = 1 / simSize;
        simData[1] = 1 / simSize;
        simData[2] = dt;
        simData[3] = dissipation;
        simData[4] = px;
        simData[5] = py;
        simData[6] = fx;
        simData[7] = fy;
        simData[8] = radius;
        simData[9] = aspect;
        simData[10] = curl;
        simData[11] = modeFlag;
        device.queue.writeBuffer(buf, 0, simData);
      };

      const runSimPass = (
        encoder: WgpuCommandEncoder,
        pipe: WgpuRenderPipeline,
        buf: WgpuBuffer,
        viewA: WgpuTextureView,
        viewB: WgpuTextureView,
        target: WgpuTextureView,
      ) => {
        const bg = device.createBindGroup({
          layout: simBindLayout,
          entries: [
            { binding: 0, resource: { buffer: buf } },
            { binding: 1, resource: sampler },
            { binding: 2, resource: viewA },
            { binding: 3, resource: viewB },
          ],
        });
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            { view: target, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } },
          ],
        });
        pass.setPipeline(pipe);
        pass.setBindGroup(0, bg);
        pass.draw(3);
        pass.end();
      };

      onStatus?.({ backend: 'webgpu', fps: 60, simResolution: `${simSize}²` });
      let lastTime = performance.now();

      const frame = (now: number) => {
        if (destroyed) return;
        schedule(frame);
        const dt = Math.min(0.033, Math.max(0.008, (now - lastTime) / 1000));
        lastTime = now;
        const timeSec = now / 1000;

        maybeInjectAmbient(timeSec);
        const aspect = canvas.width / Math.max(1, canvas.height);
        const encoder = device.createCommandEncoder();

        if (clearDyeRequested) {
          clearDyeRequested = false;
          const clearPass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view: dye.read.view,
                loadOp: 'clear',
                storeOp: 'store',
                clearValue: { r: 0, g: 0, b: 0, a: 1 },
              },
            ],
          });
          clearPass.end();
        }

        // Process at most 1 splat per frame cleanly (latest aggregated impulse)
        const splat = queue.shift();
        if (splat) {
          writeSimUniform(
            uSplatVel,
            dt,
            1,
            splat.x,
            splat.y,
            splat.dx,
            splat.dy,
            splat.radius,
            aspect,
            0,
            0,
          );
          runSimPass(encoder, splatPipe, uSplatVel, velocity.read.view, dye.read.view, velocity.write.view);
          swap(velocity);

          writeSimUniform(
            uSplatDye,
            dt,
            1,
            splat.x,
            splat.y,
            splat.dx,
            splat.dy,
            splat.radius * (opts.mode === 'fluid-brush' ? 1.55 : 1.0),
            aspect,
            0,
            1,
          );
          runSimPass(encoder, splatPipe, uSplatDye, dye.read.view, velocity.read.view, dye.write.view);
          swap(dye);
        }

        // Navier-Stokes step: Divergence -> Jacobi Pressure -> Gradient Subtract -> Advect Vel & Dye
        writeSimUniform(uDiv, dt, 1, 0, 0, 0, 0, 0.005, aspect, 0, 0);
        // texB is unused here; it must not be the render target (read/write hazard)
        runSimPass(encoder, divPipe, uDiv, velocity.read.view, pressure.read.view, divergence.view);

        writeSimUniform(uJacobi, dt, 1, 0, 0, 0, 0, 0.005, aspect, 0, 0);
        for (let i = 0; i < 12; i++) {
          runSimPass(encoder, jacobiPipe, uJacobi, pressure.read.view, divergence.view, pressure.write.view);
          swap(pressure);
        }

        const curlStr = opts.fluidIntensity === 'intense' ? 14.0 : 7.5;
        writeSimUniform(uGrad, dt, 1, 0, 0, 0, 0, 0.005, aspect, curlStr, 0);
        runSimPass(encoder, gradPipe, uGrad, velocity.read.view, pressure.read.view, velocity.write.view);
        swap(velocity);

        const velDecay = opts.fluidIntensity === 'intense' ? 0.985 : 0.972;
        writeSimUniform(uAdvectVel, dt, velDecay, 0, 0, 0, 0, 0.005, aspect, 0, 0);
        runSimPass(encoder, advectPipe, uAdvectVel, velocity.read.view, velocity.read.view, velocity.write.view);
        swap(velocity);

        const dyeDecay =
          opts.mode === 'fluid-brush' ? (opts.brushPersist ? 0.996 : 0.985) : 0.965;
        writeSimUniform(uAdvectDye, dt, dyeDecay, 0, 0, 0, 0, 0.005, aspect, 0, 0);
        runSimPass(encoder, advectPipe, uAdvectDye, velocity.read.view, dye.read.view, dye.write.view);
        swap(dye);

        // Display composite pass using zero-copy importExternalTexture
        const pReady = primaryVideo && primaryVideo.readyState >= 2 && primaryVideo.videoWidth > 0;
        const sReady =
          opts.mode === 'fluid-brush' &&
          secondaryVideo &&
          secondaryVideo.readyState >= 2 &&
          secondaryVideo.videoWidth > 0;

        const outView = ctx.getCurrentTexture().createView();
        if (pReady && primaryVideo) {
          const vAsp = primaryVideo.videoWidth / Math.max(1, primaryVideo.videoHeight);
          dispData[0] = timeSec;
          dispData[1] = getWarpAmount(opts.fluidIntensity, opts.mode);
          dispData[2] = opts.opticalGrain ? opts.chromaticStrength : 0;
          dispData[3] = opts.opticalGrain ? 0.048 : 0;
          dispData[4] = vAsp;
          dispData[5] = aspect;
          dispData[6] = typeof opts.splitWipe === 'number' ? opts.splitWipe : -1;
          dispData[7] = opts.mode === 'fluid-brush' ? 1 : 0;
          device.queue.writeBuffer(uDisplay, 0, dispData);

          const extPrimary = device.importExternalTexture({ source: primaryVideo });
          const useDual = Boolean(sReady && secondaryVideo);
          const pipe = useDual ? displayDualPipe : displaySinglePipe;
          const entries: Array<{ binding: number; resource: unknown }> = [
            { binding: 0, resource: { buffer: uDisplay } },
            { binding: 1, resource: sampler },
            { binding: 2, resource: velocity.read.view },
            { binding: 3, resource: dye.read.view },
            { binding: 4, resource: extPrimary },
          ];
          if (useDual && secondaryVideo) {
            entries.push({
              binding: 5,
              resource: device.importExternalTexture({ source: secondaryVideo }),
            });
          }
          const bg = device.createBindGroup({
            layout: pipe.getBindGroupLayout(0),
            entries,
          });
          const pass = encoder.beginRenderPass({
            colorAttachments: [
              { view: outView, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } },
            ],
          });
          pass.setPipeline(pipe);
          pass.setBindGroup(0, bg);
          pass.draw(3);
          pass.end();
        } else {
          const clearPass = encoder.beginRenderPass({
            colorAttachments: [
              { view: outView, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0.02, g: 0.02, b: 0.025, a: 1 } },
            ],
          });
          clearPass.end();
        }

        device.queue.submit([encoder.finish()]);
        reportFps('webgpu', `${simSize}²`);
      };

      schedule(frame);
      activeCleanup = () => {
        velocity.read.tex.destroy();
        velocity.write.tex.destroy();
        dye.read.tex.destroy();
        dye.write.tex.destroy();
        pressure.read.tex.destroy();
        pressure.write.tex.destroy();
        divergence.tex.destroy();
        uSplatVel.destroy();
        uSplatDye.destroy();
        uAdvectVel.destroy();
        uAdvectDye.destroy();
        uDiv.destroy();
        uJacobi.destroy();
        uGrad.destroy();
        uDisplay.destroy();
        device.destroy();
      };
      return true;
    } catch {
      return false;
    }
  }

  // --- BACKEND 2: WEBGL2 (Navier-Stokes or Analytic Fluid Ripple Fallback) ---
  function tryInitWebGL2(): boolean {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return false;

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const makeVideoTex = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([8, 8, 10, 255]),
      );
      return t;
    };
    const videoTexA = makeVideoTex();
    const videoTexB = makeVideoTex();

    const uploadVideo = (tex: WebGLTexture | null, vid: HTMLVideoElement | null) => {
      if (!tex || !vid || vid.readyState < 2 || vid.videoWidth <= 0) return false;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, vid);
      return true;
    };

    const hasFloatFbo =
      Boolean(gl.getExtension('EXT_color_buffer_float')) &&
      Boolean(gl.getExtension('OES_texture_float_linear'));

    if (hasFloatFbo) {
      const pSplat = compileGlProgram(gl, VERT_GL2, FRAG_SPLAT_GL2);
      const pAdvect = compileGlProgram(gl, VERT_GL2, FRAG_ADVECT_GL2);
      const pDiv = compileGlProgram(gl, VERT_GL2, FRAG_DIV_GL2);
      const pJacobi = compileGlProgram(gl, VERT_GL2, FRAG_JACOBI_GL2);
      const pGrad = compileGlProgram(gl, VERT_GL2, FRAG_GRAD_GL2);
      const pDisp = compileGlProgram(gl, VERT_GL2, FRAG_DISPLAY_GL2);

      if (pSplat && pAdvect && pDiv && pJacobi && pGrad && pDisp) {
        const makeFbo = () => {
          const tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, simSize, simSize, 0, gl.RGBA, gl.HALF_FLOAT, null);
          const fbo = gl.createFramebuffer();
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
          return { tex, fbo };
        };

        const vel = { read: makeFbo(), write: makeFbo() };
        const dye = { read: makeFbo(), write: makeFbo() };
        const pres = { read: makeFbo(), write: makeFbo() };
        const div = makeFbo();
        const statusOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        if (statusOk) {
          const swap = <T extends { read: unknown; write: unknown }>(p: T) => {
            const tmp = p.read;
            p.read = p.write;
            p.write = tmp;
          };
          const bindTex = (unit: number, tex: WebGLTexture | null) => {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, tex);
          };

          onStatus?.({ backend: 'webgl2-fluid', fps: 60, simResolution: `${simSize}²` });
          let lastTime = performance.now();

          const frame = (now: number) => {
            if (destroyed) return;
            schedule(frame);
            const dt = Math.min(0.033, Math.max(0.008, (now - lastTime) / 1000));
            lastTime = now;
            const timeSec = now / 1000;
            maybeInjectAmbient(timeSec);

            const aspect = canvas.width / Math.max(1, canvas.height);
            gl.viewport(0, 0, simSize, simSize);

            if (clearDyeRequested) {
              clearDyeRequested = false;
              gl.bindFramebuffer(gl.FRAMEBUFFER, dye.read.fbo);
              gl.clearColor(0, 0, 0, 1);
              gl.clear(gl.COLOR_BUFFER_BIT);
            }

            const splat = queue.shift();
            if (splat) {
              gl.useProgram(pSplat);
              gl.uniform1i(gl.getUniformLocation(pSplat, 'uTexA'), 0);
              gl.uniform2f(gl.getUniformLocation(pSplat, 'uPoint'), splat.x, 1 - splat.y);
              gl.uniform2f(gl.getUniformLocation(pSplat, 'uForce'), splat.dx, -splat.dy);
              gl.uniform1f(gl.getUniformLocation(pSplat, 'uRadius'), splat.radius);
              gl.uniform1f(gl.getUniformLocation(pSplat, 'uAspect'), aspect);
              gl.uniform1f(gl.getUniformLocation(pSplat, 'uModeDye'), 0);
              bindTex(0, vel.read.tex);
              gl.bindFramebuffer(gl.FRAMEBUFFER, vel.write.fbo);
              gl.drawArrays(gl.TRIANGLES, 0, 3);
              swap(vel);

              gl.uniform1f(
                gl.getUniformLocation(pSplat, 'uRadius'),
                splat.radius * (opts.mode === 'fluid-brush' ? 1.55 : 1.0),
              );
              gl.uniform1f(gl.getUniformLocation(pSplat, 'uModeDye'), 1);
              bindTex(0, dye.read.tex);
              gl.bindFramebuffer(gl.FRAMEBUFFER, dye.write.fbo);
              gl.drawArrays(gl.TRIANGLES, 0, 3);
              swap(dye);
            }

            // Divergence
            gl.useProgram(pDiv);
            gl.uniform1i(gl.getUniformLocation(pDiv, 'uVelocity'), 0);
            gl.uniform2f(gl.getUniformLocation(pDiv, 'uTexel'), 1 / simSize, 1 / simSize);
            bindTex(0, vel.read.tex);
            gl.bindFramebuffer(gl.FRAMEBUFFER, div.fbo);
            gl.drawArrays(gl.TRIANGLES, 0, 3);

            // Jacobi pressure
            gl.useProgram(pJacobi);
            gl.uniform1i(gl.getUniformLocation(pJacobi, 'uPressure'), 0);
            gl.uniform1i(gl.getUniformLocation(pJacobi, 'uDivergence'), 1);
            gl.uniform2f(gl.getUniformLocation(pJacobi, 'uTexel'), 1 / simSize, 1 / simSize);
            bindTex(1, div.tex);
            for (let i = 0; i < 12; i++) {
              bindTex(0, pres.read.tex);
              gl.bindFramebuffer(gl.FRAMEBUFFER, pres.write.fbo);
              gl.drawArrays(gl.TRIANGLES, 0, 3);
              swap(pres);
            }

            // Gradient subtract + curl
            gl.useProgram(pGrad);
            gl.uniform1i(gl.getUniformLocation(pGrad, 'uVelocity'), 0);
            gl.uniform1i(gl.getUniformLocation(pGrad, 'uPressure'), 1);
            gl.uniform2f(gl.getUniformLocation(pGrad, 'uTexel'), 1 / simSize, 1 / simSize);
            gl.uniform1f(gl.getUniformLocation(pGrad, 'uDt'), dt);
            gl.uniform1f(
              gl.getUniformLocation(pGrad, 'uCurlStrength'),
              opts.fluidIntensity === 'intense' ? 14.0 : 7.5,
            );
            bindTex(0, vel.read.tex);
            bindTex(1, pres.read.tex);
            gl.bindFramebuffer(gl.FRAMEBUFFER, vel.write.fbo);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            swap(vel);

            // Advect velocity
            gl.useProgram(pAdvect);
            gl.uniform1i(gl.getUniformLocation(pAdvect, 'uVelocity'), 0);
            gl.uniform1i(gl.getUniformLocation(pAdvect, 'uSource'), 1);
            gl.uniform2f(gl.getUniformLocation(pAdvect, 'uTexel'), 1 / simSize, 1 / simSize);
            gl.uniform1f(gl.getUniformLocation(pAdvect, 'uDt'), dt);
            gl.uniform1f(
              gl.getUniformLocation(pAdvect, 'uDissipation'),
              opts.fluidIntensity === 'intense' ? 0.985 : 0.972,
            );
            bindTex(0, vel.read.tex);
            bindTex(1, vel.read.tex);
            gl.bindFramebuffer(gl.FRAMEBUFFER, vel.write.fbo);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            swap(vel);

            // Advect dye
            gl.uniform1f(
              gl.getUniformLocation(pAdvect, 'uDissipation'),
              opts.mode === 'fluid-brush' ? (opts.brushPersist ? 0.996 : 0.985) : 0.965,
            );
            bindTex(0, vel.read.tex);
            bindTex(1, dye.read.tex);
            gl.bindFramebuffer(gl.FRAMEBUFFER, dye.write.fbo);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            swap(dye);

            // Composite to screen
            const pOk = uploadVideo(videoTexA, primaryVideo);
            const sOk = opts.mode === 'fluid-brush' && uploadVideo(videoTexB, secondaryVideo);

            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.useProgram(pDisp);
            bindTex(0, vel.read.tex);
            bindTex(1, dye.read.tex);
            bindTex(2, videoTexA);
            bindTex(3, videoTexB);
            gl.uniform1i(gl.getUniformLocation(pDisp, 'uVel'), 0);
            gl.uniform1i(gl.getUniformLocation(pDisp, 'uDye'), 1);
            gl.uniform1i(gl.getUniformLocation(pDisp, 'uVideoA'), 2);
            gl.uniform1i(gl.getUniformLocation(pDisp, 'uVideoB'), 3);
            gl.uniform1f(gl.getUniformLocation(pDisp, 'uTime'), timeSec);
            gl.uniform1f(
              gl.getUniformLocation(pDisp, 'uWarp'),
              getWarpAmount(opts.fluidIntensity, opts.mode),
            );
            gl.uniform1f(
              gl.getUniformLocation(pDisp, 'uChroma'),
              opts.opticalGrain ? opts.chromaticStrength : 0,
            );
            gl.uniform1f(gl.getUniformLocation(pDisp, 'uGrain'), opts.opticalGrain ? 0.048 : 0);
            const vAsp =
              pOk && primaryVideo ? primaryVideo.videoWidth / Math.max(1, primaryVideo.videoHeight) : 16 / 9;
            gl.uniform1f(gl.getUniformLocation(pDisp, 'uVideoAspect'), vAsp);
            gl.uniform1f(gl.getUniformLocation(pDisp, 'uCanvasAspect'), aspect);
            gl.uniform1f(gl.getUniformLocation(pDisp, 'uHasDual'), sOk ? 1 : 0);
            gl.uniform1f(
              gl.getUniformLocation(pDisp, 'uSplitWipe'),
              typeof opts.splitWipe === 'number' ? opts.splitWipe : -1,
            );
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            reportFps('webgl2-fluid', `${simSize}²`);
          };

          schedule(frame);
          activeCleanup = () => {
            [vel.read, vel.write, dye.read, dye.write, pres.read, pres.write, div].forEach((f) => {
              gl.deleteFramebuffer(f.fbo);
              gl.deleteTexture(f.tex);
            });
            gl.deleteTexture(videoTexA);
            gl.deleteTexture(videoTexB);
            [pSplat, pAdvect, pDiv, pJacobi, pGrad, pDisp].forEach((p) => gl.deleteProgram(p));
            gl.deleteVertexArray(vao);
          };
          return true;
        }
      }
    }

    // Analytic WebGL2 fallback (works even on software GPUs without float FBOs)
    const pRipple = compileGlProgram(gl, VERT_GL2, FRAG_RIPPLE_GL2);
    if (!pRipple) return false;
    const trails = new Float32Array(16 * 4);
    let trailIdx = 0;

    onStatus?.({ backend: 'webgl2-ripple', fps: 60, simResolution: 'analytic' });
    let lastTime = performance.now();

    const frame = (now: number) => {
      if (destroyed) return;
      schedule(frame);
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTime) / 1000));
      lastTime = now;
      const timeSec = now / 1000;
      maybeInjectAmbient(timeSec);

      if (clearDyeRequested) {
        clearDyeRequested = false;
        trails.fill(0);
      }

      const splat = queue.shift();
      if (splat) {
        trails[trailIdx * 4] = splat.x;
        trails[trailIdx * 4 + 1] = splat.y;
        trails[trailIdx * 4 + 2] = 1.0;
        trails[trailIdx * 4 + 3] = 0.0;
        trailIdx = (trailIdx + 1) % 16;
      }

      for (let i = 0; i < 16; i++) {
        const str = trails[i * 4 + 2] ?? 0;
        if (str > 0) {
          trails[i * 4 + 2] = Math.max(0, str - dt * (opts.brushPersist ? 0.14 : 0.42));
          trails[i * 4 + 3] = (trails[i * 4 + 3] ?? 0) + dt;
        }
      }

      const pOk = uploadVideo(videoTexA, primaryVideo);
      const sOk = opts.mode === 'fluid-brush' && uploadVideo(videoTexB, secondaryVideo);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(pRipple);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, videoTexA);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, videoTexB);
      gl.uniform1i(gl.getUniformLocation(pRipple, 'uVideoA'), 0);
      gl.uniform1i(gl.getUniformLocation(pRipple, 'uVideoB'), 1);
      gl.uniform4fv(gl.getUniformLocation(pRipple, 'uTrails'), trails);
      gl.uniform1f(gl.getUniformLocation(pRipple, 'uTime'), timeSec);
      gl.uniform1f(
        gl.getUniformLocation(pRipple, 'uWarp'),
        getWarpAmount(opts.fluidIntensity, opts.mode),
      );
      gl.uniform1f(
        gl.getUniformLocation(pRipple, 'uChroma'),
        opts.opticalGrain ? opts.chromaticStrength : 0,
      );
      gl.uniform1f(gl.getUniformLocation(pRipple, 'uGrain'), opts.opticalGrain ? 0.045 : 0);
      const vAsp =
        pOk && primaryVideo ? primaryVideo.videoWidth / Math.max(1, primaryVideo.videoHeight) : 16 / 9;
      gl.uniform1f(gl.getUniformLocation(pRipple, 'uVideoAspect'), vAsp);
      gl.uniform1f(
        gl.getUniformLocation(pRipple, 'uCanvasAspect'),
        canvas.width / Math.max(1, canvas.height),
      );
      gl.uniform1f(gl.getUniformLocation(pRipple, 'uHasDual'), sOk ? 1 : 0);
      gl.uniform1f(
        gl.getUniformLocation(pRipple, 'uSplitWipe'),
        typeof opts.splitWipe === 'number' ? opts.splitWipe : -1,
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      reportFps('webgl2-ripple', 'analytic');
    };

    schedule(frame);
    activeCleanup = () => {
      gl.deleteTexture(videoTexA);
      gl.deleteTexture(videoTexB);
      gl.deleteProgram(pRipple);
      gl.deleteVertexArray(vao);
    };
    return true;
  }

  // --- BACKEND 3: CANVAS 2D SAFE FALLBACK ---
  function initCanvas2D() {
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;
    onStatus?.({ backend: 'canvas2d', fps: 30, simResolution: '2D' });
    const draw = () => {
      if (destroyed) return;
      schedule(draw);
      if (primaryVideo && primaryVideo.readyState >= 2) {
        ctx2d.drawImage(primaryVideo, 0, 0, canvas.width, canvas.height);
      }
      reportFps('canvas2d', '2D');
    };
    schedule(draw);
  }

  // Boot pipeline asynchronously: WebGPU first -> WebGL2 Navier-Stokes -> WebGL2 Ripple -> Canvas2D
  void (async () => {
    const okWgpu = await tryInitWebGPU();
    if (okWgpu || destroyed) return;
    const okGl2 = tryInitWebGL2();
    if (okGl2 || destroyed) return;
    initCanvas2D();
  })();

  return {
    updateOptions(partial) {
      opts = { ...opts, ...partial };
    },
    setVideos(primary, secondary = null) {
      primaryVideo = primary;
      secondaryVideo = secondary;
    },
    splash(nx, ny, dx, dy, radius) {
      lastInteractionAt = performance.now();
      queue.push({
        x: nx,
        y: ny,
        dx,
        dy,
        radius: radius ?? (opts.mode === 'fluid-brush' ? 0.014 : 0.0085),
      });
    },
    clearDye() {
      clearDyeRequested = true;
    },
    setActive(next) {
      if (next === active) return;
      active = next;
      cancelAnimationFrame(rafId);
      if (active && loop && !destroyed) rafId = requestAnimationFrame(loop);
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      activeCleanup?.();
      activeCleanup = null;
    },
  };
}
