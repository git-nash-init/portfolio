// Console dial shader: a machined strip with a knurled drum behind a glass lens.
// Text comes from an atlas (R = glyph coverage, G = blurred coverage for the engraved look).

export const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
uniform float uW;        // strip width, CSS px
uniform float uH;        // strip height, CSS px
uniform float uDpr;
uniform vec4  uWin;      // window centre x, centre y (from strip top), half width, half height
uniform float uR;        // drum radius, CSS px
uniform float uSp;       // angle between stops, radians
uniform float uPos;      // drum position in stops
uniform float uVel;      // stops per second
uniform float uCount;    // number of stops
uniform float uCols;     // atlas cells per row
uniform vec2  uAtlasSize; // atlas size in cell units (CELL px)
uniform float uScr;      // screw inset from each end, 0 = none
uniform vec4  uN0;       // nudge buttons: x, y, press, hover
uniform vec4  uN1;
uniform sampler2D uAtlas;
out vec4 outColor;

const vec2 CELL = vec2(288.0, 112.0);
const vec3 AMBER = vec3(1.0, 0.36, 0.07);

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x),
             mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
}
float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float sq(float x) { return x * x; }
// antialiased coverage of (d < 0), d in CSS px
float cov(float d) { return clamp(0.5 - d * uDpr, 0.0, 1.0); }

