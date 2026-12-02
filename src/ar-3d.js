// ═══════════════════════════════════════════════════════════════════════════════
// FaceBeat Symphony — Zero-Dependency Native WebGL2 PBR 3D AR Headwear & Mask Engine
// True 6-DOF 3D perspective rendering (Yaw, Pitch, Roll, Scale, Depth) with:
//   - Cook-Torrance GGX PBR + Clearcoat + Procedural Studio Soft-Box HDRI Reflections
//   - Screen-space derivative bump mapping (ribbed wool knit & cotton twill canvas)
//   - Exact 3D eye-socket alpha cutouts + 3D knitted hem rims + analytical cast shadows
//   - 5 Real 3D PBR Models:
//       1) 🥷 3D Streetwear Cream Balaclava + Stitched Bucket Hat + White Shades + Silver Chain
//       2) 🕶️ 3D Liquid-Chrome Spiked Y2K Cyber Wraparound Shades
//       3) 🥽 3D Sculpted Brushed-Silver Aerodynamic Y2K Speed Shades
//       4) 👑 3D 360° Royal Metallic Gold Hip-Hop Crown + Faceted 3D Gems
//       5) ⛓️ 3D 24K Gold Cuban Link Chain + 3D Hexagonal "$" Diamond Medallion
// ═══════════════════════════════════════════════════════════════════════════════

import { STAGE_W, STAGE_H } from './vision-tracker.js';
import { clamp, lerp } from './audio-engine.js';

// ── Minimal 4x4 Matrix Math (Column-Major for WebGL) ──
function mat4Identity() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}
function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}
function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}
// Build column-major TRS matrix with YXZ Euler rotation order (ideal for 6-DOF head pose!)
function mat4TRSYXZ(tx, ty, tz, rx, ry, rz, sx, sy, sz) {
  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);
  // R = Ry * Rx * Rz
  const r00 = cy * cz + syr * sxr * szr;
  const r01 = -cy * szr + syr * sxr * cz;
  const r02 = syr * cx;
  const r10 = cx * szr;
  const r11 = cx * cz;
  const r12 = -sxr;
  const r20 = -syr * cz + cy * sxr * szr;
  const r21 = syr * szr + cy * sxr * cz;
  const r22 = cy * cx;
  const m = new Float32Array(16);
  m[0] = r00 * sx; m[1] = r10 * sx; m[2] = r20 * sx; m[3] = 0;
  m[4] = r01 * sy; m[5] = r11 * sy; m[6] = r21 * sy; m[7] = 0;
  m[8] = r02 * sz; m[9] = r12 * sz; m[10] = r22 * sz; m[11] = 0;
  m[12] = tx;      m[13] = ty;      m[14] = tz;      m[15] = 1;
  return m;
}
function rotVec3YXZ(x, y, z, rx, ry, rz) {
  const m = mat4TRSYXZ(0, 0, 0, rx, ry, rz, 1, 1, 1);
  return [
    m[0] * x + m[4] * y + m[8] * z,
    m[1] * x + m[5] * y + m[9] * z,
    m[2] * x + m[6] * y + m[10] * z,
  ];
}
function mat4MulPoint(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8]  * z + m[12],
    m[1] * x + m[5] * y + m[9]  * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}
function hexToRGB01(hex, fallback = [1.0, 0.30, 0.02]) {
  if (!hex || typeof hex !== 'string') return fallback;
  const h = hex.replace('#', '').trim();
  if (h.length === 3) {
    return [parseInt(h[0] + h[0], 16) / 255, parseInt(h[1] + h[1], 16) / 255, parseInt(h[2] + h[2], 16) / 255];
  }
  if (h.length === 6) {
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  }
  return fallback;
}

// ── GLSL 300 ES Cook-Torrance Studio PBR Shaders ──
const VS_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUV;

uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
uniform mat4 uHeadInv;

out vec3 vWorldPos;
out vec3 vWorldNorm;
out vec3 vHeadLocal;
out vec2 vUV;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  // Normal transform (uniform-safe inverse-transpose via adjugate of upper 3x3)
  mat3 m3 = mat3(uModel);
  mat3 nMat = transpose(inverse(m3));
  vWorldNorm = normalize(nMat * aNorm);
  vHeadLocal = (uHeadInv * wp).xyz;
  vUV = aUV;
  gl_Position = uProj * uView * wp;
}
`;

const FS_SRC = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNorm;
in vec3 vHeadLocal;
in vec2 vUV;

uniform vec3 uCamPos;
uniform vec3 uBaseColor;
uniform vec3 uEmissive;
uniform float uMetal;
uniform float uRough;
uniform float uClearcoat;
uniform float uAlpha;
uniform float uEnvGain;
uniform float uBumpScale;
uniform int uUseColorMap;
uniform int uUseBumpMap;
uniform int uUseAlphaMap;
uniform int uMaskShadow; // 1 = receive analytical 3D bucket-hat & shades cast shadow on balaclava!

uniform sampler2D uColorMap;
uniform sampler2D uBumpMap;
uniform sampler2D uAlphaMap;

out vec4 outColor;

// Procedural Cinema Studio Soft-Box HDRI Environment (makes chrome, brushed silver & gold pop!)
vec3 sampleStudioEnv(vec3 R, float rough) {
  vec3 dir = normalize(R);
  // Dark metallic studio horizon band (gives dramatic chrome mirror contrast!)
  float hBand = smoothstep(0.0, 0.28, abs(dir.y));
  vec3 base = mix(vec3(0.08, 0.09, 0.13), vec3(0.24, 0.27, 0.34), hBand);
  // Warm studio overhead softbox
  float topBox = smoothstep(0.32 - rough * 0.25, 0.78, dir.y);
  base += vec3(1.55, 1.48, 1.38) * topBox * (1.0 - rough * 0.45);
  // Crisp white left key light strip (high-contrast chrome glint!)
  float leftStrip = pow(max(dot(dir, normalize(vec3(-0.72, 0.36, 0.58))), 0.0), mix(18.0, 2.5, rough));
  base += vec3(2.20, 2.15, 2.08) * leftStrip;
  // Cool cyan-silver right studio rim strip
  float rightStrip = pow(max(dot(dir, normalize(vec3(0.78, 0.28, 0.45))), 0.0), mix(14.0, 2.2, rough));
  base += vec3(1.15, 1.35, 1.65) * rightStrip;
  // Soft warm bounce floor from below
  float floorBounce = smoothstep(0.0, -0.75, dir.y);
  base += vec3(0.42, 0.37, 0.32) * floorBounce;
  return base;
}

float D_GGX(float NoH, float a) {
  float a2 = a * a;
  float d = (NoH * NoH) * (a2 - 1.0) + 1.0;
  return a2 / (3.14159265 * d * d + 1e-5);
}
float G_Smith(float NoV, float NoL, float rough) {
  float k = (rough + 1.0);
  k = (k * k) / 8.0;
  float gv = NoV / (NoV * (1.0 - k) + k);
  float gl = NoL / (NoL * (1.0 - k) + k);
  return gv * gl;
}
vec3 F_Schlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

// ACES Filmic Tone Mapping
vec3 acesTone(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  // Precision 3D eye-socket alpha cutout
  float alpha = uAlpha;
  if (uUseAlphaMap == 1) {
    float am = texture(uAlphaMap, vUV).r;
    if (am < 0.46) discard;
    alpha *= smoothstep(0.46, 0.62, am);
  }

  vec3 albedo = uBaseColor;
  if (uUseColorMap == 1) {
    vec4 tex = texture(uColorMap, vUV);
    albedo *= pow(tex.rgb, vec3(2.2)); // sRGB -> linear
  } else {
    albedo = pow(albedo, vec3(2.2));
  }

  vec3 N = normalize(vWorldNorm);
  if (!gl_FrontFacing) N = -N;

  // Screen-space derivative bump mapping (gives real tactile 3D wool knit & cotton canvas lighting!)
  if (uUseBumpMap == 1 && uBumpScale > 0.0001) {
    float h = texture(uBumpMap, vUV).r;
    vec3 dpdx = dFdx(vWorldPos);
    vec3 dpdy = dFdy(vWorldPos);
    float dhdx = dFdx(h);
    float dhdy = dFdy(h);
    vec3 r1 = cross(dpdy, N);
    vec3 r2 = cross(N, dpdx);
    float det = dot(dpdx, r1);
    if (abs(det) > 1e-6) {
      vec3 surfGrad = sign(det) * (dhdx * r1 + dhdy * r2);
      N = normalize(abs(det) * N - uBumpScale * surfGrad);
    }
  }

  vec3 V = normalize(uCamPos - vWorldPos);
  float NoV = max(dot(N, V), 0.001);
  float rough = clamp(uRough, 0.04, 0.98);
  float a = rough * rough;
  vec3 F0 = mix(vec3(0.04), albedo, uMetal);

  // Analytical 3D soft cast shadow on the knitted balaclava from Bucket Hat brim & Sunglasses!
  float shadowMul = 1.0;
  if (uMaskShadow == 1) {
    // Realistic crescent brim shadow across upper forehead/eyebrows
    float hatShad = smoothstep(0.32, 0.84, vHeadLocal.y) * smoothstep(-0.3, 0.5, vHeadLocal.z);
    shadowMul *= mix(1.0, 0.46, hatShad);
    // Soft drop shadow cast right beneath the 3D off-white sunglasses frame onto cheeks/nose
    float inShadeX = 1.0 - smoothstep(0.95, 1.24, abs(vHeadLocal.x));
    float inShadeY = exp(-pow((vHeadLocal.y - 0.04) / 0.22, 2.0));
    float frontFace = smoothstep(0.35, 0.80, vHeadLocal.z);
    shadowMul *= mix(1.0, 0.68, inShadeX * inShadeY * frontFace);
    // Subtle ambient occlusion under chin crease
    float chinAO = smoothstep(-0.88, -1.24, vHeadLocal.y);
    shadowMul *= mix(1.0, 0.78, chinAO);
  }

  // 3-Point Studio Lighting (Key + Cool Rim + Warm Fill)
  vec3 L1 = normalize(vec3(-0.46, 0.68, 0.78)); vec3 C1 = vec3(2.35, 2.26, 2.14) * shadowMul;
  vec3 L2 = normalize(vec3(0.74, 0.38, -0.42)); vec3 C2 = vec3(1.25, 1.42, 1.72);
  vec3 L3 = normalize(vec3(0.48, -0.25, 0.84)); vec3 C3 = vec3(0.72, 0.66, 0.60) * mix(1.0, shadowMul, 0.5);

  vec3 Lo = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    vec3 L = (i == 0) ? L1 : ((i == 1) ? L2 : L3);
    vec3 rad = (i == 0) ? C1 : ((i == 1) ? C2 : C3);
    float NoL = max(dot(N, L), 0.0);
    if (NoL <= 0.0) continue;
    vec3 H = normalize(V + L);
    float NoH = max(dot(N, H), 0.0);
    float HoV = max(dot(H, V), 0.0);
    float D = D_GGX(NoH, a);
    float G = G_Smith(NoV, NoL, rough);
    vec3 F = F_Schlick(HoV, F0);
    vec3 kD = (vec3(1.0) - F) * (1.0 - uMetal);
    vec3 spec = (D * G * F) / (4.0 * NoV * NoL + 1e-4);
    Lo += (kD * albedo / 3.14159265 + spec) * rad * NoL;

    // Optional clearcoat specular sheen (glossy acetate & dark mirror lenses!)
    if (uClearcoat > 0.01) {
      float ccD = D_GGX(NoH, 0.06);
      float ccF = 0.04 + 0.96 * pow(1.0 - HoV, 5.0);
      Lo += vec3(ccD * ccF * 0.25 * uClearcoat) * rad * NoL;
    }
  }

  // Image-Based Studio Reflection + Hemisphere Ambient
  vec3 R = reflect(-V, N);
  vec3 envSpec = sampleStudioEnv(R, rough) * F_Schlick(NoV, F0) * uEnvGain;
  vec3 envDiff = mix(vec3(0.24, 0.21, 0.19), vec3(0.46, 0.44, 0.42), N.y * 0.5 + 0.5) * albedo * (1.0 - uMetal) * shadowMul;
  vec3 ccEnv = (uClearcoat > 0.01) ? (sampleStudioEnv(R, 0.05) * (0.04 + 0.96 * pow(1.0 - NoV, 5.0)) * uClearcoat * 0.65) : vec3(0.0);

  vec3 color = envDiff + envSpec + ccEnv + Lo + uEmissive;
  color = acesTone(color);
  color = pow(color, vec3(1.0 / 2.2)); // linear -> sRGB
  // Premultiplied alpha output for razor-clean 2D canvas compositing
  outColor = vec4(color * alpha, alpha);
}
`;

// ── GLSL 300 ES True 3D Volumetric Perspective Fire & Plasma Shaders ──
const FIRE_VS_SRC = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUV;

uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
uniform float uTime;
uniform float uDisplace;
uniform float uFlowSpeed;
uniform float uTwist;

out vec3 vWorldPos;
out vec3 vWorldNorm;
out vec3 vLocalPos;
out vec2 vUV;

float h31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float vNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(h31(i + vec3(0.0, 0.0, 0.0)), h31(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z
  );
}

void main() {
  vec3 p = aPos;
  vec3 n = aNorm;

  // Optional 3D vortex twist along the forward +Z axis
  if (abs(uTwist) > 0.001) {
    float ang = p.z * uTwist - uTime * 3.8;
    float c = cos(ang), s = sin(ang);
    p.xy = mat2(c, -s, s, c) * p.xy;
    n.xy = mat2(c, -s, s, c) * n.xy;
  }

  // Real 3D roaring turbulence displacement expanding outward as fire rushes toward camera (+Z)!
  if (uDisplace > 0.001) {
    float zGrow = smoothstep(0.02, 0.65, aUV.y);
    vec3 np = p * 3.1 - vec3(0.0, 0.0, uTime * uFlowSpeed);
    float n1 = vNoise(np) * 2.0 - 1.0;
    float n2 = vNoise(np * 2.15 + vec3(11.3, 4.7, -uTime * uFlowSpeed * 0.7)) * 2.0 - 1.0;
    float disp = (n1 * 0.68 + n2 * 0.32) * uDisplace * zGrow;
    p += n * disp;
    // Slight buoyant upward fire curl near far end of jet
    p.y += pow(aUV.y, 1.7) * 0.16 * uDisplace;
  }

  vec4 wp = uModel * vec4(p, 1.0);
  vWorldPos = wp.xyz;
  mat3 m3 = mat3(uModel);
  vWorldNorm = normalize(transpose(inverse(m3)) * n);
  vLocalPos = p;
  vUV = aUV;
  gl_Position = uProj * uView * wp;
}
`;

const FIRE_FS_SRC = `#version 300 es
precision highp float;
precision highp int;

in vec3 vWorldPos;
in vec3 vWorldNorm;
in vec3 vLocalPos;
in vec2 vUV;

uniform vec3 uCamPos;
uniform vec3 uFlameColor;
uniform vec3 uHotColor;
uniform float uTime;
uniform float uAlpha;
uniform float uFlowSpeed;
uniform float uRimExp;
uniform float uSeed;
uniform int uMode; // 0=Dragon Volumetric Shell, 1=Hot Core Orb/Spear, 2=3D Cel Anime Fire, 3=3D Plasma Funnel, 4=3D Helix Tube/Ring

out vec4 outColor;