vec3 toSrgb(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

// ---------------------------------------------------------------- body
void screw(inout vec3 c, vec2 p, vec2 ctr, float ang) {
  vec2 q = p - ctr;
  float r = length(q);
  if (r > 9.0) return;
  float sink = cov(r - 7.0) * (1.0 - cov(r - 5.2));
  float lit = clamp(0.5 + 0.5 * q.y / max(r, 0.01), 0.0, 1.0);
  c = mix(c, vec3(0.005) + vec3(0.15, 0.152, 0.16) * pow(lit, 2.6), sink);
  float head = cov(r - 5.2);
  vec3 hc = vec3(0.040, 0.041, 0.045) * (1.25 - 0.55 * q.y / 5.2);
  hc *= 0.85 + 0.30 * hash12(vec2(floor(r * uDpr * 1.3), 5.0));
  vec2 s = vec2(cos(ang) * q.x + sin(ang) * q.y, -sin(ang) * q.x + cos(ang) * q.y);
  hc += vec3(0.07) * cov(abs(s.y - 1.25) - 0.3);
  hc = mix(hc, vec3(0.003), cov(abs(s.y) - 0.95));
  c = mix(c, hc, head);
}

vec3 bodyColor(vec2 p) {
  vec2 dp = floor(p * uDpr);
  float g = hash12(dp);
  float g2 = vnoise(p * 1.7);
  vec3 c = vec3(0.021, 0.022, 0.025);
  c *= 0.80 + 0.40 * g * g + 0.12 * (g2 - 0.5);
  // soft key light from above: falls off down the face and to the sides
  c *= mix(1.55, 0.62, smoothstep(0.0, uH, p.y));
  float sx = (p.x - uWin.x) / (uW * 0.5);
  float side = exp(-sx * sx * 1.6);
  c *= 0.72 + 0.55 * side;
  // bead-blast glints
  c += vec3(0.030) * step(0.988, hash12(dp + 17.0)) * (1.0 - p.y / uH);
  // a very soft sheen of the scene above, pooling under the top edge
  c += vec3(0.008, 0.010, 0.014) * exp(-p.y / 8.0) * (0.5 + 0.5 * side);
  // top chamfer: a bright machined break, then a hairline shadow
  float ch = smoothstep(2.6, 0.2, p.y);
  float streak = 0.75 + 0.5 * vnoise(vec2(p.x * 0.05, 3.0));
  c = mix(c, vec3(0.30, 0.31, 0.33) * streak * (0.6 + 0.6 * exp(-sx * sx * 2.0)), ch * 0.92);
  c *= 1.0 - 0.55 * smoothstep(1.2, 0.0, abs(p.y - 3.3));
  c *= 0.25 + 0.75 * smoothstep(0.0, 1.1, p.y);       // contact shadow against the scene above
  // second, finer chamfer line
  c += vec3(0.050, 0.052, 0.056) * smoothstep(0.75, 0.0, abs(p.y - 6.6)) * (0.35 + 0.65 * side) * streak;
  c *= 1.0 - 0.40 * smoothstep(0.8, 0.0, abs(p.y - 7.7));
  if (uScr > 0.0) {
    screw(c, p, vec2(uScr, uH * 0.5), 0.6);
    screw(c, p, vec2(uW - uScr, uH * 0.5), -1.1);
  }
  return c;
}

// ---------------------------------------------------------------- drum
vec3 drumColor(vec2 p, out float valid, out vec4 em, out float halo) {
  em = vec4(0.0); halo = 0.0;
  float top = uWin.y - uWin.w;
  float hgt = uWin.w * 2.0;
  float yd = p.y - top;                 // 0..hgt down the drum
  float k = hgt / 80.0;                 // layout unit
  float xn = (p.x - uWin.x) / uR;
  valid = step(abs(xn), 0.999);
  xn = clamp(xn, -0.999, 0.999);
  float cz = sqrt(1.0 - xn * xn);
  float th = asin(xn);
  float sp = uSp * uR;                  // CSS px per stop at the centre
  float u = uPos + th / uSp;
  float pxs = sp * cz;                  // CSS px per stop here (foreshortened)
  float smear = abs(uVel) * 0.010;      // stops travelled during the exposure

  // vertical profile: beads at the rims, a groove above the grip band
  float ny = 0.0;
  float dark = 1.0;
  float rimT = (yd - 2.8 * k) / (1.7 * k);
  if (abs(rimT) < 1.0) ny = -rimT * 0.85;
  float rimB = (yd - (hgt - 2.7 * k)) / (1.6 * k);
  if (abs(rimB) < 1.0) ny = -rimB * 0.85;
  float gr = (yd - 59.0 * k) / (1.2 * k);
  if (abs(gr) < 1.0) { ny = gr * 0.9; dark = 0.35 + 0.65 * abs(gr); }
  float gr2 = (yd - 4.9 * k) / (0.6 * k);
  if (abs(gr2) < 1.0) { ny = gr2 * 0.8; dark = 0.45 + 0.55 * abs(gr2); }

  // grip band: straight diagonal cuts, each land with a lit and a shaded flank
  float kb0 = 60.6 * k, kb1 = hgt - 4.6 * k;
  float inK = cov(kb0 - yd) * cov(yd - kb1);
  vec3 n = vec3(xn, ny, cz);
  float kn = 0.0, ridge = 0.0, lineId = 0.0;
  if (inK > 0.0) {
    float per = 6.2 * k;                               // pitch, CSS px
    float ab = u * sp / per;
    float f = fract(ab) - 0.5;
    float fw = 0.8 / (per * cz * uDpr);                // pixel footprint in pattern units
    float fade = smoothstep(2.6, 5.0, per * cz * uDpr) * (1.0 - smoothstep(0.15, 0.6, smear * sp / per));
    float sg = clamp(f / fw, -1.0, 1.0) * clamp((0.5 - abs(f)) / fw, 0.0, 1.0);
    kn = fade * inK;
    vec3 t = vec3(cz, 0.0, -xn);
    n = normalize(n + kn * 0.95 * sg * t);
    float facet = 0.5 - 0.5 * sg;                      // the flank that faces the light
    float groove = 1.0 - smoothstep(0.0, 0.07 + fw, 0.5 - abs(f));
    float grip = exp(-sq(xn / 0.36));
    float sh = mix(0.22, 1.20 + 0.55 * grip, facet) * (1.0 - 0.90 * groove);
    sh *= 1.0 - 0.45 * smoothstep(0.55, 1.0, abs((yd - 0.5 * (kb0 + kb1)) / (0.5 * (kb1 - kb0))));   // flutes are rounded off at both ends
    dark *= mix(1.0, sh, kn);
    dark *= mix(1.0, 0.80, inK * (1.0 - fade));
    ridge = exp(-sq(f / (0.06 + fw))) * kn;
    lineId = floor(ab);
  } else {
    n = normalize(n);
  }

  // satin metal, lathe-turned: every device row is its own fine scratch
  vec3 L = normalize(vec3(-0.16, 0.60, 0.78));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  vec3 T = normalize(vec3(n.z, 0.0, -n.x));
  float dif = max(dot(n, L), 0.0);
  float tH = dot(T, H);
  float nH = max(dot(n, H), 0.0);
  float row = floor(yd * uDpr);
  float r1 = hash12(vec2(row, 3.0));
  float r2 = vnoise(vec2(u * 6.0 + r1 * 57.0, row));
  float r3 = vnoise(vec2(u * 23.0 + r1 * 91.0, row));
  float st = 0.45 * r1 + 0.35 * r2 + 0.20 * r3;
  float brush = 0.76 + 0.48 * st;
  float tHs = tH + (st - 0.5) * 0.10;
  float sinS = sqrt(max(1.0 - tHs * tHs, 0.0));
  float specWide = pow(sinS, 18.0) * (0.55 + 0.90 * st);
  float specTight = pow(sinS, 220.0);
  vec3 alb = vec3(0.30, 0.29, 0.268);
  float fres = pow(1.0 - cz, 2.5);
  float form = pow(cz, 0.85);                         // the cylinder turning away from the light
  vec3 c = alb * (0.03 + 0.62 * dif * form) * brush;
  c += vec3(0.42, 0.41, 0.385) * specWide * mix(1.0, 0.30, kn) * (0.45 + 0.55 * nH);
  c += vec3(0.34, 0.34, 0.33) * specTight * (0.4 + 1.2 * st) * (1.0 - kn);
  // the crests of the cuts catch the key light as they pass under it
  float gl0 = exp(-sq((xn + 0.10) / 0.40));
  c += vec3(1.0, 0.97, 0.90) * ridge * gl0 * (0.22 + 0.75 * step(0.55, hash12(vec2(lineId, 5.0))));
  // a cool, dim rim light from the right of the room models the far shoulder
  float rim = exp(-sq((xn - 0.90) / 0.10)) + 0.45 * exp(-sq((xn + 0.93) / 0.07));
  c += vec3(0.030, 0.038, 0.052) * rim * brush * (1.0 - 0.5 * kn);
  c += vec3(0.010, 0.012, 0.016) * fres;
  // barrel crown, and one sharp polished land just above the groove
  float vv = yd / hgt - 0.40;
  c *= 1.0 - 0.34 * smoothstep(0.22, 0.52, abs(vv + 0.02));
  c += vec3(0.07, 0.069, 0.066) * exp(-sq((vv + 0.06) / 0.10)) * form * brush * (1.0 - kn);
  c += vec3(0.46, 0.455, 0.44) * exp(-sq((yd - 57.3 * k) / (0.45 * k))) * form * (0.6 + 0.8 * st) * (0.35 + 0.65 * gl0);
  c *= dark;

  // engraved scale -------------------------------------------------
  vec3 paint = vec3(0.005, 0.005, 0.006) + vec3(0.012) * specWide;
  // the numeral band is black-anodised, like a lens barrel: light engraving on a dark ground
  float band = cov(15.6 * k - yd) * cov(yd - 57.0 * k);
  vec3 bandc = c * 0.085 + vec3(0.006, 0.006, 0.007) + vec3(0.05, 0.05, 0.052) * specWide * form;
  bandc *= 1.0 - 0.5 * exp(-(yd - 15.6 * k) / (1.6 * k));   // the steel shoulder above shades its top edge
  bandc += vec3(0.10) * exp(-sq((yd - 56.6 * k) / (0.5 * k))) * form * (0.4 + specWide);
  c = mix(c, bandc, band);
  vec3 fill = vec3(0.80, 0.77, 0.69) * (0.30 + 0.70 * form);
  float t0 = 6.0 * k;
  float hsoft = 1.0 / uDpr + smear * pxs;
  // ticks: a long one at each project, four short ones between two projects
  float dMin = abs(u * 5.0 - floor(u * 5.0 + 0.5)) / 5.0 * pxs;
  float dStop = abs(u - floor(u + 0.5)) * pxs;
  float inR = step(-0.02, u) * step(u, uCount - 0.98);
  float wS = 1.05 * max(k, 0.8), wD = 0.80 * max(k, 0.8);
  float tS = clamp((wS * cz - dStop) / hsoft + 0.5, 0.0, 1.0) * cov(t0 - yd) * cov(yd - (t0 + 8.0 * k));
  float tD = clamp((wD * cz - dMin) / hsoft + 0.5, 0.0, 1.0) * cov(t0 - yd) * cov(yd - (t0 + 5.0 * k));
  float tick = max(tS, tD) * inR * smoothstep(0.30, 0.55, cz);
  c = mix(c, paint, tick * 0.985);

  // dates and names from the atlas
  float si = floor(u + 0.5);
  float okc = (si < 0.0 || si > uCount - 1.0) ? 0.0 : 1.0;
  float arow = floor((si + 0.5) / uCols);
  vec2 cellId = vec2(si - arow * uCols, arow);
  // a whole stop fades as one, and is gone well before it reaches the window edge
  float V = smoothstep(0.50, 0.70, cos(clamp((si - uPos) * uSp, -1.57, 1.57)));
  float fit = min(1.0, sp * 0.97 / (131.14 * k));     // narrow screens: shrink a cell so it never crops
  vec2 cs = vec2(131.14, 51.0) * k * fit;             // cell size on the drum, CSS px
  vec2 l = vec2((u - si) * sp / cs.x + 0.5, (yd - 36.0 * k) / cs.y + 0.5);
  if (okc * V > 0.001 && l.x > 0.0 && l.x < 1.0 && l.y > 0.0 && l.y < 1.0) {
    vec2 uv = (cellId + l) * CELL / uAtlasSize;
    vec2 gx = vec2((1.0 / (uDpr * max(cz, 0.06)) + smear * sp) / cs.x * CELL.x / uAtlasSize.x, 0.0);
    vec2 gy = vec2(0.0, 1.0 / (uDpr * cs.y) * CELL.y / uAtlasSize.y);
    vec2 off = vec2(0.0, 1.0 / cs.y * CELL.y / uAtlasSize.y);
    float dsel = abs(si - uPos);
    float aRaw = textureGrad(uAtlas, uv, gx, gy).r * V;
    float a0 = aRaw * smoothstep(0.22, 0.50, dsel);     // outside the glass a date only appears once it is clear of the pill
    float gU = textureGrad(uAtlas, uv - off, gx, gy).g;
    float gD = textureGrad(uAtlas, uv + off, gx, gy).g;
    float up = max(gD - gU, 0.0) * V * smoothstep(0.22, 0.50, dsel);
    float dn = max(gU - gD, 0.0) * V * smoothstep(0.22, 0.50, dsel);                 // near a lower edge
    // the land around the cut: a shadowed break above, a bright burr below
    float w = exp(-sq((si - uPos) / 0.30));
    c *= 1.0 - 0.55 * up * (1.0 - a0) * (1.0 - w);
    c += vec3(0.10) * dn * (1.0 - a0) * (0.30 + specWide) * form * (1.0 - w);
    // lit dial: the fill warms as the date comes under the index
    vec3 lit = vec3(1.0, 0.64, 0.24) * 1.22;
    vec3 pc = mix(fill, lit, w);
    pc *= 1.0 - 0.62 * clamp(up * 2.2, 0.0, 1.0) * (1.0 - w);
    pc += vec3(0.20) * clamp(dn * 2.2, 0.0, 1.0) * form * (1.0 - w);
    c = mix(c, pc, a0 * 0.985);
    em = vec4(mix(vec3(0.40, 0.38, 0.34), vec3(1.0, 0.85, 0.58) * 1.18, w), aRaw);
    halo = w * (textureLod(uAtlas, uv, 5.4).r + textureLod(uAtlas, uv, 4.2).r) * V;
    // the glow dies away before the edge of its cell, so no cell outline shows through the glass
    halo *= smoothstep(0.0, 0.14, l.x) * smoothstep(1.0, 0.86, l.x) * smoothstep(0.0, 0.16, l.y) * smoothstep(1.0, 0.84, l.y);
  }
  return c;
}

void nudgeBtn(inout vec3 c, vec2 p, vec4 b, float dir) {
  vec2 q = p - b.xy;
  vec2 hs = vec2(16.0, 20.0);
  float dw = sdRoundBox(q, hs + 2.2, 5.5);
  if (dw > 3.0) return;
  float gyw = sdRoundBox(q + vec2(0.0, 0.5), hs + 2.2, 5.5) - sdRoundBox(q - vec2(0.0, 0.5), hs + 2.2, 5.5);
  float lipm = cov(dw - 1.1) * (1.0 - cov(dw));
  c = mix(c, vec3(0.012) + vec3(0.20, 0.205, 0.215) * (1.0 + 0.9 * b.w) * pow(clamp(0.5 + 0.5 * gyw, 0.0, 1.0), 2.5), lipm);
  c = mix(c, vec3(0.0035), cov(dw));
  float pr = b.z;
  vec2 qc = q - vec2(0.0, pr * 2.0);
  float dc = sdRoundBox(qc, hs, 3.5);
  float cap = cov(dc) * cov(sdRoundBox(q, hs + 0.8, 4.3));
  vec3 cc = vec3(0.064, 0.065, 0.070) * (0.86 + 0.22 * hash12(vec2(floor(p.y * uDpr), 4.0)));
  cc *= mix(1.75, 0.60, smoothstep(-1.0, 1.0, qc.y / hs.y)) * (1.0 + 0.15 * b.w) * (1.0 - 0.50 * pr);
  float gy = sdRoundBox(qc + vec2(0.0, 0.5), hs, 3.5) - sdRoundBox(qc - vec2(0.0, 0.5), hs, 3.5);
  cc = mix(cc, vec3(0.012) + vec3(0.34, 0.345, 0.36) * pow(clamp(0.5 - 0.5 * gy, 0.0, 1.0), 2.2) * (1.0 + 0.9 * b.w) * (1.0 - 0.75 * pr), smoothstep(-1.8, -0.3, dc));
  float wd = q.y + hs.y + 2.2;
  cc *= 1.0 - mix(0.22 * exp(-wd / 2.0), 0.90 * exp(-wd / 4.5), pr);
  float xo = qc.x * dir;
  float cut = cov(abs(xo + abs(qc.y) * 0.62 - 2.8) - 1.45) * cov(abs(qc.y) - 8.5);
  cc = mix(cc, vec3(0.66, 0.63, 0.56) * (1.0 + 0.35 * b.w) * (1.0 - 0.35 * pr), cut);
  c = mix(c, cc, cap);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x / uDpr, uH - gl_FragCoord.y / uDpr);
  vec3 c = bodyColor(p);

  // window recess
  vec2 wq = p - uWin.xy;
  float d = sdRoundBox(wq, uWin.zw, 5.0);
  if (d < 12.0) {
    float gy = sdRoundBox(wq + vec2(0.0, 0.5), uWin.zw, 5.0) - sdRoundBox(wq - vec2(0.0, 0.5), uWin.zw, 5.0);
    // a raised bezel frames the window: lit along its upper outer edge, shaded along the lower
    float bz = cov(d - 8.5) * (1.0 - cov(d - 2.4));
    c = mix(c, c * 1.55 + vec3(0.004), bz);
    c += vec3(0.16, 0.162, 0.17) * cov(abs(d - 8.3) - 0.55) * pow(clamp(0.5 - 0.5 * gy, 0.0, 1.0), 2.0);
    c *= 1.0 - 0.6 * cov(abs(d - 9.3) - 0.8) * clamp(0.5 + 0.5 * gy, 0.0, 1.0);
    float cham = cov(d - 2.4) * (1.0 - cov(d));
    float lit = pow(clamp(0.5 + 0.5 * gy, 0.0, 1.0), 2.4);
    vec3 chc = vec3(0.010) + vec3(0.55, 0.555, 0.57) * lit * (0.8 + 0.4 * vnoise(vec2(p.x * 0.07, 1.0)));
    c = mix(c, chc, cham);
    float inside = cov(d);
    if (inside > 0.0) {
      float kk = uWin.w / 40.0;
      // cursor lens: a domed oblong of glass riding on a slim bridge
      // on narrow screens the lens narrows with the stops, so neighbours never sit under the glass
      vec2 lhs = vec2(min(84.0 * kk, max(uSp * uR * 0.56, 44.0)), 29.0 * kk);
      vec2 lq = wq - vec2(0.0, -3.5 * kk);
      float dl = sdRoundBox(lq, lhs, lhs.y);
      vec2 sp = p;
      if (dl < 0.0) {
        float t = smoothstep(-5.0 * kk, 0.0, dl);
        float mag = 1.12;
        sp = p - lq + lq / mag * (1.0 + (mag - 1.0) * t * t);
      }
      float valid;
      vec4 em; float halo;
      vec3 dc = drumColor(sp, valid, em, halo);
      float gap = smoothstep(-0.6, -1.9, d);              // dark gap around the drum
      dc *= gap * valid;
      // occlusion from the recess walls: heavy under the top lip, light at the sides
      float topD = wq.y + uWin.w;
      float ao = (1.0 - 0.55 * exp(-topD / 4.0) - 0.15 * exp(-topD / 20.0)) * (1.0 - 0.55 * smoothstep(7.5, 3.5, topD))
               * (1.0 - 0.45 * exp(-(uWin.w - wq.y) / 3.0))
               * (1.0 - 0.62 * exp(-(uWin.z - abs(wq.x)) / 6.0));
      dc *= ao;
      float dx = wq.x;
      float inL = cov(dl);
      // shadows of bridge and lens on the drum
      float shBar = 0.40 * exp(-sq((dx - 2.8) / 1.9));
      float dls = sdRoundBox(lq - vec2(1.5, 3.6), lhs + 2.0, lhs.y + 2.0);
      float shLens = 0.62 * smoothstep(5.0, -1.5, dls);
      dc *= 1.0 - max(shBar, shLens) * (1.0 - inL);
      // smoked glass: the drum drops to a dark ground and the lit date burns through it
      vec3 gc = dc * vec3(0.150, 0.158, 0.180) + vec3(0.002, 0.0025, 0.004);
      gc *= 1.0 - 0.45 * smoothstep(-6.0 * kk, 0.0, dl);
      gc += vec3(1.0, 0.50, 0.16) * 0.24 * halo * ao;
      gc = mix(gc, em.rgb, em.a);
      // top specular arc following the dome, a small hot spot, a faint caustic at the foot
      float arcx = exp(-sq((lq.x + lhs.x * 0.18) / (lhs.x * 0.55)));
      gc += vec3(0.16, 0.175, 0.20) * exp(-sq((dl + 4.5 * kk) / (1.3 * kk))) * smoothstep(0.0, -lhs.y * 0.6, lq.y) * arcx;
      vec2 sd = (lq - lhs * vec2(-0.66, -0.58) - vec2(clamp(uVel * 0.8, -5.0, 5.0), 0.0)) / (vec2(5.0, 1.8) * kk);
      gc += vec3(0.40, 0.43, 0.48) * exp(-dot(sd, sd));
      gc += vec3(0.035, 0.032, 0.026) * exp(-sq((dl + 4.0 * kk) / (2.0 * kk))) * smoothstep(0.0, lhs.y * 0.7, lq.y) * exp(-sq(lq.x / (lhs.x * 0.6)));
      dc = mix(dc, gc, inL);
      // bridge rods above and below the lens
      float bar = cov(abs(dx) - 2.1) * (1.0 - cov(dl - 2.0));
      float rx = dx / 2.1;
      vec3 bc = (vec3(0.022) + vec3(0.50, 0.50, 0.52) * exp(-sq((rx + 0.30) / 0.42)) + vec3(0.05, 0.06, 0.08) * exp(-sq((rx - 0.8) / 0.25)))
              * (1.0 - 0.75 * exp(-topD / 5.0)) * (1.0 - 0.5 * exp(-(2.0 * uWin.w - topD) / 3.0));
      bc = mix(bc, AMBER * 1.05 * (1.0 - 0.6 * exp(-topD / 5.0)), cov(abs(dx) - 0.5));
      dc = mix(dc, bc, bar);
      // polished bezel around the glass
      float ring = cov(dl - 2.0) * (1.0 - cov(dl));
      float gyl = sdRoundBox(lq + vec2(0.0, 0.5), lhs, lhs.y) - sdRoundBox(lq - vec2(0.0, 0.5), lhs, lhs.y);
      float tt = clamp(dl / 2.0, 0.0, 1.0) * 2.0 - 1.0;
      float rl = clamp(0.5 - 0.5 * gyl * tt, 0.0, 1.0);
      vec3 rc = vec3(0.018) + vec3(0.66, 0.66, 0.68) * pow(rl, 2.2) + vec3(0.10, 0.07, 0.03) * (1.0 - rl) * step(tt, 0.0);
      dc = mix(dc, rc, ring);
      // cover glass over the whole window: a soft reflection of the key light
      float gl = smoothstep(uWin.w * 0.9, 0.0, topD + 0.36 * dx * dx / uWin.z);
      dc += vec3(0.020, 0.022, 0.026) * gl;
      c = mix(c, dc, inside);
    }
  }

  nudgeBtn(c, p, uN0, -1.0);
  nudgeBtn(c, p, uN1, 1.0);

  c = toSrgb(c);
  float n1 = hash12(gl_FragCoord.xy + 0.37), n2 = hash12(gl_FragCoord.xy + 19.19);
  c += (n1 + n2 - 1.0) / 255.0;
  outColor = vec4(c, 1.0);
}`;