float h31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float vNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(h31(i + vec3(0.0, 0.0, 0.0)), h31(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z
  );
}
float fbm3(vec3 p) {
  float v = 0.0, a = 0.54;
  for (int i = 0; i < 4; i++) {
    v += a * vNoise(p);
    p = p * 2.04 + vec3(7.1, 13.4, 5.3);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 N = normalize(vWorldNorm);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCamPos - vWorldPos);
  float NoV = clamp(abs(dot(N, V)), 0.0, 1.0);
  float v = clamp(vUV.y, 0.0, 1.0); // 0 = inside mouth throat, 1 = far front tip toward camera

  // Perspective proximity boost: near parts closer to camera feel crisper & richer in depth!
  float camDist = length(uCamPos - vWorldPos);
  float depthPop = clamp(1.22 - camDist * 0.00022, 0.72, 1.18);

  vec3 deepCol = uFlameColor * vec3(0.46, 0.24, 0.16);
  vec3 midCol  = uFlameColor;
  vec3 brightCol = mix(uFlameColor, uHotColor, 0.62);
  vec3 whiteHot  = mix(uHotColor, vec3(1.0, 0.99, 0.94), 0.78);

  // ── MODE 0: Dragon 3D Volumetric Roaring Fire Shell ──
  if (uMode == 0) {
    vec3 sp = vLocalPos * vec3(3.4, 3.4, 2.4) + vec3(uSeed * 5.7, uSeed * 3.1, -uTime * uFlowSpeed);
    float n = fbm3(sp);
    float nFine = fbm3(sp * 2.1 + vec3(2.3, -uTime * 1.4, -uTime * uFlowSpeed * 0.8));
    float turb = n * 0.65 + nFine * 0.35;

    // Volumetric soft rim fade (eliminates flat polygon edges!) + licking turbulent flame tongues at tip
    float fresnelVol = pow(NoV, uRimExp);
    float tipErode = smoothstep(0.08, 0.55, turb + (1.0 - v) * 0.58 - v * 0.42);
    float mouthFade = smoothstep(0.0, 0.08, v);
    float farFade = 1.0 - smoothstep(0.76, 1.0, v);
    float density = fresnelVol * tipErode * mouthFade * farFade;
    if (density < 0.015) discard;

    // 3D Temperature ramp: blazing incandescent throat + thick center -> vivid flame -> dark fiery embers on troughs
    float heat = clamp((1.0 - v * 0.88) * 0.74 + turb * 0.55 + NoV * 0.28 - 0.18, 0.0, 1.0);
    vec3 col = mix(deepCol, midCol, smoothstep(0.08, 0.42, heat));
    col = mix(col, brightCol, smoothstep(0.42, 0.74, heat));
    col = mix(col, whiteHot, smoothstep(0.74, 0.96, heat));
    col *= depthPop;

    float alpha = clamp(density * uAlpha, 0.0, 0.94);
    outColor = vec4(col * alpha, alpha);
    return;
  }

  // ── MODE 1: Incandescent 3D Throat Core / Blazing Inner Jet ──
  if (uMode == 1) {
    vec3 sp = vLocalPos * 4.2 + vec3(uSeed, 0.0, -uTime * uFlowSpeed * 1.3);
    float turb = fbm3(sp);
    float vol = pow(NoV, max(0.6, uRimExp));
    float tipFade = 1.0 - smoothstep(0.62, 1.0, v);
    float density = vol * (0.58 + turb * 0.55) * tipFade;
    if (density < 0.015) discard;

    float heat = clamp(NoV * 0.65 + (1.0 - v) * 0.45 + turb * 0.25, 0.0, 1.0);
    vec3 col = mix(midCol, brightCol, smoothstep(0.15, 0.55, heat));
    col = mix(col, whiteHot, smoothstep(0.52, 0.88, heat));
    float alpha = clamp(density * uAlpha, 0.0, 0.96);
    outColor = vec4(col * alpha, alpha);
    return;
  }

  // ── MODE 2: 3D Perspective Cel-Shaded Anime Fire Sculpture ──
  if (uMode == 2) {
    vec3 sp = vLocalPos * vec3(3.6, 3.6, 2.2) + vec3(uSeed * 4.1, 0.0, -uTime * uFlowSpeed * 1.1);
    float turb = fbm3(sp);
    float cut = turb + (1.0 - v) * 0.62 - v * 0.35;
    if (cut < 0.36) discard;

    // True 3D Fresnel stepped anime cel bands + dark-crimson graphic outline around 3D grazing silhouette!
    float heat = clamp((1.0 - v * 0.82) * 0.75 + NoV * 0.42 + (turb - 0.5) * 0.42, 0.0, 1.0);
    vec3 cel;
    if (NoV < 0.30) {
      // Crisp 3D anime dark rim contour (makes 3D perspective unmistakable even over white mask!)
      cel = mix(vec3(0.14, 0.02, 0.06), deepCol, 0.45);
    } else if (heat < 0.46) {
      cel = midCol;
    } else if (heat < 0.76) {
      cel = brightCol;
    } else {
      cel = whiteHot;
    }
    cel *= depthPop;
    float edgeAA = smoothstep(0.36, 0.42, cut) * (1.0 - smoothstep(0.86, 1.0, v));
    float alpha = clamp(edgeAA * uAlpha, 0.0, 0.96);
    outColor = vec4(cel * alpha, alpha);
    return;
  }

  // ── MODE 3: 3D Volumetric Plasma Vortex Funnel ──
  if (uMode == 3) {
    // Spiraling plasma currents racing forward toward the camera!
    float spiral = sin(vUV.x * 25.1327 + v * 14.0 - uTime * uFlowSpeed * 2.2) * 0.5 + 0.5;
    vec3 sp = vLocalPos * vec3(3.2, 3.2, 2.8) + vec3(0.0, 0.0, -uTime * uFlowSpeed * 1.25);
    float turb = fbm3(sp);
    float rimGlow = pow(1.0 - NoV, 1.45) * 0.85 + pow(NoV, 0.9) * 0.42;
    float mouthFade = smoothstep(0.0, 0.07, v);
    float farFade = 1.0 - smoothstep(0.70, 1.0, v);
    float density = rimGlow * (0.42 + spiral * 0.42 + turb * 0.35) * mouthFade * farFade;
    if (density < 0.015) discard;

    float hot = clamp((1.0 - v) * 0.65 + spiral * 0.35 + (1.0 - NoV) * 0.25, 0.0, 1.0);
    vec3 col = mix(deepCol, midCol, smoothstep(0.05, 0.42, hot));
    col = mix(col, brightCol, smoothstep(0.42, 0.76, hot));
    col = mix(col, whiteHot, smoothstep(0.76, 0.98, hot));
    col *= depthPop;

    float alpha = clamp(density * uAlpha, 0.0, 0.90);
    outColor = vec4(col * alpha, alpha);
    return;
  }

  // ── MODE 4: 3D Solid-Shaded Glowing Plasma Helix Tube & Concentric Torus Rings ──
  if (uMode == 4) {
    // Real 3D cylindrical/toroidal normal lighting + directional key highlight + plasma pulse wave!
    vec3 L = normalize(vec3(-0.35, 0.65, 0.75));
    float diff = max(dot(N, L), 0.0);
    float pulse = 0.65 + 0.35 * sin(v * 18.0 - uTime * uFlowSpeed * 2.8 + uSeed * 6.28);
    // Tube center facing camera = bright white-hot core; curved tube edges = rich saturated deep color (true 3D volume!)
    float core = pow(NoV, 1.65);
    vec3 col = mix(deepCol * 1.15, midCol * 1.18, smoothstep(0.08, 0.58, NoV + diff * 0.25));
    col = mix(col, brightCol, smoothstep(0.48, 0.82, core * pulse + diff * 0.22));
    col = mix(col, whiteHot, smoothstep(0.74, 0.97, core * pulse));
    col *= depthPop;

    float tipFade = (uSeed < 0.0) ? 1.0 : (smoothstep(0.0, 0.06, v) * (1.0 - smoothstep(0.86, 1.0, v)));
    float alpha = clamp((0.58 + 0.42 * NoV) * tipFade * uAlpha, 0.0, 0.96);
    if (alpha < 0.02) discard;
    outColor = vec4(col * alpha, alpha);
    return;
  }

  // ── MODE 5: Cinema 3D Volumetric Perspective Laser Eye Beam (Zero Purple — Pure Crimson/Gold/White-Hot!) ──
  {
    // High-velocity forward energy surges rushing from eye (+Z) toward camera lens!
    float surge = 0.72 + 0.28 * sin(v * 26.0 - uTime * uFlowSpeed + uSeed * 6.28);
    float rib = 0.82 + 0.18 * sin(vUV.x * 18.8495 - uTime * 7.5 + v * 10.0);
    float vol = pow(NoV, uRimExp);
    float endFade = smoothstep(0.0, 0.025, v) * (1.0 - smoothstep(0.84, 1.0, v));
    float density = vol * surge * rib * endFade;
    if (density < 0.012) discard;

    // Hot white-gold center axis -> molten orange -> pure blazing crimson outer sheath
    float heat = clamp(pow(NoV, 1.35) * surge + (1.0 - v) * 0.22, 0.0, 1.0);
    vec3 col = mix(midCol, brightCol, smoothstep(0.24, 0.62, heat));
    col = mix(col, whiteHot, smoothstep(0.62, 0.92, heat));
    col *= depthPop;

    float alpha = clamp(density * uAlpha, 0.0, 0.98);
    outColor = vec4(col * alpha, alpha);
  }
}
`;

// ── GLSL 300 ES True 3D Perspective Bokeh Fire Embers / Manga Sparks / Plasma Orbs ──
const EMBER_VS_SRC = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec4 aSeed; // x=phase, y=angle, z=radialSpread, w=speed/size

uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
uniform float uTime;
uniform float uPower;
uniform float uSize;
uniform float uDensity;
uniform float uCamZ;
uniform int uStyle; // 0=dragon, 1=anime, 2=plasma

out float vLife;
out float vSeed;
out float vDepthScale;

void main() {
  // Smoothly hide excess particles when user lowers particleDensity slider
  float idxNorm = fract(aSeed.x * 13.37 + aSeed.w * 7.13);
  if (idxNorm > clamp(uDensity / 1.5, 0.0, 1.0)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vLife = 1.0;
    vSeed = 0.0;
    vDepthScale = 0.0;
    return;
  }

  float speed = 0.95 + aSeed.w * 1.25;
  float life = fract(aSeed.x + uTime * speed);
  vLife = life;
  vSeed = aSeed.w;

  // True 3D cone eruption along +Z (toward camera!) spanning full mouth aperture width at z=0!
  float z = 0.04 + pow(life, 0.88) * (1.28 + aSeed.z * 0.42);
  float baseAng = aSeed.y * 6.2831853;
  float swirl = (uStyle == 2) ? (life * 9.5 + uTime * 3.5) : (life * 2.4 * (aSeed.w - 0.5) * 4.0);
  float ang = baseAng + swirl;
  float rad = (0.52 * (0.25 + 0.75 * aSeed.z) + pow(life, 0.74) * (0.62 + aSeed.z * 0.78)) * (uStyle == 2 ? 0.94 : 1.04);

  vec3 lp = vec3(cos(ang) * rad, sin(ang) * rad, z);
  // Subtle fiery buoyant lift & organic 3D wobble
  lp.y += (uStyle == 0 ? 0.34 : 0.14) * life * life;
  lp.x += sin(uTime * 7.0 + aSeed.x * 24.0) * 0.08 * life;

  vec4 wp = uModel * vec4(lp, 1.0);
  vec4 cp = uProj * uView * wp;
  gl_Position = cp;

  // TRUE PERSPECTIVE POINT SIZE: embers rushing toward camera bloom larger in 3D depth!
  float persp = uCamZ / max(180.0, cp.w);
  vDepthScale = persp;
  float lifeScale = sin(life * 3.14159265);
  float px = (6.0 + aSeed.w * 16.0) * (0.55 + uSize * 0.65) * (0.65 + uPower * 0.55) * lifeScale * persp;
  gl_PointSize = clamp(px, 2.0, 48.0);
}
`;

const EMBER_FS_SRC = `#version 300 es
precision highp float;
precision highp int;

in float vLife;
in float vSeed;
in float vDepthScale;

uniform vec3 uParticleColor;
uniform vec3 uFlameColor;
uniform int uStyle;

out vec4 outColor;

void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float shape = 0.0;
  if (uStyle == 1) {
    // Crisp 4-point manga spark diamond
    float d = pow(abs(p.x), 0.7) + pow(abs(p.y), 0.7);
    shape = 1.0 - smoothstep(0.55, 0.98, d);
  } else if (uStyle == 2) {
    // Glowing plasma orb with crisp energy halo ring
    float core = exp(-r * r * 5.2);
    float ring = exp(-pow((r - 0.62) / 0.14, 2.0)) * 0.55;
    shape = clamp(core + ring, 0.0, 1.0);
  } else {
    // Soft glowing 3D bokeh fire ember
    shape = pow(clamp(1.0 - r, 0.0, 1.0), 1.65);
  }
  if (shape < 0.02) discard;

  vec3 col = mix(uFlameColor, uParticleColor, 0.45 + 0.45 * vSeed);
  col = mix(col, vec3(1.0, 0.99, 0.92), smoothstep(0.55, 0.95, shape) * (1.0 - vLife * 0.6));
  float alpha = clamp(shape * (1.0 - smoothstep(0.70, 1.0, vLife)) * 0.92, 0.0, 0.95);
  outColor = vec4(col * alpha, alpha);
}
`;

// ── Procedural 3D Mesh Geometry Builders ──
function computeNormals(pos, idx) {
  const nrm = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const i0 = idx[i] * 3, i1 = idx[i + 1] * 3, i2 = idx[i + 2] * 3;
    const ax = pos[i1] - pos[i0], ay = pos[i1 + 1] - pos[i0 + 1], az = pos[i1 + 2] - pos[i0 + 2];
    const bx = pos[i2] - pos[i0], by = pos[i2 + 1] - pos[i0 + 1], bz = pos[i2 + 2] - pos[i0 + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    nrm[i0] += nx; nrm[i0 + 1] += ny; nrm[i0 + 2] += nz;
    nrm[i1] += nx; nrm[i1 + 1] += ny; nrm[i1 + 2] += nz;
    nrm[i2] += nx; nrm[i2 + 1] += ny; nrm[i2 + 2] += nz;
  }
  for (let i = 0; i < nrm.length; i += 3) {
    const l = Math.hypot(nrm[i], nrm[i + 1], nrm[i + 2]) || 1;
    nrm[i] /= l; nrm[i + 1] /= l; nrm[i + 2] /= l;
  }
  return nrm;
}

function wrapCylinder(pos, radius, zOffset = 0) {
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], z = pos[i + 2];
    const th = x / radius;
    const r = radius + z;
    pos[i] = Math.sin(th) * r;
    pos[i + 2] = Math.cos(th) * r - radius + zOffset;
  }
}

function buildSphere(segU = 64, segV = 48, deformFn = null) {
  const pos = [], uv = [], idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const th = v * Math.PI;
    const sinT = Math.sin(th), cosT = Math.cos(th);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const phi = u * Math.PI * 2;
      // Front (+Z) is cleanly at u = 0.25 (sin(pi/2)=1, cos(pi/2)=0)
      let x = -Math.cos(phi) * sinT;
      let y = cosT;
      let z = Math.sin(phi) * sinT;
      if (deformFn) {
        const d = deformFn(x, y, z, u, v);
        x = d[0]; y = d[1]; z = d[2];
      }
      pos.push(x, y, z);
      uv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

function buildTorus(R = 1, tube = 0.15, segU = 42, segV = 14, scale = [1, 1, 1]) {
  const pos = [], uv = [], idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV, av = v * Math.PI * 2;
    const cv = Math.cos(av), sv = Math.sin(av);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU, au = u * Math.PI * 2;
      const cu = Math.cos(au), su = Math.sin(au);
      const x = (R + tube * cv) * cu * scale[0];
      const y = (R + tube * cv) * su * scale[1];
      const z = tube * sv * scale[2];
      pos.push(x, y, z);
      uv.push(u * 4, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

function buildLathe(pts2D, segU = 64, deformFn = null) {
  // pts2D: array of [r, y]
  const pos = [], uv = [], idx = [];
  const segV = pts2D.length - 1;
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const [r0, y0] = pts2D[iv];
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      // u = 0.5 faces +Z cleanly! (sin(PI)=0, -cos(PI)=+1)
      const phi = u * Math.PI * 2;
      let x = -Math.sin(phi) * r0;
      let y = y0;
      let z = -Math.cos(phi) * r0;
      if (deformFn) {
        const d = deformFn(x, y, z, u, v, phi);
        x = d[0]; y = d[1]; z = d[2];
      }
      pos.push(x, y, z);
      uv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

function buildBox(w, h, d, bevel = 0) {
  const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;
  const faces = [
    // +Z
    { n: [0, 0, 1],  v: [[-hw,-hh,hd],[hw,-hh,hd],[hw,hh,hd],[-hw,hh,hd]] },
    // -Z
    { n: [0, 0, -1], v: [[hw,-hh,-hd],[-hw,-hh,-hd],[-hw,hh,-hd],[hw,hh,-hd]] },
    // +X (right side — UV oriented left-to-right from front to back!)
    { n: [1, 0, 0],  v: [[hw,-hh,hd],[hw,-hh,-hd],[hw,hh,-hd],[hw,hh,hd]] },
    // -X (left side)
    { n: [-1, 0, 0], v: [[-hw,-hh,-hd],[-hw,-hh,hd],[-hw,hh,hd],[-hw,hh,-hd]] },
    // +Y
    { n: [0, 1, 0],  v: [[-hw,hh,hd],[hw,hh,hd],[hw,hh,-hd],[-hw,hh,-hd]] },
    // -Y
    { n: [0, -1, 0], v: [[-hw,-hh,-hd],[hw,-hh,-hd],[hw,-hh,hd],[-hw,-hh,hd]] },
  ];
  const pos = [], nrm = [], uv = [], idx = [];
  let base = 0;
  for (const f of faces) {
    for (const p of f.v) { pos.push(p[0], p[1], p[2]); nrm.push(f.n[0], f.n[1], f.n[2]); }
    uv.push(0, 1, 1, 1, 1, 0, 0, 0);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    base += 4;
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}

// Watertight Parametric Beveled 3D Eyewear Rim Builder (100% glitch-free!)
// Takes matching outer loop O[i]=[x,y] and inner loop I[i]=[x,y] around one lens, extrudes with smooth 3D bevels, and wraps around a 3D cylinder!
function buildBeveledLensRim(outerPts, innerPts, depth = 0.14, bevel = 0.032, wrapR = 2.2, zOff = 1.08) {
  const N = outerPts.length;
  const hd = depth * 0.5;
  // 8-point closed cross-section around the rim band (k = mix from inner->outer, z = depth)
  const profile = [
    [0.00,  hd - bevel], // inner-front corner
    [0.14,  hd],         // front-inner bevel
    [0.86,  hd],         // front-outer bevel
    [1.00,  hd - bevel], // outer-front corner
    [1.00, -hd + bevel], // outer-back corner
    [0.86, -hd],         // back-outer bevel
    [0.14, -hd],         // back-inner bevel
    [0.00, -hd + bevel], // inner-back corner
  ];
  const P = profile.length;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const ii = i % N;
    const o = outerPts[ii], inn = innerPts[ii];
    for (let j = 0; j <= P; j++) {
      const [k, z] = profile[j % P];
      pos.push(lerp(inn[0], o[0], k), lerp(inn[1], o[1], k), z);
      uv.push(i / N, j / P);
    }
  }
  const stride = P + 1;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < P; j++) {
      const a = i * stride + j, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  if (wrapR > 0) wrapCylinder(pArr, wrapR, zOff);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

// Curved 3D Lens Disc Mesh matching innerPts loop
function buildCurvedLens(innerPts, wrapR = 2.2, zOff = 1.06) {
  const N = innerPts.length;
  let cx = 0, cy = 0;
  for (const p of innerPts) { cx += p[0]; cy += p[1]; }
  cx /= N; cy /= N;
  const rings = 4;
  const pos = [cx, cy, 0.015], uv = [0.5, 0.5], idx = [];
  for (let r = 1; r <= rings; r++) {
    const t = r / rings;
    const zCurve = (1 - t * t) * 0.015;
    for (let i = 0; i < N; i++) {
      const x = lerp(cx, innerPts[i][0], t);
      const y = lerp(cy, innerPts[i][1], t);
      pos.push(x, y, zCurve);
      uv.push(0.5 + (x - cx) * 0.8, 0.5 - (y - cy) * 1.4);
    }
  }
  // Center fan
  for (let i = 0; i < N; i++) {
    idx.push(0, 1 + i, 1 + ((i + 1) % N));
  }
  // Concentric rings
  for (let r = 1; r < rings; r++) {
    const baseA = 1 + (r - 1) * N;
    const baseB = 1 + r * N;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      idx.push(baseA + i, baseB + i, baseB + j, baseA + i, baseB + j, baseA + j);
    }
  }
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  if (wrapR > 0) wrapCylinder(pArr, wrapR, zOff);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

// 3D Sculpted Diamond-Cross-Section Chrome Blade Spike (for Y2K Spiked Chrome Shades!)
function buildBladeSpike(basePts, tipPt) {
  // basePts: 4 points around base diamond [top, front, bottom, back]
  const pos = [
    ...basePts[0], ...basePts[1], ...basePts[2], ...basePts[3], ...tipPt,
  ];
  const idx = [
    0, 1, 4,  1, 2, 4,  2, 3, 4,  3, 0, 4,
    0, 3, 2,  0, 2, 1,
  ];
  const uv = [0,0, 1,0, 1,1, 0,1, 0.5,0.5];
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

// 3D Faceted Octahedron Gem
function buildOctahedron(r = 0.11, scale = [0.9, 1.2, 0.72]) {
  const raw = [
    [0, r, 0], [r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r], [0, -r, 0],
  ].map(p => [p[0] * scale[0], p[1] * scale[1], p[2] * scale[2]]);
  const tris = [
    [0,2,1],[0,3,2],[0,4,3],[0,1,4],
    [5,1,2],[5,2,3],[5,3,4],[5,4,1],
  ];
  // Unshared vertices so every crystal facet catches razor-sharp flat diamond reflections!
  const pos = [], nrm = [], uv = [], idx = [];
  let k = 0;
  for (const [a, b, c] of tris) {
    const p0 = raw[a], p1 = raw[b], p2 = raw[c];
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    pos.push(...p0, ...p1, ...p2);
    nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uv.push(0.5, 0, 0, 1, 1, 1);
    idx.push(k, k + 1, k + 2);
    k += 3;
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}

// 3D Extruded Hexagonal Prism Medallion (with front UV mapped cleanly for "$" graphic!)
function buildHexMedallion(r = 0.36, depth = 0.11) {
  const hd = depth * 0.5;
  const pos = [], nrm = [], uv = [], idx = [];
  const ring = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    ring.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  // Front cap (+Z)
  let base = 0;
  pos.push(0, 0, hd); nrm.push(0, 0, 1); uv.push(0.5, 0.5);
  for (let i = 0; i < 6; i++) {
    pos.push(ring[i][0], ring[i][1], hd);
    nrm.push(0, 0, 1);
    uv.push(0.5 + (ring[i][0] / (r * 2.15)), 0.5 - (ring[i][1] / (r * 2.15)));
  }
  for (let i = 0; i < 6; i++) idx.push(base, base + 1 + i, base + 1 + ((i + 1) % 6));
  base += 7;
  // Back cap (-Z)
  pos.push(0, 0, -hd); nrm.push(0, 0, -1); uv.push(0.5, 0.5);
  for (let i = 0; i < 6; i++) {
    pos.push(ring[i][0], ring[i][1], -hd); nrm.push(0, 0, -1); uv.push(0.5, 0.5);
  }
  for (let i = 0; i < 6; i++) idx.push(base, base + 1 + ((i + 1) % 6), base + 1 + i);
  base += 7;
  // 6 Beveled Side Walls
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const p0 = ring[i], p1 = ring[j];
    const ex = p1[0] - p0[0], ey = p1[1] - p0[1];
    const l = Math.hypot(ex, ey) || 1;
    const nx = ey / l, ny = -ex / l;
    pos.push(p0[0], p0[1], hd, p0[0], p0[1], -hd, p1[0], p1[1], -hd, p1[0], p1[1], hd);
    for (let k = 0; k < 4; k++) nrm.push(nx, ny, 0);
    uv.push(0, 0, 0, 1, 1, 1, 1, 0);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    base += 4;
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}

// ── Procedural 3D Volumetric Fire Plume, Ridged Anime Crown, Spiral Helix Tube & Torus Ring ──
function buildFirePlume(segU = 44, segV = 34, rStart = 0.62, rEnd = 1.38, tipTaper = 0.25, ridges = 0, ridgeAmp = 0) {
  const pos = [], uv = [], idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = exact mouth opening width, 1 = far front tip toward camera (+Z)
    const baseR = lerp(rStart, rEnd, Math.pow(v, 0.72));
    const tipClose = tipTaper > 0 ? (1.0 - Math.pow(clamp((v - 0.70) / 0.30, 0, 1), 1.8) * (1.0 - tipTaper)) : 1.0;
    const z = v;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const phi = u * Math.PI * 2;
      let r = baseR * tipClose;
      if (ridges > 0 && ridgeAmp > 0) {
        const env = Math.sin(v * Math.PI);
        r *= 1.0 + ridgeAmp * Math.cos(phi * ridges + v * 2.2) * env;
      }
      pos.push(Math.cos(phi) * r, Math.sin(phi) * r, z);
      uv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

function buildHelixTube(turns = 2.35, lenSegs = 86, tubeSegs = 10, rStart = 0.20, rEnd = 0.96, tubeR0 = 0.042, tubeR1 = 0.082) {
  const pos = [], nrm = [], uv = [], idx = [];
  const center = v => {
    const ang = v * turns * Math.PI * 2;
    const R = lerp(rStart, rEnd, Math.pow(v, 0.78));
    return [Math.cos(ang) * R, Math.sin(ang) * R, v];
  };
  for (let iv = 0; iv <= lenSegs; iv++) {
    const v = iv / lenSegs;
    const p = center(v);
    const pNext = center(Math.min(1, v + 0.008));
    const pPrev = center(Math.max(0, v - 0.008));
    let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;

    // Radial outward direction roughly from Z axis gives twist-free Frenet frame around cone
    let rx = p[0], ry = p[1], rz = 0;
    const rl = Math.hypot(rx, ry) || 1;
    rx /= rl; ry /= rl;
    // Orthogonalize N against T
    const dotRT = rx * tx + ry * ty + rz * tz;
    let nx = rx - tx * dotRT, ny = ry - ty * dotRT, nz = rz - tz * dotRT;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    // Binormal B = T x N
    const bx = ty * nz - tz * ny;
    const by = tz * nx - tx * nz;
    const bz = tx * ny - ty * nx;

    // Taper smoothly at mouth start & far tip
    const endTap = Math.sin(clamp(v, 0.01, 0.99) * Math.PI);
    const rad = lerp(tubeR0, tubeR1, v) * (0.35 + 0.65 * Math.pow(endTap, 0.4));

    for (let iu = 0; iu <= tubeSegs; iu++) {
      const u = iu / tubeSegs;
      const th = u * Math.PI * 2;
      const ca = Math.cos(th), sa = Math.sin(th);
      const vx = nx * ca + bx * sa;
      const vy = ny * ca + by * sa;
      const vz = nz * ca + bz * sa;
      pos.push(p[0] + vx * rad, p[1] + vy * rad, p[2] + vz * rad);
      nrm.push(vx, vy, vz);
      uv.push(u, v);
    }
  }
  const stride = tubeSegs + 1;
  for (let iv = 0; iv < lenSegs; iv++) {
    for (let iu = 0; iu < tubeSegs; iu++) {
      const a = iv * stride + iu;
      idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}

function buildLaserBeam(segU = 32, segV = 28, r0 = 0.14, r1 = 0.44) {
  // Smooth continuous 3D volumetric beam extending straight forward along +Z (0 -> 1)
  const pos = [], uv = [], idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const r = lerp(r0, r1, Math.pow(v, 0.85));
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const phi = u * Math.PI * 2;
      pos.push(Math.cos(phi) * r, Math.sin(phi) * r, v);
      uv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

// ── Procedural 3D Backward Snapback Cap, Chunky Dreadlocks & Sculpted 3D Dental Arch Grillz ──
function buildCapDome(segU = 68, segV = 26) {
  // Smooth fuller Pixar-style 6-panel baseball cap dome (y = 0 at clean brow rim, y = 1.06 at apex)
  const pos = [], uv = [], idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = apex, 1 = bottom rim
    const th = v * (Math.PI * 0.50);
    const sinT = Math.sin(th), cosT = Math.cos(th);
    const y = Math.pow(cosT, 0.82) * 1.06;
    const rFactor = Math.pow(sinT, 0.72);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const phi = u * Math.PI * 2;
      // Front (+Z) is at u = 0.25 (sin=1, -cos=0)
      const x = -Math.cos(phi) * rFactor * 1.15;
      const z = Math.sin(phi) * rFactor * 1.16;
      pos.push(x, y, z);
      uv.push(u, v);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * stride + iu;
      idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

function buildCapVisor(segU = 34, segV = 12) {
  // Thick 3D rounded baseball visor extending BACKWARD (-Z) from rear of cap!
  const pos = [], uv = [], idx = [];
  const halfT = 0.036;
  const pt = (u, v, top) => {
    const ang = lerp(-Math.PI * 0.46, Math.PI * 0.46, u);
    const rIn = 1.04;
    const rOut = 1.04 + 0.96 * Math.pow(Math.cos(ang), 0.72);
    const r = lerp(rIn, rOut, v);
    const x = Math.sin(ang) * r;
    const z = -Math.cos(ang) * r; // extends backward along -Z!
    // Gentle curved visor arch across width + subtle sport rise at back edge
    const archY = -0.055 * (x * x) + v * 0.04;
    const edgeRound = v > 0.85 ? Math.sqrt(Math.max(0.05, 1.0 - Math.pow((v - 0.85) / 0.15, 2))) : 1.0;
    const y = archY + (top ? 1 : -1) * halfT * edgeRound;
    return [x, y, z];
  };
  // Top & bottom surfaces stitched along outer lip
  const stride = segU + 1;
  const addSurf = (top, flip) => {
    const base = pos.length / 3;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const p = pt(u, v, top);
        pos.push(p[0], p[1], p[2]);
        uv.push(u, v);
      }
    }
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = base + iv * stride + iu;
        if (!flip) idx.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
        else idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
  };
  addSurf(true, false);
  addSurf(false, true);
  // Outer rounded visor rim strip
  const topEdge = segV * stride;
  const botEdge = (segV + 1) * stride + segV * stride;
  for (let iu = 0; iu < segU; iu++) {
    const t0 = topEdge + iu, t1 = t0 + 1;
    const b0 = botEdge + iu, b1 = b0 + 1;
    idx.push(t0, b0, t1, t1, b0, b1);
  }
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

function buildDreadStrand(lenSegs = 24, radSegs = 12) {
  // Chunky organic 3D dreadlock: tapered root tucked smoothly INSIDE cap, curving gracefully outward around cheeks!
  const pos = [], uv = [], idx = [];
  for (let iv = 0; iv <= lenSegs; iv++) {
    const v = iv / lenSegs;
    // Smoothly taper top root (v < 0.16) so it hides cleanly inside cap rim, full chunky body, rounded tip!
    const rootTaper = v < 0.16 ? lerp(0.45, 1.0, v / 0.16) : 1.0;
    let r = 0.138 * rootTaper * (1.0 - v * 0.14);
    if (v > 0.86) {
      const tv = (v - 0.86) / 0.14;
      r *= Math.sqrt(Math.max(0.002, 1.0 - tv * tv));
    }
    // Gentle organic twisted loc contour (smooth, not overly bulbous)
    r *= 1.0 + 0.065 * Math.sin(v * 18.0);
    const cy = -v;
    // Slight natural outward +S curve so side dreadlocks hug cleanly OUTSIDE cheeks!
    const cx = Math.sin(v * Math.PI * 0.85) * 0.14 + v * 0.06;
    const cz = Math.sin(v * Math.PI * 0.9) * 0.04;
    for (let iu = 0; iu <= radSegs; iu++) {
      const u = iu / radSegs;
      const phi = u * Math.PI * 2;
      const twist = phi + v * 4.6;
      const lobe = 1.0 + 0.05 * Math.cos(twist * 3.0);
      pos.push(cx + Math.cos(phi) * r * lobe, cy, cz + Math.sin(phi) * r * lobe);
      uv.push(u, v * 2.0);
    }
  }
  const stride = radSegs + 1;
  for (let iv = 0; iv < lenSegs; iv++) {
    for (let iu = 0; iu < radSegs; iu++) {
      const a = iv * stride + iu;
      idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

function buildDentalArch(isUpper = true) {
  // True 3D sculpted horseshoe dental arch of individual beveled metallic tooth caps!
  const pos = [], uv = [], idx = [];
  const specs = isUpper
    ? [
        { ang: -0.92, w: 0.080, h: 0.122, fang: 0.0 },
        { ang: -0.64, w: 0.088, h: 0.148, fang: 0.26 }, // left canine
        { ang: -0.37, w: 0.084, h: 0.132, fang: 0.0 },
        { ang: -0.125, w: 0.098, h: 0.144, fang: 0.0 }, // central incisor L
        { ang:  0.125, w: 0.098, h: 0.144, fang: 0.0 }, // central incisor R
        { ang:  0.37, w: 0.084, h: 0.132, fang: 0.0 },
        { ang:  0.64, w: 0.088, h: 0.148, fang: 0.26 }, // right canine
        { ang:  0.92, w: 0.080, h: 0.122, fang: 0.0 },
      ]
    : [
        { ang: -0.76, w: 0.074, h: 0.112, fang: 0.14 },
        { ang: -0.46, w: 0.074, h: 0.114, fang: 0.0 },
        { ang: -0.155, w: 0.078, h: 0.116, fang: 0.0 },
        { ang:  0.155, w: 0.078, h: 0.116, fang: 0.0 },
        { ang:  0.46, w: 0.074, h: 0.114, fang: 0.0 },
        { ang:  0.76, w: 0.074, h: 0.112, fang: 0.14 },
      ];

  const archRx = isUpper ? 0.44 : 0.39;
  const archRz = isUpper ? 0.34 : 0.30;
  const depth = isUpper ? 0.078 : 0.068;
  const segU = 14, segV = 10;

  for (const sp of specs) {
    const base = pos.length / 3;
    const cx = Math.sin(sp.ang) * archRx;
    const cz = Math.cos(sp.ang) * archRz - archRz; // front incisors sit at z = 0, premolars curve BACK into -Z!
    const ca = Math.cos(sp.ang), sa = Math.sin(sp.ang);
    const signY = isUpper ? -1 : 1; // upper hangs downward from gum, lower rises upward

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0 = gum root, 1 = biting edge
      const th = v * Math.PI;
      const sinT = Math.sin(th), cosT = Math.cos(th);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const phi = u * Math.PI * 2;
        const cp = Math.cos(phi), sphi = Math.sin(phi);
        // Pillowed superellipsoid tooth volume (distinct crisp rounded crown corners + convex labial face!)
        const sx = Math.sign(cp) * Math.pow(Math.abs(cp), 0.56) * Math.pow(Math.max(0.001, sinT), 0.62);
        const sz = Math.sign(sphi) * Math.pow(Math.abs(sphi), 0.58) * Math.pow(Math.max(0.001, sinT), 0.65);
        let sy = cosT;
        // Subtle canine fang tip extension near biting edge
        const fangBoost = sp.fang > 0 ? Math.max(0, 1.0 - Math.abs(sx) * 1.35) * sp.fang * Math.max(0, -sy * signY) : 0;
        const lx = sx * (sp.w * 0.52);
        const ly = (sy * 0.5 - 0.5 * signY) * sp.h + signY * fangBoost * sp.h;
        // Slightly fuller convex outer labial face (+z)
        const lz = sz * (depth * 0.55) + (sz > 0 ? 0.012 : 0);

        // Orient tooth tangent to the 3D horseshoe dental arch!
        const wx = cx + lx * ca + lz * sa;
        const wz = cz - lx * sa + lz * ca;
        pos.push(wx, ly, wz);
        uv.push(u, v);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = base + iv * stride + iu;
        idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
      }
    }
  }
  const pArr = new Float32Array(pos), iArr = new Uint32Array(idx);
  return { pos: pArr, nrm: computeNormals(pArr, iArr), uv: new Float32Array(uv), idx: iArr };
}

// ── Procedural Canvas Textures for Streetwear Knit, Cotton Canvas & Emblems ──
function drawCrossedArrows2D(c, x, y, r, col = '#141416') {
  c.save();
  c.translate(x, y);
  c.strokeStyle = col;
  c.fillStyle = col;
  c.lineWidth = Math.max(3, r * 0.24);
  c.lineCap = 'square';
  c.beginPath();
  c.moveTo(-r * 0.78, -r * 0.78); c.lineTo(r * 0.78, r * 0.78);
  c.moveTo(r * 0.78, -r * 0.78); c.lineTo(-r * 0.78, r * 0.78);
  c.stroke();
  const head = r * 0.44;
  for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const hx = dx * r * 0.94, hy = dy * r * 0.94;
    c.beginPath();
    c.moveTo(hx, hy);
    c.lineTo(hx - dx * head, hy);
    c.lineTo(hx, hy - dy * head);
    c.closePath();
    c.fill();
  }
  c.restore();
}

export class AR3DEngine {
  constructor() {
    this.ready = false;
    this.failed = false;
    this.domElement = null;
    this.gl = null;
    this.prog = null;
    this.u = {};
    this.fireProg = null;
    this.uf = {};
    this.emberProg = null;
    this.ue = {};
    this.emberVao = null;
    this.emberCount = 180;

    this.projMat = null;
    this.viewMat = null;
    this.camPos = [0, 0, 1179];

    this.meshes = {};
    this.tex = {};

    // Spring-damped inertia physics for 3D dreadlocks swing
    this._dreadPhys = { prevYaw: 0, prevRoll: 0, swayX: 0, swayZ: 0, velX: 0, velZ: 0, prevT: 0 };

    this._init();
  }

  _init() {
    try {
      const cv = document.createElement('canvas');
      cv.width = STAGE_W;
      cv.height = STAGE_H;
      const gl = cv.getContext('webgl2', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
      });
      if (!gl) { this.failed = true; return; }
      this.domElement = cv;
      this.gl = gl;

      // Compile GLSL 300 ES Shaders helper
      const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          throw new Error(gl.getShaderInfoLog(s));
        }
        return s;
      };
      const linkProg = (vsSrc, fsSrc) => {
        const p = gl.createProgram();
        gl.attachShader(p, compile(gl.VERTEX_SHADER, vsSrc));
        gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(p));
        }
        return p;
      };

      // 1. Studio PBR Program
      this.prog = linkProg(VS_SRC, FS_SRC);
      const uNames = [
        'uProj', 'uView', 'uModel', 'uHeadInv', 'uCamPos',
        'uBaseColor', 'uEmissive', 'uMetal', 'uRough', 'uClearcoat', 'uAlpha', 'uEnvGain', 'uBumpScale',
        'uUseColorMap', 'uUseBumpMap', 'uUseAlphaMap', 'uMaskShadow',
        'uColorMap', 'uBumpMap', 'uAlphaMap',
      ];
      for (const n of uNames) this.u[n] = gl.getUniformLocation(this.prog, n);

      // 2. True 3D Volumetric Perspective Fire / Anime / Plasma Program
      this.fireReady = false;
      try {
        this.fireProg = linkProg(FIRE_VS_SRC, FIRE_FS_SRC);
        const ufNames = [
          'uProj', 'uView', 'uModel', 'uCamPos', 'uTime', 'uDisplace', 'uFlowSpeed', 'uTwist',
          'uFlameColor', 'uHotColor', 'uAlpha', 'uRimExp', 'uSeed', 'uMode',
        ];
        for (const n of ufNames) this.uf[n] = gl.getUniformLocation(this.fireProg, n);

        // 3. True 3D Perspective Bokeh Ember / Spark Particle Program
        this.emberProg = linkProg(EMBER_VS_SRC, EMBER_FS_SRC);
        const ueNames = [
          'uProj', 'uView', 'uModel', 'uTime', 'uPower', 'uSize', 'uDensity', 'uCamZ',
          'uParticleColor', 'uFlameColor', 'uStyle',
        ];
        for (const n of ueNames) this.ue[n] = gl.getUniformLocation(this.emberProg, n);
        this.fireReady = true;
      } catch (fireErr) {
        console.error('WebGL2 3D Flame shader compile/link failed:', fireErr);
        this.fireError = String(fireErr);
      }

      // Pixel-exact perspective camera (at z = 0, 1 world unit === 1 pixel!)
      const fovRad = (34 * Math.PI) / 180;
      const camZ = (STAGE_H * 0.5) / Math.tan(fovRad * 0.5);
      this.camPos = [0, 0, camZ];
      this.projMat = mat4Perspective(fovRad, STAGE_W / STAGE_H, 20, 4500);
      this.viewMat = mat4TRSYXZ(0, 0, -camZ, 0, 0, 0, 1, 1, 1);

      this._buildAllTextures();
      this._buildAllMeshes();

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      this.ready = true;
      window.__AR3D_STATUS = { ready: true, fireReady: this.fireReady, fireError: this.fireError || null };
    } catch (err) {
      console.error('Native WebGL2 3D AR init failed (using 2D fallback):', err);
      this.failed = true;
      window.__AR3D_STATUS = { ready: false, fireReady: false, error: String(err) };
    }
  }

  _uploadMesh(data) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const bindBuf = (loc, arr, size) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    };
    bindBuf(0, data.pos, 3);
    bindBuf(1, data.nrm, 3);
    bindBuf(2, data.uv, 2);

    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.idx, gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return { vao, count: data.idx.length };
  }

  _uploadTexture(canvas, wrapS = true, wrapT = false) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return t;
  }

  _buildAllTextures() {
    // 1. Ribbed Cream Wool Knit Balaclava (Color + Bump + Exact 3D Eye-Hole Cutout Alpha!)
    {
      const W = 1024, H = 512;
      const colCv = document.createElement('canvas'); colCv.width = W; colCv.height = H;
      const bmpCv = document.createElement('canvas'); bmpCv.width = W; bmpCv.height = H;
      const alpCv = document.createElement('canvas'); alpCv.width = W; alpCv.height = H;
      const cc = colCv.getContext('2d'), bc = bmpCv.getContext('2d'), ac = alpCv.getContext('2d');

      const ribs = 180;
      const rw = W / ribs;
      for (let i = 0; i < ribs; i++) {
        const x = i * rw;
        const gc = cc.createLinearGradient(x, 0, x + rw, 0);
        gc.addColorStop(0.0, '#cfc7b9');
        gc.addColorStop(0.45, '#f4efe6');
        gc.addColorStop(0.85, '#e2dcd0');
        gc.addColorStop(1.0, '#c8c0b1');
        cc.fillStyle = gc; cc.fillRect(x, 0, rw + 0.5, H);

        const gb = bc.createLinearGradient(x, 0, x + rw, 0);
        gb.addColorStop(0.0, '#181818');
        gb.addColorStop(0.45, '#f2f2f2');
        gb.addColorStop(0.85, '#888888');
        gb.addColorStop(1.0, '#141414');
        bc.fillStyle = gb; bc.fillRect(x, 0, rw + 0.5, H);
      }
      bc.fillStyle = 'rgba(0,0,0,0.22)';
      cc.fillStyle = 'rgba(115,105,90,0.06)';
      for (let y = 0; y < H; y += 5) { bc.fillRect(0, y, W, 1.5); cc.fillRect(0, y, W, 1.2); }

      // Exact mathematical 3D eye-hole cutout alphaMap matching buildSphere() coordinates!
      ac.fillStyle = '#ffffff'; ac.fillRect(0, 0, W, H);
      const img = ac.getImageData(0, 0, W, H), d = img.data;
      for (let py = 0; py < H; py++) {
        const v = (py + 0.5) / H, th = v * Math.PI, sinT = Math.sin(th);
        const yU = Math.cos(th) * 1.28;
        if (yU < -0.25 || yU > 0.75) continue;
        for (let px = 0; px < W; px++) {
          const u = (px + 0.5) / W, phi = u * Math.PI * 2;
          const zU = Math.sin(phi) * sinT;
          if (zU < 0.35) continue;
          const xU = -Math.cos(phi) * sinT * 1.15;
          const dL = Math.pow((xU + 0.49) / 0.35, 2) + Math.pow((yU - 0.22) / 0.30, 2);
          const dR = Math.pow((xU - 0.49) / 0.35, 2) + Math.pow((yU - 0.22) / 0.30, 2);
          const dm = Math.min(dL, dR);
          if (dm < 1.0) {
            const val = Math.round(clamp((dm - 0.85) / 0.15, 0, 1) * 255);
            const idx = (py * W + px) * 4;
            d[idx] = d[idx + 1] = d[idx + 2] = val;
          }
        }
      }
      ac.putImageData(img, 0, 0);

      this.tex.knitColor = this._uploadTexture(colCv, true, false);
      this.tex.knitBump  = this._uploadTexture(bmpCv, true, false);
      this.tex.knitAlpha = this._uploadTexture(alpCv, true, false);
    }

    // 2. Cream Cotton Canvas Bucket Hat Crown (with bold Crossed-Arrows ✕ + "OFF-BEAT™" on front u=0.5!)
    {
      const W = 1024, H = 512;
      const colCv = document.createElement('canvas'); colCv.width = W; colCv.height = H;
      const bmpCv = document.createElement('canvas'); bmpCv.width = W; bmpCv.height = H;
      const cc = colCv.getContext('2d'), bc = bmpCv.getContext('2d');

      cc.fillStyle = '#ece6db'; cc.fillRect(0, 0, W, H);
      bc.fillStyle = '#808080'; bc.fillRect(0, 0, W, H);
      cc.fillStyle = 'rgba(120,110,96,0.05)';
      bc.fillStyle = 'rgba(255,255,255,0.16)';
      for (let x = 0; x < W; x += 4) { cc.fillRect(x, 0, 1.5, H); bc.fillRect(x, 0, 1.5, H); }
      bc.fillStyle = 'rgba(0,0,0,0.16)';
      for (let y = 0; y < H; y += 4) { cc.fillRect(0, y, W, 1.2); bc.fillRect(0, y, W, 1.2); }

      // 4 Vertical canvas panel seams + twin top-stitches
      for (let k = 0; k < 4; k++) {
        const sx = ((k * 0.25 + 0.125) % 1) * W;
        cc.strokeStyle = 'rgba(118,108,94,0.44)'; cc.lineWidth = 2; cc.setLineDash([7, 5]);
        cc.beginPath(); cc.moveTo(sx - 5, 0); cc.lineTo(sx - 5, H); cc.moveTo(sx + 5, 0); cc.lineTo(sx + 5, H); cc.stroke();
        bc.strokeStyle = '#282828'; bc.lineWidth = 3;
        bc.beginPath(); bc.moveTo(sx, 0); bc.lineTo(sx, H); bc.stroke();
      }
      cc.setLineDash([]);

      // Front center on vertical bucket crown wall (v = 0.50..1.00 maps cleanly to the side wall below top shoulder!)
      drawCrossedArrows2D(cc, W * 0.5, H * 0.67, 46, '#141416');
      cc.font = '800 38px "Avenir Next", "Helvetica Neue", system-ui, sans-serif';
      cc.textAlign = 'center'; cc.textBaseline = 'middle';
      cc.fillStyle = '#141416';
      cc.fillText('OFF-BEAT™', W * 0.5, H * 0.87);

      this.tex.hatCrownColor = this._uploadTexture(colCv, true, false);
      this.tex.hatCrownBump  = this._uploadTexture(bmpCv, true, false);
    }

    // 3. Bucket Hat Brim (7 concentric canvas top-stitching rings around 360°!)
    {
      const W = 512, H = 256;
      const colCv = document.createElement('canvas'); colCv.width = W; colCv.height = H;
      const bmpCv = document.createElement('canvas'); bmpCv.width = W; bmpCv.height = H;
      const cc = colCv.getContext('2d'), bc = bmpCv.getContext('2d');
      cc.fillStyle = '#e9e3d7'; cc.fillRect(0, 0, W, H);
      bc.fillStyle = '#808080'; bc.fillRect(0, 0, W, H);
      for (let row = 1; row <= 7; row++) {
        const y = (row / 8) * H;
        cc.strokeStyle = 'rgba(115,105,92,0.52)'; cc.lineWidth = 2.4; cc.setLineDash([9, 5]);
        cc.beginPath(); cc.moveTo(0, y); cc.lineTo(W, y); cc.stroke();
        bc.strokeStyle = '#222222'; bc.lineWidth = 3.5; bc.setLineDash([9, 5]);
        bc.beginPath(); bc.moveTo(0, y); bc.lineTo(W, y); bc.stroke();
      }
      this.tex.hatBrimColor = this._uploadTexture(colCv, true, false);
      this.tex.hatBrimBump  = this._uploadTexture(bmpCv, true, false);
    }

    // 4. White Street Shades Temple Logo (✕)
    {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96;
      const c = cv.getContext('2d');
      c.fillStyle = '#f2ede3'; c.fillRect(0, 0, 256, 96);
      drawCrossedArrows2D(c, 58, 48, 22, '#141416');
      this.tex.templeLogo = this._uploadTexture(cv, false, false);
    }

    // 5. Silver "OFF-BEAT" Bar Tag & Gold "$" Medallion Front Textures
    const mkBadge = (text, bg0, bg1, fg, fontSize) => {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
      const c = cv.getContext('2d');
      const gr = c.createRadialGradient(96, 86, 12, 128, 128, 132);
      gr.addColorStop(0, bg0); gr.addColorStop(1, bg1);
      c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
      c.font = `900 ${fontSize}px "Avenir Next", system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = fg;
      c.fillText(text, 128, 134);
      return this._uploadTexture(cv, false, false);
    };
    this.tex.silverTag = mkBadge('OFF-BEAT', '#f5f8fc', '#9aa6b5', '#10141c', 54);
    this.tex.goldDollar = mkBadge('$', '#fff5b8', '#b8710a', '#1b1102', 152);

    // 6. Vibrant Sky-Blue Backward Snapback Cap Texture (6-panel stitched twill + front keyhole arch!)
    {
      const W = 1024, H = 512;
      const colCv = document.createElement('canvas'); colCv.width = W; colCv.height = H;
      const bmpCv = document.createElement('canvas'); bmpCv.width = W; bmpCv.height = H;
      const cc = colCv.getContext('2d'), bc = bmpCv.getContext('2d');

      const cg = cc.createLinearGradient(0, 0, 0, H);
      cg.addColorStop(0.0, '#44b2ff');
      cg.addColorStop(0.55, '#2d99f0');
      cg.addColorStop(1.0, '#2082d9');
      cc.fillStyle = cg; cc.fillRect(0, 0, W, H);
      bc.fillStyle = '#808080'; bc.fillRect(0, 0, W, H);

      // Subtle diagonal cotton cap twill weave
      cc.fillStyle = 'rgba(255,255,255,0.035)';
      bc.fillStyle = 'rgba(255,255,255,0.12)';
      for (let x = 0; x < W; x += 4) { cc.fillRect(x, 0, 1.5, H); bc.fillRect(x, 0, 1.5, H); }

      // 6 vertical curved cap panel top-stitch seams
      for (let k = 0; k < 6; k++) {
        const sx = ((k / 6 + 0.083) % 1) * W;
        cc.strokeStyle = 'rgba(12, 68, 128, 0.36)'; cc.lineWidth = 2; cc.setLineDash([7, 5]);
        cc.beginPath(); cc.moveTo(sx - 4, 0); cc.lineTo(sx - 4, H); cc.moveTo(sx + 4, 0); cc.lineTo(sx + 4, H); cc.stroke();
        bc.strokeStyle = '#323232'; bc.lineWidth = 3;
        bc.beginPath(); bc.moveTo(sx, 0); bc.lineTo(sx, H); bc.stroke();
      }
      cc.setLineDash([]);

      // Subtle tight snapback keyhole recess right behind the coral-red forehead strap (u = 0.25 -> x = W * 0.25)
      const kx = W * 0.25;
      cc.fillStyle = '#1b5080';
      cc.beginPath();
      cc.arc(kx, H * 0.97, W * 0.040, Math.PI, 0, false);
      cc.lineTo(kx + W * 0.040, H);
      cc.lineTo(kx - W * 0.040, H);
      cc.closePath();
      cc.fill();

      this.tex.capColor = this._uploadTexture(colCv, true, false);
      this.tex.capBump  = this._uploadTexture(bmpCv, true, false);
    }

    // 7. Chunky Warm Dark-Chocolate Dreadlocks Seamlessly Tileable Twisted Braid Texture + Bump
    {
      const W = 256, H = 256;
      const colCv = document.createElement('canvas'); colCv.width = W; colCv.height = H;
      const bmpCv = document.createElement('canvas'); bmpCv.width = W; bmpCv.height = H;
      const cc = colCv.getContext('2d'), bc = bmpCv.getContext('2d');

      // Uniform warm espresso-chocolate base (100% seamless vertically — ZERO horizontal band seams!)
      cc.fillStyle = '#472f22'; cc.fillRect(0, 0, W, H);
      bc.fillStyle = '#808080'; bc.fillRect(0, 0, W, H);

      // Exact periodic diagonal twisted loc strands (period = 32px in both X & Y -> zero tile seam!)
      const step = 32;
      for (let i = -H; i < W + H; i += step) {
        cc.strokeStyle = 'rgba(28, 15, 9, 0.42)'; cc.lineWidth = 7;
        cc.beginPath(); cc.moveTo(i, 0); cc.lineTo(i + H, H); cc.stroke();
        cc.strokeStyle = 'rgba(128, 90, 66, 0.25)'; cc.lineWidth = 4;
        cc.beginPath(); cc.moveTo(i + 10, 0); cc.lineTo(i + 10 + H, H); cc.stroke();

        bc.strokeStyle = '#242424'; bc.lineWidth = 7;
        bc.beginPath(); bc.moveTo(i, 0); bc.lineTo(i + H, H); bc.stroke();
        bc.strokeStyle = '#dcdcdc'; bc.lineWidth = 5;
        bc.beginPath(); bc.moveTo(i + 11, 0); bc.lineTo(i + 11 + H, H); bc.stroke();
      }
      this.tex.dreadColor = this._uploadTexture(colCv, true, true);
      this.tex.dreadBump  = this._uploadTexture(bmpCv, true, true);
    }
  }

  _buildAllMeshes() {
    // ── A. 3D Streetwear Balaclava + Bucket Hat + White Shades + Silver Chain ──
    this.meshes.balaclava = this._uploadMesh(buildSphere(68, 48, (x, y, z) => {
      const jawTaper = y < 0 ? 1.0 - Math.pow(-y, 1.55) * 0.16 : 1.0;
      let sx = x * 1.15 * jawTaper;
      let sy = y * 1.28;
      let sz = z * 1.08 * (y < -0.2 ? 0.94 : 1.0);
      // Sculpted 3D nose ridge underneath knitted fabric
      if (z > 0.45) {
        const np = Math.exp(-(sx * sx) / 0.065 - Math.pow(sy + 0.08, 2) / 0.085);
        sz += np * 0.17;
      }
      return [sx, sy, sz];
    }));
    this.meshes.eyeHem   = this._uploadMesh(buildTorus(0.32, 0.048, 34, 14, [1.08, 0.92, 0.72]));
    this.meshes.neckFold = this._uploadMesh(buildTorus(0.75, 0.145, 44, 16, [1.05, 0.92, 0.80]));
    this.meshes.neckCore = this._uploadMesh(buildLathe([[0.64, 0.32], [0.76, -0.32]], 36));

    // 3D Tapered Flat-Top Canvas Bucket Hat Crown (including flat softly rounded top lid!)
    this.meshes.hatCrown = this._uploadMesh(buildLathe([
      [0.01, 0.96],
      [0.86, 0.95],
      [0.95, 0.88],
      [1.04, 0.48],
      [1.18, 0.00],
    ], 64));

    // 3D Flaring Slanted Stitched Canvas Bucket Brim with natural subtle organic cotton wave!
    const brimProfile = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      brimProfile.push([lerp(1.16, 1.76, u), -Math.pow(u, 1.18) * 0.46]);
    }
    this.meshes.hatBrim = this._uploadMesh(buildLathe(brimProfile, 68, (x, y, z, u, v, phi) => [
      x, y - Math.cos(phi * 2) * 0.042 * v, z,
    ]));

    // 3D Off-White Slim Rectangular Streetwear Shades (Left/Right beveled rims + bridge + lenses + temple arms!)
    const makeRectLoop = (cx, cy, hw, hh, r, N = 40) => {
      const pts = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        // Superellipse p=5 gives ultra-clean rounded rectangle!
        const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.34) * hw;
        const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.34) * hh;
        pts.push([cx + sx, cy + sy]);
      }
      return pts;
    };
    const wOutL = makeRectLoop(-0.56, 0, 0.50, 0.245, 0.08, 44);
    const wInnL = makeRectLoop(-0.56, 0, 0.41, 0.168, 0.06, 44);
    const wOutR = makeRectLoop( 0.56, 0, 0.50, 0.245, 0.08, 44);
    const wInnR = makeRectLoop( 0.56, 0, 0.41, 0.168, 0.06, 44);
    this.meshes.wRimL  = this._uploadMesh(buildBeveledLensRim(wOutL, wInnL, 0.14, 0.032, 2.35, 1.14));
    this.meshes.wRimR  = this._uploadMesh(buildBeveledLensRim(wOutR, wInnR, 0.14, 0.032, 2.35, 1.14));
    this.meshes.wLensL = this._uploadMesh(buildCurvedLens(wInnL, 2.35, 1.11));
    this.meshes.wLensR = this._uploadMesh(buildCurvedLens(wInnR, 2.35, 1.11));
    this.meshes.wBridge = this._uploadMesh(buildBox(0.32, 0.13, 0.13));
    this.meshes.wArm    = this._uploadMesh(buildBox(0.085, 0.19, 1.38));

    // ── B. 🕶️ 3D Liquid-Chrome Spiked Y2K Wraparound Cyber Shades ──
    const makeSpikeLoop = (s, scale = 1.0, N = 48) => {
      const pts = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        // Aggressive upswept cat-eye speed curve (outer corner flared sharply upward!)
        const rx = 0.48 * scale;
        const ry = 0.27 * scale;
        let lx = ca * rx;
        let ly = sa * ry;
        // Sweep outer edge boldly upward & taper inner nose edge
        const outerFactor = clamp((s * lx + rx) / (2 * rx), 0, 1);
        ly += Math.pow(outerFactor, 1.55) * 0.24 * scale;
        if (sa < 0) ly *= 0.88 + outerFactor * 0.12;
        pts.push([s * 0.62 + lx, ly - 0.04]);
      }
      return pts;
    };
    const cOutL = makeSpikeLoop(-1, 1.18, 48), cInnL = makeSpikeLoop(-1, 0.90, 48);
    const cOutR = makeSpikeLoop( 1, 1.18, 48), cInnR = makeSpikeLoop( 1, 0.90, 48);
    this.meshes.cRimL  = this._uploadMesh(buildBeveledLensRim(cOutL, cInnL, 0.12, 0.038, 1.88, 1.06));
    this.meshes.cRimR  = this._uploadMesh(buildBeveledLensRim(cOutR, cInnR, 0.12, 0.038, 1.88, 1.06));
    this.meshes.cLensL = this._uploadMesh(buildCurvedLens(cInnL, 1.88, 1.04));
    this.meshes.cLensR = this._uploadMesh(buildCurvedLens(cInnR, 1.88, 1.04));
    this.meshes.cBridge = this._uploadMesh(buildBox(0.30, 0.12, 0.11));
    this.meshes.cArm    = this._uploadMesh(buildBox(0.062, 0.14, 1.16));
    // Sculpted 3D Diamond-Section Liquid-Chrome Wing Blade Spikes!
    this.meshes.spikeBlade = this._uploadMesh(buildBladeSpike(
      [[0, 0.085, 0], [0, 0, 0.06], [0, -0.085, 0], [0, 0, -0.06]],
      [0.44, 0.14, -0.14]
    ));

    // ── C. 🥽 3D Sculpted Brushed-Silver Aerodynamic Y2K Speed Shades ──
    const makeSpeedLoop = (s, thick = false, N = 48) => {
      const pts = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const rx = thick ? 0.58 : 0.44;
        const ry = thick ? 0.32 : 0.21;
        let lx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.72) * rx;
        let ly = Math.sign(sa) * Math.pow(Math.abs(sa), 0.78) * ry;
        const outerFactor = clamp((s * lx + rx) / (2 * rx), 0, 1);
        ly += Math.pow(outerFactor, 1.4) * (thick ? 0.13 : 0.10);
        pts.push([s * 0.64 + lx, ly - 0.03]);
      }
      return pts;
    };
    const sOutL = makeSpeedLoop(-1, true, 48),  sInnL = makeSpeedLoop(-1, false, 48);
    const sOutR = makeSpeedLoop( 1, true, 48),  sInnR = makeSpeedLoop( 1, false, 48);
    this.meshes.sRimL  = this._uploadMesh(buildBeveledLensRim(sOutL, sInnL, 0.16, 0.052, 1.66, 1.08));
    this.meshes.sRimR  = this._uploadMesh(buildBeveledLensRim(sOutR, sInnR, 0.16, 0.052, 1.66, 1.08));
    this.meshes.sLensL = this._uploadMesh(buildCurvedLens(sInnL, 1.66, 1.05));
    this.meshes.sLensR = this._uploadMesh(buildCurvedLens(sInnR, 1.66, 1.05));
    this.meshes.sBridge = this._uploadMesh(buildBox(0.32, 0.16, 0.15));
    this.meshes.sArm    = this._uploadMesh(buildBox(0.095, 0.20, 1.16));

    // ── D. 👑 3D 360° Royal Metallic Gold Hip-Hop Crown + Faceted 3D Gems ──
    const crownProfile = [
      [0.925, -0.335], [0.95, -0.10], [0.98, 0.08], [1.02, 0.24], [1.06, 0.34],
    ];
    this.meshes.crownBand = this._uploadMesh(buildLathe(crownProfile, 96, (x, y, z, u, v, phi) => {
      if (v > 0.32) {
        // phi = PI is front (+Z) in buildLathe!
        const dFront = Math.atan2(Math.sin(phi - Math.PI), Math.cos(phi - Math.PI));
        const spires = Math.pow(Math.abs(Math.cos(dFront * 3.5)), 1.65);
        const frontTall = Math.exp(-(dFront * dFront) / 0.65) * 0.24;
        y += (spires * 0.36 + frontTall) * ((v - 0.32) / 0.68);
      }
      return [x, y, z];
    }));
    // Sculpted outward-facing 3D gold base rim molding (with CULL_FACE=BACK, rear half never leaks beneath forehead!)
    const crownRimProfile = [];
    const rimSteps = 12;
    for (let i = 0; i <= rimSteps; i++) {
      const th = -0.27 * Math.PI + (i / rimSteps) * (0.63 * Math.PI); // -48.6° .. +64.8°
      crownRimProfile.push([0.934 + Math.cos(th) * 0.078, -0.292 + Math.sin(th) * 0.074]);
    }
    crownRimProfile.push([0.918, -0.222]); // tucks seamlessly into crownBand wall
    this.meshes.crownRim = this._uploadMesh(buildLathe(crownRimProfile, 96));
    this.meshes.gem      = this._uploadMesh(buildOctahedron(0.115, [0.90, 1.20, 0.68]));

    // ── E. ⛓️ 3D Interlocking Cuban Link + Bar Tag + Hexagonal "$" Medallion ──
    this.meshes.cubanLink = this._uploadMesh(buildTorus(0.125, 0.046, 22, 12, [1.22, 0.78, 0.62]));
    this.meshes.barTag    = this._uploadMesh(buildBox(0.68, 0.19, 0.075));
    this.meshes.medallion = this._uploadMesh(buildHexMedallion(0.36, 0.11));
    this.meshes.diamond   = this._uploadMesh(buildOctahedron(0.052, [1, 1, 0.7]));

    // ── E2. 👻 Invisible 3D Anatomical Head + Nose + Neck Depth Occluder (fixes far-arm & back-chain 穿帮!) ──
    this.meshes.headOccluder = this._uploadMesh(buildSphere(36, 26, (x, y, z) => {
      const jawTaper = y < 0 ? 1.0 - Math.pow(-y, 1.4) * 0.18 : 1.0;
      let sx = x * 0.94 * jawTaper;
      let sy = y * 1.14;
      let sz = z * 0.88;
      // Sculpted 3D nose bridge ridge so far-side temple arm disappears cleanly behind nose & cheek!
      if (z > 0.35) {
        const nose = Math.exp(-(sx * sx) / 0.045 - Math.pow(sy + 0.06, 2) / 0.10);
        sz += nose * 0.18;
      }
      return [sx, sy, sz - 0.02];
    }));
    this.meshes.neckOccluder = this._uploadMesh(buildLathe([[0.58, -0.92], [0.64, -1.65], [0.74, -2.45]], 28));

    // ── E3. 🧢 3D Backward Sky-Blue Snapback Cap + Chunky Sculpted Dreadlocks + Slim Round Gold Glasses ──
    this.meshes.capDome     = this._uploadMesh(buildCapDome(68, 26));
    this.meshes.capVisor    = this._uploadMesh(buildCapVisor(34, 12));
    this.meshes.capStrap    = this._uploadMesh(buildBox(0.46, 0.17, 0.075));
    this.meshes.capButton   = this._uploadMesh(buildSphere(16, 12, (x, y, z) => [x * 0.11, y * 0.055, z * 0.11]));
    this.meshes.dreadStrand = this._uploadMesh(buildDreadStrand(22, 12));

    // Slim 3D Round Gold-Wire Glasses (just like the reference character!)
    const makeRoundLoop = (cx, cy, r, N = 40) => {
      const pts = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      return pts;
    };
    const gOutL = makeRoundLoop(-0.56, 0, 0.42, 44), gInnL = makeRoundLoop(-0.56, 0, 0.37, 44);
    const gOutR = makeRoundLoop( 0.56, 0, 0.42, 44), gInnR = makeRoundLoop( 0.56, 0, 0.37, 44);
    this.meshes.gRimL   = this._uploadMesh(buildBeveledLensRim(gOutL, gInnL, 0.048, 0.014, 2.2, 1.07));
    this.meshes.gRimR   = this._uploadMesh(buildBeveledLensRim(gOutR, gInnR, 0.048, 0.014, 2.2, 1.07));
    this.meshes.gLensL  = this._uploadMesh(buildCurvedLens(gInnL, 2.2, 1.06));
    this.meshes.gLensR  = this._uploadMesh(buildCurvedLens(gInnR, 2.2, 1.06));
    this.meshes.gBridge = this._uploadMesh(buildBox(0.32, 0.040, 0.040));
    this.meshes.gArm    = this._uploadMesh(buildBox(0.036, 0.042, 1.14));

    // ── E4. 🦷 True 3D Sculpted Curved Horseshoe Dental Arch Grillz (Chrome & 24K Gold!) ──
    this.meshes.grillzUpper = this._uploadMesh(buildDentalArch(true));
    this.meshes.grillzLower = this._uploadMesh(buildDentalArch(false));

    // ── F. 🌋 True 3D Volumetric Perspective Mouth Flame Meshes (Exact Mouth-Width Matched at v=0!) ──
    this.meshes.fireOuter  = this._uploadMesh(buildFirePlume(44, 34, 0.62, 1.36, 0.22, 0, 0));
    this.meshes.fireCore   = this._uploadMesh(buildFirePlume(32, 24, 0.44, 0.86, 0.10, 0, 0));
    this.meshes.fireOrb    = this._uploadMesh(buildSphere(24, 18));
    this.meshes.animeCrown = this._uploadMesh(buildFirePlume(56, 34, 0.62, 1.42, 0.14, 7, 0.34));
    this.meshes.animeInner = this._uploadMesh(buildFirePlume(40, 26, 0.46, 0.92, 0.10, 5, 0.28));
    this.meshes.plasmaCone = this._uploadMesh(buildFirePlume(44, 30, 0.60, 1.32, 0.92, 0, 0));
    this.meshes.helixTube  = this._uploadMesh(buildHelixTube(2.45, 92, 10, 0.58, 1.40, 0.044, 0.076));
    this.meshes.vortexRing = this._uploadMesh(buildTorus(1.0, 0.052, 48, 14, [1, 1, 1]));
    this.meshes.laserBeam  = this._uploadMesh(buildLaserBeam(32, 28, 0.075, 0.32));
    this.meshes.laserCore  = this._uploadMesh(buildLaserBeam(24, 24, 0.036, 0.145));

    // GPU-animated 3D perspective ember / spark seeds (zero per-frame JS work!)
    const gl = this.gl;
    const seeds = new Float32Array(this.emberCount * 4);
    for (let i = 0; i < this.emberCount; i++) {
      // Low-discrepancy golden-ratio sequence for super clean even 3D cone distribution
      seeds[i * 4 + 0] = (i * 0.6180339887) % 1;
      seeds[i * 4 + 1] = (i * 0.3819660113) % 1;
      seeds[i * 4 + 2] = ((i * 0.7548776662) % 1);
      seeds[i * 4 + 3] = ((i * 0.5698402910) % 1);
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const eb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, eb);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.emberVao = vao;
  }

  _drawMesh(mesh, worldMat, headInvMat, matCfg) {
    const gl = this.gl, u = this.u;
    gl.uniformMatrix4fv(u.uModel, false, worldMat);
    gl.uniformMatrix4fv(u.uHeadInv, false, headInvMat);
    gl.uniform3fv(u.uBaseColor, matCfg.color || [1, 1, 1]);
    gl.uniform3fv(u.uEmissive, matCfg.emissive || [0, 0, 0]);
    gl.uniform1f(u.uMetal, matCfg.metal ?? 0.0);
    gl.uniform1f(u.uRough, matCfg.rough ?? 0.5);
    gl.uniform1f(u.uClearcoat, matCfg.clearcoat ?? 0.0);
    gl.uniform1f(u.uAlpha, matCfg.alpha ?? 1.0);
    gl.uniform1f(u.uEnvGain, matCfg.envGain ?? 1.0);
    gl.uniform1f(u.uBumpScale, matCfg.bumpScale ?? 0.0);
    gl.uniform1i(u.uMaskShadow, matCfg.maskShadow ? 1 : 0);

    if (matCfg.colorMap) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, matCfg.colorMap);
      gl.uniform1i(u.uColorMap, 0); gl.uniform1i(u.uUseColorMap, 1);
    } else gl.uniform1i(u.uUseColorMap, 0);

    if (matCfg.bumpMap) {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, matCfg.bumpMap);
      gl.uniform1i(u.uBumpMap, 1); gl.uniform1i(u.uUseBumpMap, 1);
    } else gl.uniform1i(u.uUseBumpMap, 0);

    if (matCfg.alphaMap) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, matCfg.alphaMap);
      gl.uniform1i(u.uAlphaMap, 2); gl.uniform1i(u.uUseAlphaMap, 1);
    } else gl.uniform1i(u.uUseAlphaMap, 0);

    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
  }

  _drawCubanChain(headMat, headInv, yBase, zBase, rx, rz, dropY, count, linkScale, matCfg) {
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const ang = lerp(-Math.PI * 0.62, Math.PI * 0.62, u);
      const x = Math.sin(ang) * rx;
      const z = zBase + Math.cos(ang) * rz;
      const y = yBase - Math.pow(Math.cos(ang), 1.3) * dropY;
      const local = mat4TRSYXZ(
        x, y, z,
        i % 2 === 0 ? 0.54 : -0.54,
        ang,
        Math.sin(ang) * 0.34,
        linkScale, linkScale, linkScale
      );
      this._drawMesh(this.meshes.cubanLink, mat4Mul(headMat, local), headInv, matCfg);
    }
  }

  _drawFireMesh(mesh, worldMat, cfg) {
    const gl = this.gl, uf = this.uf;
    gl.uniformMatrix4fv(uf.uModel, false, worldMat);
    gl.uniform1f(uf.uDisplace, cfg.displace ?? 0.0);
    gl.uniform1f(uf.uFlowSpeed, cfg.flowSpeed ?? 6.5);
    gl.uniform1f(uf.uTwist, cfg.twist ?? 0.0);
    gl.uniform3fv(uf.uFlameColor, cfg.flameCol);
    gl.uniform3fv(uf.uHotColor, cfg.hotCol);
    gl.uniform1f(uf.uAlpha, cfg.alpha ?? 0.9);
    gl.uniform1f(uf.uRimExp, cfg.rimExp ?? 1.0);
    gl.uniform1f(uf.uSeed, cfg.seed ?? 0.0);
    gl.uniform1i(uf.uMode, cfg.mode ?? 0);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
  }

  _render3DFlame(t, F, fx, spec, headMat, headInv, maskScaleZ, flameConfig) {
    const m = F.metrics || {};
    if (!this.fireReady || !fx.flame || (m.mouth || 0) <= 0.13) return;
    const gl = this.gl;
    const A = F.anchors;
    const bass = (spec && spec.bass) || 0;
    const cfg = flameConfig || { style: 'dragon', size: 0.68, particleDensity: 0.75, flameColor: '#ff4d00', particleColor: '#ffd447' };
    const style = cfg.style || 'dragon';
    const sz = clamp(cfg.size ?? 0.68, 0.20, 1.60);
    const dens = clamp(cfg.particleDensity ?? 0.75, 0.0, 1.50);
    const intensity = clamp((m.mouth - 0.12) / 0.56, 0.08, 1.0);
    const power = intensity + bass * 0.28;

    const flameCol = hexToRGB01(cfg.flameColor, [1.0, 0.30, 0.02]);
    const partCol = hexToRGB01(cfg.particleColor, [1.0, 0.84, 0.28]);
    // Hot inner highlight blends custom flame color with particle/gold warmth so custom hues stay vivid!
    const hotCol = [
      clamp(lerp(flameCol[0], Math.max(partCol[0], 0.95), 0.58), 0, 1),
      clamp(lerp(flameCol[1], Math.max(partCol[1], 0.82), 0.58), 0, 1),
      clamp(lerp(flameCol[2], Math.max(partCol[2], 0.55), 0.58), 0, 1),
    ];

    // Anchor 3D mouth origin pixel-perfect to tracked mouth in head-local coordinates!
    const mouthWX = A.mouthCenter.x - STAGE_W * 0.5;
    const mouthWY = STAGE_H * 0.5 - A.mouthCenter.y;
    const [mlX, mlY, mlZ] = mat4MulPoint(headInv, mouthWX, mouthWY, 0);
    const mx = clamp(mlX, -0.45, 0.45);
    const my = clamp(mlY, -1.25, -0.15);
    // Start inside the mouth throat (or cleanly in front of the knitted balaclava if wearing 3D mask!)
    const mz = fx.mask ? Math.max(mlZ, 1.02 * maskScaleZ) : Math.max(mlZ - 0.08, 0.84);

    // Match 3D flame base 1:1 to real tracked mouth aperture width & jaw opening height!
    const uHead = Math.max(A.interEye || 106, 48);
    const mouthHalfW = clamp((A.mouthWidth || (uHead * 0.72)) * 0.48 / uHead, 0.22, 0.62);
    const mouthHalfH = clamp((A.mouthHeight || (uHead * 0.26)) * 0.50 / uHead, 0.11, 0.46);
    const szSpread = 0.82 + sz * 0.28; // base stays locked to real mouth width; size slider expands forward reach & flare!
    const jetScaleX = (mouthHalfW / 0.62) * szSpread;
    const jetScaleY = (lerp(mouthHalfH, mouthHalfW * 0.78, 0.32) / 0.62) * szSpread;
    const jetLen = (1.50 + power * 2.05) * (0.44 + sz * 0.82);

    // Aim 3D flame jet FORWARD out of the mouth toward camera (+Z) with a slight natural -19° downward pitch
    // so it rushes right at the viewer in unmistakable 3D perspective without blocking the eyes!
    const jetBase = mat4Mul(headMat, mat4TRSYXZ(mx, my, mz, 0.34, 0, 0, jetScaleX, jetScaleY, jetLen));
    const jetChild = (tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, szL = 1) =>
      mat4Mul(jetBase, mat4TRSYXZ(tx, ty, tz, rx, ry, rz, sx, sy, szL));

    // Render volumetric 3D fire with depth-test ON (respects opaque 3D mask!) and depth-write OFF
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(this.fireProg);
    gl.uniformMatrix4fv(this.uf.uProj, false, this.projMat);
    gl.uniformMatrix4fv(this.uf.uView, false, this.viewMat);
    gl.uniform3fv(this.uf.uCamPos, this.camPos);
    gl.uniform1f(this.uf.uTime, t);

    // ═══════════════════════════════════════════════════════════════════════════
    // STYLE 1: 🐉 3D Volumetric Perspective Dragon Breath
    // ═══════════════════════════════════════════════════════════════════════════
    if (style === 'dragon') {
      // 1) Deep outer billowing 3D fire cloak expanding forward from full mouth width toward the camera
      this._drawFireMesh(this.meshes.fireOuter, jetChild(0, 0, 0.01, 0, 0, t * 0.85, 1.06, 1.06, 1.04), {
        mode: 0, flameCol, hotCol, displace: 0.24, flowSpeed: 6.2, twist: 1.5, alpha: 0.86, rimExp: 0.78, seed: 0.2,
      });
      // 2) Counter-swirling mid volumetric fire mantle (layered 3D optical thickness!)
      this._drawFireMesh(this.meshes.fireOuter, jetChild(0, 0, 0.0, 0, 0, -t * 1.35 + 1.4, 0.82, 0.82, 0.92), {
        mode: 0, flameCol: hotCol, hotCol: [1, 0.98, 0.9], displace: 0.19, flowSpeed: 8.4, twist: -2.0, alpha: 0.84, rimExp: 0.95, seed: 1.7,
      });
      // 3) 4 Angled 3D Volumetric Fire Tendrils flaring outward around the main jet in 3D space!
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + t * 0.55;
        const px = Math.cos(ang) * 0.22, py = Math.sin(ang) * 0.22;
        this._drawFireMesh(this.meshes.fireCore, jetChild(0, 0, 0.04, -py, px, ang, 0.76, 0.76, 0.96), {
          mode: 0, flameCol, hotCol, displace: 0.22, flowSpeed: 7.5 + i * 0.6, twist: (i % 2 ? 1.8 : -1.8), alpha: 0.76, rimExp: 0.88, seed: 3.1 + i * 1.3,
        });
      }
      // 4) Blazing incandescent white-gold throat ignition orb matching full mouth width & inner core spear
      this._drawFireMesh(this.meshes.fireOrb, jetChild(0, 0, 0.03, 0, 0, 0, 0.62, 0.58, 0.16), {
        mode: 1, flameCol, hotCol, displace: 0.08, flowSpeed: 9.0, twist: 0, alpha: 0.96, rimExp: 0.75, seed: 4.5,
      });
      this._drawFireMesh(this.meshes.fireCore, jetChild(0, 0, 0.0, 0, 0, t * 2.4, 0.78, 0.78, 0.72), {
        mode: 1, flameCol, hotCol, displace: 0.14, flowSpeed: 10.5, twist: 2.2, alpha: 0.92, rimExp: 1.05, seed: 6.2,
      });
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // STYLE 2: ⚡ 3D Perspective Cel-Shaded Anime Fire Blast
    // ═══════════════════════════════════════════════════════════════════════════
    else if (style === 'anime') {
      // 1) Sculpted 7-fin 3D cel-shaded anime fire crown with dark Fresnel rim silhouette!
      this._drawFireMesh(this.meshes.animeCrown, jetChild(0, 0, 0.0, 0, 0, t * 1.4, 1.04, 1.04, 1.04), {
        mode: 2, flameCol, hotCol, displace: 0.16, flowSpeed: 8.5, twist: 1.7, alpha: 0.95, rimExp: 0.9, seed: 0.8,
      });
      // 2) Counter-rotating inner hot cel-shaded anime flame core
      this._drawFireMesh(this.meshes.animeInner, jetChild(0, 0, 0.02, 0, 0, -t * 2.1, 0.82, 0.82, 0.78), {
        mode: 2, flameCol: hotCol, hotCol: [1, 1, 0.95], displace: 0.12, flowSpeed: 10.0, twist: -2.4, alpha: 0.95, rimExp: 1.0, seed: 2.5,
      });
      // 3) 3 Expanding 3D Perspective Anime Shockwave Rings erupting at exact mouth width toward camera!
      for (let r = 0; r < 3; r++) {
        const ph = (t * 2.3 + r / 3) % 1;
        const rZ = 0.08 + ph * 0.96;
        const rRad = lerp(0.58, 1.56, Math.pow(ph, 0.82));
        const rAlpha = Math.sin(ph * Math.PI) * 0.90;
        this._drawFireMesh(this.meshes.vortexRing, jetChild(0, 0, rZ, 0, 0, ph * 3.0, rRad, rRad, 0.24), {
          mode: 4, flameCol, hotCol, displace: 0.04, flowSpeed: 9.0, twist: 0, alpha: rAlpha, rimExp: 1.0, seed: -1.0,
        });
      }
      // 4) Hot mouth core orb matching full mouth aperture
      this._drawFireMesh(this.meshes.fireOrb, jetChild(0, 0, 0.03, 0, 0, 0, 0.58, 0.54, 0.14), {
        mode: 1, flameCol, hotCol, displace: 0.05, flowSpeed: 8.0, twist: 0, alpha: 0.96, rimExp: 0.7, seed: 1.1,
      });
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // STYLE 3: ☄️ 3D Perspective Spiral Plasma Vortex & Real 3D Helix Energy Tubes
    // ═══════════════════════════════════════════════════════════════════════════
    else {
      // 1) Translucent 3D volumetric plasma vortex funnel erupting at exact mouth width toward camera!
      this._drawFireMesh(this.meshes.plasmaCone, jetChild(0, 0, 0.0, 0, 0, t * 2.6, 1.00, 1.00, 1.02), {
        mode: 3, flameCol, hotCol, displace: 0.06, flowSpeed: 7.5, twist: 1.4, alpha: 0.82, rimExp: 1.0, seed: 0.4,
      });
      // 2) Blazing inner high-energy plasma laser core down the center axis
      this._drawFireMesh(this.meshes.fireCore, jetChild(0, 0, 0.0, 0, 0, -t * 3.8, 0.68, 0.68, 0.88), {
        mode: 1, flameCol, hotCol, displace: 0.05, flowSpeed: 12.0, twist: -3.0, alpha: 0.92, rimExp: 1.1, seed: 1.9,
      });
      // 3) 3 Real 3D Cylindrical Spiral Helix Tubes wrapping around the 3D funnel in perspective!
      for (let s = 0; s < 3; s++) {
        const ang = (s / 3) * Math.PI * 2 + t * 5.2;
        const tubeCol = s === 0 ? flameCol : s === 1 ? hotCol : partCol;
        this._drawFireMesh(this.meshes.helixTube, jetChild(0, 0, 0.0, 0, 0, ang, 1.02, 1.02, 1.04), {
          mode: 4, flameCol: tubeCol, hotCol: [1, 0.99, 0.94], displace: 0.02, flowSpeed: 9.0, twist: 0, alpha: 0.94, rimExp: 1.0, seed: s * 0.33,
        });
      }
      // 4) 4 Real 3D Perspective Concentric Plasma Torus Rings flying toward the viewer!
      for (let r = 0; r < 4; r++) {
        const ph = (t * 2.1 + r * 0.25) % 1;
        const rZ = 0.08 + ph * 1.00;
        const rRad = lerp(0.58, 1.54, Math.pow(ph, 0.82));
        const rAlpha = Math.sin(ph * Math.PI) * 0.92;
        this._drawFireMesh(this.meshes.vortexRing, jetChild(0, 0, rZ, 0, 0, t * 2.0 + r, rRad, rRad, 0.22), {
          mode: 4, flameCol: r % 2 === 0 ? flameCol : partCol, hotCol, displace: 0.02, flowSpeed: 8.5, twist: 0, alpha: rAlpha, rimExp: 1.0, seed: -1.0,
        });
      }
      // 5) Mouth plasma reactor sphere matching full mouth width
      this._drawFireMesh(this.meshes.fireOrb, jetChild(0, 0, 0.03, 0, 0, 0, 0.58, 0.54, 0.14), {
        mode: 1, flameCol, hotCol, displace: 0.04, flowSpeed: 10.0, twist: 0, alpha: 0.96, rimExp: 0.7, seed: 3.3,
      });
    }

    // ── 3D Perspective Bokeh Fire Embers / Manga Sparks / Orbiting Plasma Orbs ──
    if (dens > 0.02 && this.emberVao) {
      gl.useProgram(this.emberProg);
      gl.uniformMatrix4fv(this.ue.uProj, false, this.projMat);
      gl.uniformMatrix4fv(this.ue.uView, false, this.viewMat);
      gl.uniformMatrix4fv(this.ue.uModel, false, jetBase);
      gl.uniform1f(this.ue.uTime, t);
      gl.uniform1f(this.ue.uPower, power);
      gl.uniform1f(this.ue.uSize, sz);
      gl.uniform1f(this.ue.uDensity, dens);
      gl.uniform1f(this.ue.uCamZ, this.camPos[2]);
      gl.uniform3fv(this.ue.uParticleColor, partCol);
      gl.uniform3fv(this.ue.uFlameColor, flameCol);
      gl.uniform1i(this.ue.uStyle, style === 'anime' ? 1 : style === 'plasma' ? 2 : 0);

      gl.bindVertexArray(this.emberVao);
      gl.drawArrays(gl.POINTS, 0, this.emberCount);
    }

    gl.depthMask(true);
  }

  _render3DLasers(t, F, fx, spec, headMat, headInv) {
    if (!this.fireReady || !fx.lasers) return;
    const gl = this.gl;
    const A = F.anchors;
    const m = F.metrics || {};
    const bass = (spec && spec.bass) || 0;
    const surge = clamp(bass * 0.85 + Math.max(0, (m.mouth || 0) - 0.12) * 0.75 + Math.max(0, (m.brow || 0) - 0.2) * 0.65, 0, 1.2);

    // Pure cinema crimson-red / molten-gold / white-hot palette (100% ZERO purple!)
    const crimsonCol = [1.0, 0.07, 0.01];
    const orangeCol  = [1.0, 0.48, 0.04];
    const goldHot    = [1.0, 0.86, 0.36];
    const whiteHot   = [1.0, 0.98, 0.90];

    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(this.fireProg);
    gl.uniformMatrix4fv(this.uf.uProj, false, this.projMat);
    gl.uniformMatrix4fv(this.uf.uView, false, this.viewMat);
    gl.uniform3fv(this.uf.uCamPos, this.camPos);
    gl.uniform1f(this.uf.uTime, t);

    const beamLen = 7.6 + surge * 1.4; // blasts far forward toward camera for unmistakable narrow-to-wide 3D perspective!
    const radMul  = 0.72 + surge * 0.36;

    const eyes = [
      { pt: A.leftEye,  side: -1, seed: 0.1 },
      { pt: A.rightEye, side:  1, seed: 0.6 },
    ];
    for (const eye of eyes) {
      if (!eye.pt) continue;
      const ewx = eye.pt.x - STAGE_W * 0.5;
      const ewy = STAGE_H * 0.5 - eye.pt.y;
      const [lx, ly, lz] = mat4MulPoint(headInv, ewx, ewy, 0);
      const ex = clamp(lx, -0.95, 0.95);
      const ey = clamp(ly, -0.25, 0.65);
      const ez = Math.max(lz, 1.04); // emerges cleanly in front of eyelids & 3D sunglasses lenses!

      // True 6-DOF 3D Homelander/Cyclops heat-vision trajectory: shoots FORWARD (+Z) and +20° down (+0.34 rad)
      // with slight heroic outward spread so twin blazing shafts visibly expand huge toward the camera lens!
      const beamBase = mat4Mul(
        headMat,
        mat4TRSYXZ(ex, ey, ez, 0.34, eye.side * 0.075, 0, radMul, radMul, beamLen)
      );
      const bChild = (tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
        mat4Mul(beamBase, mat4TRSYXZ(tx, ty, tz, rx, ry, rz, sx, sy, sz));

      // 1) Wide blazing pure-crimson outer plasma aura cone (narrow at eye -> wide in foreground!)
      this._drawFireMesh(this.meshes.laserBeam, bChild(0, 0, 0, 0, 0, t * 2.4 * eye.side, 1.38, 1.38, 1.0), {
        mode: 5, flameCol: crimsonCol, hotCol: orangeCol, displace: 0.012, flowSpeed: 24.0, twist: 0, alpha: 0.86, rimExp: 1.35, seed: eye.seed,
      });
      // 2) Intense molten-crimson/orange laser beam body
      this._drawFireMesh(this.meshes.laserCore, bChild(0, 0, 0, 0, 0, -t * 4.0 * eye.side, 1.30, 1.30, 1.0), {
        mode: 5, flameCol: orangeCol, hotCol: goldHot, displace: 0.006, flowSpeed: 30.0, twist: 0, alpha: 0.96, rimExp: 0.95, seed: eye.seed + 0.3,
      });
      // 3) Blinding incandescent white-hot inner laser core shaft
      this._drawFireMesh(this.meshes.laserCore, bChild(0, 0, 0, 0, 0, 0, 0.62, 0.62, 0.99), {
        mode: 5, flameCol: goldHot, hotCol: whiteHot, displace: 0.0, flowSpeed: 36.0, twist: 0, alpha: 1.0, rimExp: 0.60, seed: eye.seed + 0.7,
      });
      // 4) Blazing eye-socket ignition core orb
      this._drawFireMesh(this.meshes.fireOrb, bChild(0, 0, 0.005, 0, 0, 0, 0.22, 0.19, 0.025), {
        mode: 1, flameCol: crimsonCol, hotCol: whiteHot, displace: 0.02, flowSpeed: 12.0, twist: 0, alpha: 0.98, rimExp: 0.65, seed: eye.seed,
      });

      // 5) Tight stream of 3D Perspective Red-Gold Sparks streaking along each laser beam!
      if (this.emberVao) {
        gl.useProgram(this.emberProg);
        gl.uniformMatrix4fv(this.ue.uProj, false, this.projMat);
        gl.uniformMatrix4fv(this.ue.uView, false, this.viewMat);
        gl.uniformMatrix4fv(this.ue.uModel, false, mat4Mul(
          headMat,
          mat4TRSYXZ(ex, ey, ez, 0.34, eye.side * 0.075, 0, 0.24 + surge * 0.12, 0.24 + surge * 0.12, 4.4 + surge * 1.1)
        ));
        gl.uniform1f(this.ue.uTime, t * 1.8 + eye.seed);
        gl.uniform1f(this.ue.uPower, 0.50 + surge * 0.55);
        gl.uniform1f(this.ue.uSize, 0.42 + surge * 0.22);
        gl.uniform1f(this.ue.uDensity, 0.32 + surge * 0.35);
        gl.uniform1f(this.ue.uCamZ, this.camPos[2]);
        gl.uniform3fv(this.ue.uParticleColor, goldHot);
        gl.uniform3fv(this.ue.uFlameColor, crimsonCol);
        gl.uniform1i(this.ue.uStyle, 0);
        gl.bindVertexArray(this.emberVao);
        gl.drawArrays(gl.POINTS, 0, this.emberCount);
        // Restore fireProg for second eye
        gl.useProgram(this.fireProg);
      }
    }

    gl.depthMask(true);
  }

  hasActive3D(fx, F = null) {
    if (!fx) return false;
    if (fx.mask || fx.shades || fx.speedShades || fx.crown || fx.chain) return true;
    if (fx.lasers && this.fireReady) return true;
    return false;
  }

  // ── Dedicated True 3D PBR Curved Horseshoe Dental Arch Grillz Pass (Chrome or 24K Solid Gold!) ──
  // Rendered cleanly in 3D and composited by StageRenderer clipped strictly inside the real inner lips!
  renderGrillz(t, F, fx, spec) {
    if (!this.ready || !F || !F.present) return false;
    const isGold = !!fx.goldGrillz;
    const isChrome = !!fx.visor;
    if (!isGold && !isChrome) return false;
    const m = F.metrics || {};
    if ((m.mouth || 0) <= 0.05 && (m.smile || 0) <= 0.14) return false;

    const gl = this.gl;
    const A = F.anchors;
    const pose = F.pose || { pitch: 0, yaw: 0, roll: -(A.rollRad || 0) };
    const u = Math.max(A.interEye || 106, 48);

    // Anchor 3D curved dental arch right onto tracked mouth center with real 6-DOF head rotation!
    const mouthWX = A.mouthCenter.x - STAGE_W * 0.5;
    const mouthWY = STAGE_H * 0.5 - A.mouthCenter.y;
    const mw = Math.max(A.mouthWidth || (u * 0.72), 54);
    const mh = clamp(A.mouthHeight || 20, 12, 62);
    // Match exact real mouth width smoothly so 8 curved teeth span lip-corner to lip-corner in 3D!
    const archScaleX = (mw * 0.60) / 0.44;
    const archScaleY = clamp(mw * 1.08, u * 0.72, u * 1.32);
    const archScaleZ = archScaleX * 0.92;

    // Slight upper gum offset so upper grillz tuck right under the real upper lip, and lower grillz track jaw opening!
    const jawDrop = clamp(mh * 0.24, 3.0, 16.0);
    const upperMat = mat4TRSYXZ(mouthWX, mouthWY + mh * 0.32, 0, pose.pitch, pose.yaw, pose.roll, archScaleX, archScaleY, archScaleZ);
    const lowerMat = mat4TRSYXZ(mouthWX, mouthWY - mh * 0.28 - jawDrop * 0.32, -4, pose.pitch + clamp((m.mouth || 0) * 0.16, 0, 0.18), pose.yaw, pose.roll, archScaleX * 0.98, archScaleY * 0.92, archScaleZ * 0.96);
    const idInv = mat4Identity();

    gl.viewport(0, 0, STAGE_W, STAGE_H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.u.uProj, false, this.projMat);
    gl.uniformMatrix4fv(this.u.uView, false, this.viewMat);
    gl.uniform3fv(this.u.uCamPos, this.camPos);

    // Rich 24K Solid Gold (for 🧢 3D 脏辫金牙) vs Mirror Liquid-Chrome (for 💎 3D 铬银牙套)
    const toothMat = isGold
      ? { color: [1.0, 0.79, 0.20], rough: 0.11, metal: 0.98, clearcoat: 0.45, envGain: 2.05 }
      : { color: [0.97, 0.99, 1.0], rough: 0.06, metal: 1.0,  clearcoat: 0.55, envGain: 2.15 };

    // Upper 3D curved horseshoe tooth arch
    this._drawMesh(this.meshes.grillzUpper, upperMat, idInv, toothMat);
    // Lower 3D curved horseshoe tooth arch (visible when opening mouth wide!)
    if ((m.mouth || 0) > 0.16) {
      this._drawMesh(this.meshes.grillzLower, lowerMat, idInv, {
        ...toothMat,
        color: toothMat.color.map(c => c * 0.88), // subtle realistic interior mouth depth shading on lower row
      });
    }

    // 3D Sparkling Faceted Diamond Studs set directly onto the canines & lateral incisors!
    const diaMat = {
      color: [1, 1, 1],
      emissive: isGold ? [0.65, 0.55, 0.28] : [0.42, 0.78, 1.0],
      rough: 0.02, metal: 0.1, clearcoat: 1.0, envGain: 2.0,
    };
    const gemAngles = isGold ? [-0.64, -0.37, 0.37, 0.64] : [-0.64, 0.64];
    for (const ga of gemAngles) {
      const gx = Math.sin(ga) * 0.445;
      const gz = Math.cos(ga) * 0.345 - 0.34 + 0.046;
      const dm = mat4Mul(upperMat, mat4TRSYXZ(gx, -0.072, gz, 0, ga + t * 1.4, 0, 0.46, 0.42, 0.36));
      this._drawMesh(this.meshes.diamond, dm, idInv, diaMat);
    }

    gl.bindVertexArray(null);
    return true;
  }

  render(t, F, fx, spec, opts = {}) {
    if (!this.ready || !F || !F.present || !this.hasActive3D(fx, F)) return false;

    const gl = this.gl;
    const A = F.anchors;
    const pose = F.pose || { pitch: 0, yaw: 0, roll: -(A.rollRad || 0) };
    const m = F.metrics || {};
    const bass = (spec && spec.bass) || 0;

    // 6-DOF Head Transform anchored cleanly on tracked interEye midpoint!
    const u = Math.max(A.interEye || 106, 48);
    const eyeWorldX = A.eyesMid.x - STAGE_W * 0.5;
    const eyeWorldY = STAGE_H * 0.5 - A.eyesMid.y;
    const [ex, ey, ez] = rotVec3YXZ(0, 0.21 * u, 0.94 * u, pose.pitch, pose.yaw, pose.roll);
    const hx = eyeWorldX - ex;
    const hy = eyeWorldY - ey;
    const hz = -ez;

    const headMat = mat4TRSYXZ(hx, hy, hz, pose.pitch, pose.yaw, pose.roll, u, u, u);
    // Inverse head matrix for analytical cast shadow space in fragment shader & exact 3D mouth anchor
    const headInv = mat4Mul(
      mat4TRSYXZ(0, 0, 0, -pose.pitch, -pose.yaw, -pose.roll, 1 / u, 1 / u, 1 / u),
      mat4TRSYXZ(-hx, -hy, -hz, 0, 0, 0, 1, 1, 1)
    );
    const child = (tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
      mat4Mul(headMat, mat4TRSYXZ(tx, ty, tz, rx, ry, rz, sx, sy, sz));

    // User-tunable 3D Headwear Size, Width & Vertical Offset pivoted cleanly around the eye line (y = 0.21)!
    const mc = opts.maskConfig || { scale: 1.18, width: 1.06, offsetY: 0 };
    const mScale = clamp(mc.scale ?? 1.18, 0.70, 1.75);
    const mWidth = clamp(mc.width ?? 1.06, 0.80, 1.40);
    const mOffY  = clamp(mc.offsetY ?? 0.0, -0.35, 0.35);
    const msx = mScale * mWidth;
    const msy = mScale;
    const msz = mScale * (0.5 + 0.5 * mWidth);
    const maskPivotMat = mat4Mul(
      mat4TRSYXZ(0, 0.21 + mOffY, 0, 0, 0, 0, msx, msy, msz),
      mat4TRSYXZ(0, -0.21, 0, 0, 0, 0, 1, 1, 1)
    );
    const maskHeadMat = mat4Mul(headMat, maskPivotMat);
    const maskHeadInv = mat4Mul(
      mat4TRSYXZ(0, 0.21, 0, 0, 0, 0, 1, 1, 1),
      mat4Mul(
        mat4TRSYXZ(0, 0, 0, 0, 0, 0, 1 / msx, 1 / msy, 1 / msz),
        mat4Mul(mat4TRSYXZ(0, -(0.21 + mOffY), 0, 0, 0, 0, 1, 1, 1), headInv)
      )
    );
    const mChild = (tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
      mat4Mul(maskHeadMat, mat4TRSYXZ(tx, ty, tz, rx, ry, rz, sx, sy, sz));

    gl.viewport(0, 0, STAGE_W, STAGE_H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.u.uProj, false, this.projMat);
    gl.uniformMatrix4fv(this.u.uView, false, this.viewMat);
    gl.uniform3fv(this.u.uCamPos, this.camPos);

    // ═══════════════════════════════════════════════════════════════════════════
    // 0. 👻 INVISIBLE 3D HEAD + NOSE + NECK DEPTH OCCLUDER (Eliminates ALL far-arm / back-chain 穿帮!)
    // ═══════════════════════════════════════════════════════════════════════════
    if (!fx.mask && (fx.shades || fx.speedShades || fx.chain)) {
      gl.colorMask(false, false, false, false);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      const occMat = { color: [0, 0, 0], alpha: 1.0 };
      this._drawMesh(this.meshes.headOccluder, headMat, headInv, occMat);
      this._drawMesh(this.meshes.neckOccluder, child(0, 0, -0.04), headInv, occMat);
      gl.colorMask(true, true, true, true);
      gl.disable(gl.CULL_FACE);
    }

    // Collect semi-transparent lenses to draw AFTER opaque 3D frames (correct alpha + depth!)
    const transQueue = [];

    // ═══════════════════════════════════════════════════════════════════════════
    // 1. 🥷 3D Streetwear Cream Balaclava + Stitched Bucket Hat + Off-White Shades + Silver Chain
    // ═══════════════════════════════════════════════════════════════════════════
    if (fx.mask) {
      const mp = clamp(m.mouth || 0, 0, 1);
      // 1A) 3D Sculpted Cream Ribbed Knit Balaclava (with exact 3D eye cutouts + bump + hat/shades cast shadow!)
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      this._drawMesh(
        this.meshes.balaclava,
        mChild(0, 0, 0, 0, 0, 0, 1 + mp * 0.02, 1 + mp * 0.04, 1 + mp * 0.03),
        maskHeadInv,
        {
          color: [1, 0.99, 0.97], rough: 0.92, metal: 0.0, envGain: 0.45,
          colorMap: this.tex.knitColor, bumpMap: this.tex.knitBump, alphaMap: this.tex.knitAlpha,
          bumpScale: 0.36, maskShadow: true,
        }
      );
      gl.disable(gl.CULL_FACE);

      // Thick 3D knitted fabric hem rims around both ski-mask eye holes
      const hemMat = {
        color: [0.92, 0.89, 0.84], rough: 0.93, metal: 0.0, envGain: 0.35,
        bumpMap: this.tex.knitBump, bumpScale: 0.25, maskShadow: true,
      };
      for (const s of [-1, 1]) {
        this._drawMesh(this.meshes.eyeHem, mChild(s * 0.49, 0.22, 0.95, -0.08, s * 0.36, 0), maskHeadInv, hemMat);
      }

      // 3D Stacked Ribbed Turtleneck Collar Rings
      this._drawMesh(this.meshes.neckCore, mChild(0, -1.32, -0.04), maskHeadInv, hemMat);
      for (const [fy, sc] of [[-1.10, 0.92], [-1.26, 1.00], [-1.42, 1.10]]) {
        this._drawMesh(this.meshes.neckFold, mChild(0, fy, -0.02, Math.PI * 0.5, 0, 0, sc, sc, 1), maskHeadInv, hemMat);
      }

      // 1B) 3D Sculpted Cream Cotton Canvas Bucket Hat (Crown + 7-row Stitched Flaring Brim!)
      const hatMat = {
        color: [1, 1, 1], rough: 0.86, metal: 0.0, envGain: 0.38,
        colorMap: this.tex.hatCrownColor, bumpMap: this.tex.hatCrownBump, bumpScale: 0.22,
      };
      const brimMat = {
        color: [1, 1, 1], rough: 0.86, metal: 0.0, envGain: 0.38,
        colorMap: this.tex.hatBrimColor, bumpMap: this.tex.hatBrimBump, bumpScale: 0.28,
      };
      const hatX = -0.08; // cool forward tilt
      this._drawMesh(this.meshes.hatCrown, mChild(0, 0.82, 0.04, hatX, 0, 0), maskHeadInv, hatMat);
      this._drawMesh(this.meshes.hatBrim,  mChild(0, 0.81, 0.04, hatX, 0, 0), maskHeadInv, brimMat);

      // 1C) 3D Thick Off-White Acetate Rectangular Shades + Real 3D Temple Arms with ✕ Logo!
      const ivoryMat = { color: [0.96, 0.94, 0.90], rough: 0.18, metal: 0.02, clearcoat: 0.95, envGain: 0.95 };
      const armMat   = { color: [1, 1, 1], colorMap: this.tex.templeLogo, rough: 0.20, metal: 0.02, clearcoat: 0.90, envGain: 0.90 };
      const sy = 0.21;
      this._drawMesh(this.meshes.wRimL,   mChild(0, sy, 0.02), maskHeadInv, ivoryMat);
      this._drawMesh(this.meshes.wRimR,   mChild(0, sy, 0.02), maskHeadInv, ivoryMat);
      this._drawMesh(this.meshes.wBridge, mChild(0, sy + 0.04, 1.15), maskHeadInv, ivoryMat);
      for (const s of [-1, 1]) {
        this._drawMesh(this.meshes.wArm, mChild(s * 1.07, sy + 0.02, 0.34, 0, s * -0.09, 0), maskHeadInv, armMat);
      }
      const smokeLens = { color: [0.06, 0.08, 0.11], rough: 0.05, metal: 0.12, clearcoat: 1.0, alpha: 0.84, envGain: 1.5 };
      transQueue.push([this.meshes.wLensL, mChild(0, sy, 0.02), maskHeadInv, smokeLens]);
      transQueue.push([this.meshes.wLensR, mChild(0, sy, 0.02), maskHeadInv, smokeLens]);

      // 1D) 3D Interlocking Brushed Silver Cuban Link Chain + "OFF-BEAT" Metallic Bar Charm
      const silverMat = { color: [0.90, 0.93, 0.97], rough: 0.16, metal: 0.96, envGain: 1.55 };
      const cy = -1.36 - bass * 0.08;
      this._drawCubanChain(maskHeadMat, maskHeadInv, cy, 0.06, 0.90, 0.84, 0.24, 22, 0.92, silverMat);
      this._drawMesh(
        this.meshes.barTag,
        mChild(0, cy - 0.30, 0.92, 0.12, 0, 0),
        maskHeadInv,
        { color: [1, 1, 1], colorMap: this.tex.silverTag, rough: 0.20, metal: 0.82, envGain: 1.35 }
      );
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // 1.5 🧢 3D Backward Sky-Blue Snapback Cap + 16 Physics Dreadlocks + Round Gold Glasses (+ 24K Gold Grillz!)
    // ═══════════════════════════════════════════════════════════════════════════
    if (fx.dreads) {
      // Update spring-damped swing physics from real head yaw/roll velocity + bass drop bounce!
      const dp = this._dreadPhys;
      const dt = dp.prevT ? clamp(t - dp.prevT, 0.004, 0.05) : 0.016;
      dp.prevT = t;
      const dYaw = (pose.yaw - dp.prevYaw) / dt;
      const dRoll = (pose.roll - dp.prevRoll) / dt;
      dp.prevYaw = pose.yaw;
      dp.prevRoll = pose.roll;
      // Spring force opposing head acceleration + gentle gravity return
      const targetX = clamp(-dYaw * 0.055 - dRoll * 0.075, -0.42, 0.42);
      dp.velX += ((targetX - dp.swayX) * 42 - dp.velX * 7.2) * dt;
      dp.swayX = clamp(dp.swayX + dp.velX * dt, -0.45, 0.45);
      const targetZ = clamp(bass * 0.22 + Math.abs(dYaw) * 0.03, 0, 0.36);
      dp.velZ += ((targetZ - dp.swayZ) * 38 - dp.velZ * 6.5) * dt;
      dp.swayZ = clamp(dp.swayZ + dp.velZ * dt, -0.1, 0.38);

      // Uses gentle headwear fit scaling (anchored at eye line so user can resize cap+dreads cleanly too!)
      const capScale = clamp((mc.scale ?? 1.18) * 0.94, 0.72, 1.60);
      const capW = clamp(mc.width ?? 1.06, 0.82, 1.36);
      const capPivot = mat4Mul(
        mat4TRSYXZ(0, 0.21 + mOffY, 0, 0, 0, 0, capScale * capW, capScale, capScale * (0.5 + 0.5 * capW)),
        mat4TRSYXZ(0, -0.21, 0, 0, 0, 0, 1, 1, 1)
      );
      const capHead = mat4Mul(headMat, capPivot);
      const cChild = (tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
        mat4Mul(capHead, mat4TRSYXZ(tx, ty, tz, rx, ry, rz, sx, sy, sz));

      // A) Vibrant Matte Sky-Blue Backward Snapback Cap Dome + Coral-Red Front Snapback Strap + Backward Visor
      const capTiltX = 0.04; // snug level brow sit (zero hollow back-wall peek!)
      const capY = 0.48;
      const capMat = {
        color: [1, 1, 1], colorMap: this.tex.capColor, bumpMap: this.tex.capBump, bumpScale: 0.14,
        rough: 0.54, metal: 0.0, clearcoat: 0.12, envGain: 0.55,
      };
      const capSolidBlue = { color: [0.22, 0.64, 0.96], rough: 0.52, metal: 0.0, clearcoat: 0.14, envGain: 0.55 };
      const coralStrapMat = { color: [0.95, 0.34, 0.28], rough: 0.42, metal: 0.0, clearcoat: 0.22, envGain: 0.55 };

      // Cull back faces of capDome so the hollow interior back wall NEVER peeks beneath the forehead rim!
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      this._drawMesh(this.meshes.capDome, cChild(0, capY, -0.02, capTiltX, 0, 0), headInv, capMat);
      gl.disable(gl.CULL_FACE);

      this._drawMesh(this.meshes.capButton, cChild(0, capY + 1.06, 0.02, capTiltX, 0, 0), headInv, capSolidBlue);
      // Signature chunky coral-red snapback back-strap right across the front forehead keyhole!
      this._drawMesh(this.meshes.capStrap,  cChild(0, capY + 0.16, 1.14, capTiltX - 0.05, 0, 0), headInv, coralStrapMat);
      // Backward-pointing sky-blue cap brim sitting cleanly at rear ear-top height (never leaking behind eyes!)
      this._drawMesh(this.meshes.capVisor,  cChild(0, capY + 0.24, -0.08, capTiltX + 0.10, 0, 0), headInv, capSolidBlue);

      // B) 16 Chunky Sculpted 3D Dark-Chocolate Dreadlocks — roots tucked INSIDE the cap rim, curving cleanly OUTSIDE cheeks!
      const dreadMat = {
        color: [1, 1, 1], colorMap: this.tex.dreadColor, bumpMap: this.tex.dreadBump, bumpScale: 0.30,
        rough: 0.70, metal: 0.0, clearcoat: 0.08, envGain: 0.38,
      };
      // Side locks sit strictly OUTSIDE cheeks (z >= -0.05, splayZ outward) so headOccluder NEVER bites into them!
      const dreadSpecs = [
        // Front temple/cheek-framing face locks curving cleanly outside cheekbones
        { side: -1, ang: 1.24, len: 1.56, rad: 0.92, r0: 0.96, splayZ: 0.14, splayX: 0.06, ph: 0.2 },
        { side:  1, ang: 1.24, len: 1.56, rad: 0.92, r0: 0.96, splayZ: 0.14, splayX: 0.06, ph: 1.4 },
        // Mid-ear chunky locks cascading cleanly past jaw
        { side: -1, ang: 1.44, len: 1.70, rad: 1.04, r0: 0.98, splayZ: 0.22, splayX: -0.02, ph: 0.9 },
        { side:  1, ang: 1.44, len: 1.70, rad: 1.04, r0: 0.98, splayZ: 0.22, splayX: -0.02, ph: 2.1 },
        { side: -1, ang: 1.66, len: 1.76, rad: 1.08, r0: 0.98, splayZ: 0.30, splayX: -0.08, ph: 1.8 },
        { side:  1, ang: 1.66, len: 1.76, rad: 1.08, r0: 0.98, splayZ: 0.30, splayX: -0.08, ph: 3.0 },
        // Outer bouncy ear-back locks (iconic reference flare!)
        { side: -1, ang: 1.58, len: 1.54, rad: 0.96, r0: 0.96, splayZ: 0.42, splayX: -0.10, ph: 2.6 },
        { side:  1, ang: 1.58, len: 1.54, rad: 0.96, r0: 0.96, splayZ: 0.42, splayX: -0.10, ph: 3.8 },
        // Back-side fuller locks
        { side: -1, ang: 1.94, len: 1.72, rad: 1.05, r0: 0.96, splayZ: 0.26, splayX: -0.18, ph: 3.3 },
        { side:  1, ang: 1.94, len: 1.72, rad: 1.05, r0: 0.96, splayZ: 0.26, splayX: -0.18, ph: 4.5 },
        { side: -1, ang: 2.26, len: 1.66, rad: 1.04, r0: 0.95, splayZ: 0.18, splayX: -0.24, ph: 4.1 },
        { side:  1, ang: 2.26, len: 1.66, rad: 1.04, r0: 0.95, splayZ: 0.18, splayX: -0.24, ph: 5.2 },
        // Rear neck locks (occluded cleanly behind neckOccluder from front, visible on side turns!)
        { side: -1, ang: 2.60, len: 1.60, rad: 1.00, r0: 0.94, splayZ: 0.12, splayX: -0.28, ph: 4.9 },
        { side:  1, ang: 2.60, len: 1.60, rad: 1.00, r0: 0.94, splayZ: 0.12, splayX: -0.28, ph: 5.9 },
        { side: -1, ang: 2.94, len: 1.52, rad: 0.98, r0: 0.94, splayZ: 0.06, splayX: -0.30, ph: 5.5 },
        { side:  1, ang: 2.94, len: 1.52, rad: 0.98, r0: 0.94, splayZ: 0.06, splayX: -0.30, ph: 0.6 },
      ];
      for (const ds of dreadSpecs) {
        const theta = ds.side * ds.ang;
        const rx0 = Math.sin(theta) * ds.r0;
        const rz0 = Math.cos(theta) * ds.r0 - 0.02;
        const ry0 = capY + 0.24; // tucked deeply inside the sky-blue cap dome so roots NEVER poke outside!
        const idleWave = Math.sin(t * 2.6 + ds.ph) * 0.04;
        const outRoll = ds.side * (ds.splayZ + dp.swayZ * 0.55 + bass * 0.10) + dp.swayX + idleWave;
        const outPitch = ds.splayX - Math.abs(dp.swayX) * 0.20 + Math.cos(t * 2.2 + ds.ph) * 0.025;
        // Rotate left side by PI around Y (positive determinant -> identical studio PBR lighting on both sides!)
        const rotY = (ds.side < 0 ? Math.PI : 0) + theta * 0.22;
        this._drawMesh(
          this.meshes.dreadStrand,
          cChild(rx0, ry0, rz0, outPitch, rotY, outRoll, ds.rad, ds.len, ds.rad),
          headInv,
          dreadMat
        );
      }

      // C) Sleek 3D Round Metallic Gold-Wire Glasses (clean single gold bridge bar + head-occluded arms + clear lenses!)
      const wireGold = { color: [1.0, 0.82, 0.34], rough: 0.12, metal: 0.96, envGain: 1.85 };
      const gy = 0.20;
      this._drawMesh(this.meshes.gRimL,   child(0, gy, 0.0), headInv, wireGold);
      this._drawMesh(this.meshes.gRimR,   child(0, gy, 0.0), headInv, wireGold);
      this._drawMesh(this.meshes.gBridge, child(0, gy + 0.05, 1.07), headInv, wireGold);
      for (const s of [-1, 1]) {
        this._drawMesh(this.meshes.gArm, child(s * 0.97, gy + 0.03, 0.28, 0, s * 0.04, 0), headInv, wireGold);
      }
      const clearBlueGlass = { color: [0.55, 0.76, 0.96], rough: 0.03, metal: 0.08, clearcoat: 1.0, alpha: 0.22, envGain: 1.65 };
      transQueue.push([this.meshes.gLensL, child(0, gy, 0.0), headInv, clearBlueGlass]);
      transQueue.push([this.meshes.gLensR, child(0, gy, 0.0), headInv, clearBlueGlass]);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // 2. 🕶️ 3D Liquid-Chrome Spiked Y2K Cyber Wraparound Shades
    // ═══════════════════════════════════════════════════════════════════════════
    if (fx.shades) {
      const chromeMat = { color: [0.96, 0.98, 1.0], rough: 0.06, metal: 1.0, clearcoat: 0.5, envGain: 1.95 };
      const sy = 0.20;
      this._drawMesh(this.meshes.cRimL,   child(0, sy, 0), headInv, chromeMat);
      this._drawMesh(this.meshes.cRimR,   child(0, sy, 0), headInv, chromeMat);
      this._drawMesh(this.meshes.cBridge, child(0, sy + 0.02, 1.08), headInv, chromeMat);
      for (const s of [-1, 1]) {
        // 3D Chrome Side Temple Arms — flush with outer hinge, slightly outward, cleanly occluded by headOccluder!
        this._drawMesh(this.meshes.cArm, child(s * 1.10, sy + 0.07, 0.12, 0, s * 0.03, 0), headInv, chromeMat);
        // 3 Sculpted 3D Liquid-Chrome Wing Blade Spikes flaring off each outer temple!
        this._drawMesh(this.meshes.spikeBlade, child(s * 1.04, sy + 0.28, 0.72, 0, 0, s * 0.28, s * 1.12, 1.0, 1.0), headInv, chromeMat);
        this._drawMesh(this.meshes.spikeBlade, child(s * 1.06, sy + 0.08, 0.70, 0, 0, s * -0.08, s * 0.95, 0.85, 0.9), headInv, chromeMat);
        this._drawMesh(this.meshes.spikeBlade, child(s * 1.00, sy - 0.12, 0.72, 0, 0, s * -0.38, s * 0.78, 0.72, 0.85), headInv, chromeMat);
      }
      const crimsonMirror = { color: [0.24, 0.03, 0.08], rough: 0.05, metal: 0.35, clearcoat: 1.0, alpha: 0.84, envGain: 1.7 };
      transQueue.push([this.meshes.cLensL, child(0, sy, 0), headInv, crimsonMirror]);
      transQueue.push([this.meshes.cLensR, child(0, sy, 0), headInv, crimsonMirror]);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // 3. 🥽 3D Sculpted Brushed Liquid-Silver Aerodynamic Y2K Speed Shades
    // ═══════════════════════════════════════════════════════════════════════════
    if (fx.speedShades) {
      const speedSilver = { color: [0.92, 0.94, 0.97], rough: 0.19, metal: 0.88, clearcoat: 0.75, envGain: 1.65 };
      const sy = 0.20;
      this._drawMesh(this.meshes.sRimL,   child(0, sy, 0), headInv, speedSilver);
      this._drawMesh(this.meshes.sRimR,   child(0, sy, 0), headInv, speedSilver);
      this._drawMesh(this.meshes.sBridge, child(0, sy + 0.05, 1.10), headInv, speedSilver);
      for (const s of [-1, 1]) {
        // Flush outer temple hinge, straight back to ear — far arm cleanly occluded behind nose & face!
        this._drawMesh(this.meshes.sArm, child(s * 1.11, sy + 0.04, 0.07, 0, s * 0.03, 0), headInv, speedSilver);
      }
      const jetMirror = { color: [0.05, 0.07, 0.10], rough: 0.04, metal: 0.22, clearcoat: 1.0, alpha: 0.90, envGain: 1.6 };
      transQueue.push([this.meshes.sLensL, child(0, sy, 0), headInv, jetMirror]);
      transQueue.push([this.meshes.sLensR, child(0, sy, 0), headInv, jetMirror]);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // 4. 👑 3D 360° Royal Metallic Gold Hip-Hop Crown + Faceted 3D Gems (User Size & Position Tunable!)
    // ═══════════════════════════════════════════════════════════════════════════
    if (fx.crown) {
      const cc = opts.crownConfig || { scale: 1.12, offsetY: 0, offsetX: 0 };
      const cScale = clamp(cc.scale ?? 1.12, 0.55, 1.85);
      const cOffY  = clamp(cc.offsetY ?? 0.0, -0.65, 0.85);
      const cOffX  = clamp(cc.offsetX ?? 0.0, -0.45, 0.45);
      const goldMat = { color: [1.0, 0.79, 0.25], rough: 0.14, metal: 0.96, envGain: 1.80 };
      const cy = 1.56 + cOffY + Math.sin(t * 3.2) * 0.035 + bass * 0.09;
      const cz = 0.08 + Math.max(0, 1.0 - cScale) * 0.42;
      const tilt = 0.11; // subtle regal forward tilt (hugs hairline cleanly, zero rear-rim droop!)
      const crownMat = child(cOffX, cy, cz, tilt, 0, 0, cScale, cScale, cScale);
      const kChild = (tx, ty, tz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
        mat4Mul(crownMat, mat4TRSYXZ(tx, ty, tz, rx, ry, rz, sx, sy, sz));

      // Backface culling cleanly removes hollow inner back-wall & rear rim (zero forehead 穿帮 or arch bite!)
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      this._drawMesh(this.meshes.crownBand, crownMat, headInv, goldMat);
      this._drawMesh(this.meshes.crownRim,  crownMat, headInv, goldMat);
      gl.disable(gl.CULL_FACE);

      const gemSpecs = [
        { ang: 0,     col: [0.22, 0.92, 1.0], em: [0.08, 0.45, 0.62], sc: 1.22 },
        { ang: -0.48, col: [1.0, 0.18, 0.36], em: [0.50, 0.06, 0.16], sc: 0.95 },
        { ang:  0.48, col: [1.0, 0.18, 0.36], em: [0.50, 0.06, 0.16], sc: 0.95 },
        { ang: -0.96, col: [0.22, 0.92, 1.0], em: [0.08, 0.45, 0.62], sc: 0.85 },
        { ang:  0.96, col: [0.22, 0.92, 1.0], em: [0.08, 0.45, 0.62], sc: 0.85 },
      ];
      for (const gm of gemSpecs) {
        this._drawMesh(
          this.meshes.gem,
          kChild(Math.sin(gm.ang) * 1.00, -0.04, Math.cos(gm.ang) * 1.00, 0, gm.ang, 0, gm.sc, gm.sc, gm.sc),
          headInv,
          { color: gm.col, emissive: gm.em, rough: 0.05, metal: 0.15, clearcoat: 1.0, envGain: 1.6 }
        );
      }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // 5. ⛓️ 3D 24K Gold Cuban Link Chain + 3D Hexagonal "$" Diamond Medallion (draped cleanly on neck/chest!)
    // ═══════════════════════════════════════════════════════════════════════════
    if (fx.chain) {
      const goldMat = { color: [1.0, 0.78, 0.22], rough: 0.14, metal: 0.96, envGain: 1.80 };
      const cy = -1.68 - bass * 0.09;
      this._drawCubanChain(headMat, headInv, cy, -0.02, 1.24, 0.88, 0.48, 24, 1.06, goldMat);

      const swingY = Math.sin(t * 2.4) * 0.22;
      const medMat = child(0, cy - 0.72, 0.88, 0.10, swingY, 0);
      this._drawMesh(
        this.meshes.medallion,
        medMat,
        headInv,
        { color: [1, 1, 1], colorMap: this.tex.goldDollar, rough: 0.18, metal: 0.88, envGain: 1.55 }
      );
      // 6 Sparkling 3D Diamond Studs on the Medallion Corners
      const diaMat = { color: [1, 1, 1], emissive: [0.45, 0.72, 1.0], rough: 0.02, metal: 0.1, clearcoat: 1.0, envGain: 1.8 };
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 6;
        const dm = mat4Mul(medMat, mat4TRSYXZ(Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0.075, 0, t * 2, 0, 1, 1, 1));
        this._drawMesh(this.meshes.diamond, dm, headInv, diaMat);
      }
    }

    // Draw semi-transparent 3D glossy lenses last with depth-read ON, depth-write OFF!
    if (transQueue.length > 0) {
      gl.depthMask(false);
      for (const [mesh, wMat, invMat, matCfg] of transQueue) {
        this._drawMesh(mesh, wMat, invMat, matCfg);
      }
      gl.depthMask(true);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // 6. 🔥 True 3D Volumetric Perspective Blazing Laser Eyes (6-DOF Forward Gaze Beams!)
    // ═══════════════════════════════════════════════════════════════════════════
    if (fx.lasers) {
      this._render3DLasers(t, F, fx, spec, headMat, headInv);
    }

    gl.bindVertexArray(null);
    return true;
  }
}
