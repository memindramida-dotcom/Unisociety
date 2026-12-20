precision highp float;

varying vec2 v_texCoord;

uniform sampler2D u_image;
uniform float u_aspectRatio;

// MediaPipe Face Mesh normalized landmarks (UV space: bottom-left origin)
uniform vec2 u_leftCheekbone;   // Landmark #116
uniform vec2 u_rightCheekbone;  // Landmark #345
uniform vec2 u_leftJaw;         // Landmark #172
uniform vec2 u_rightJaw;        // Landmark #397
uniform vec2 u_noseCenter;      // Landmark #1
uniform vec2 u_chinTip;         // Landmark #152

// Real-time 3D Liquify Sculpt Parameters
uniform float u_cheekboneSlim;  // -0.30 to 1.00
uniform float u_jawReduction;   //  0.00 to 1.00
uniform float u_noseWing;       //  0.00 to 1.00
uniform float u_chinLength;     // -0.50 to 0.50
uniform float u_faceRadius;     // Strict per-face ROI radius (prevents background/neighbor warp)

// Aspect-corrected localized radial liquify push (backward UV mapping)
vec2 liquifyPush(
  vec2 uv,
  vec2 origin,
  vec2 target,
  float radius,
  float strength,
  float aspect
) {
  if (abs(strength) < 0.0001 || radius <= 0.0001) {
    return uv;
  }

  vec2 delta = uv - origin;
  vec2 deltaAspect = vec2(delta.x * aspect, delta.y);
  float dist = length(deltaAspect);

  if (dist >= radius) {
    return uv;
  }

  float normDist = dist / radius;
  float falloff = 1.0 - normDist * normDist;
  float weight = falloff * falloff;

  vec2 moveVec = (target - origin) * strength * weight;
  return uv - moveVec;
}

void main() {
  vec2 uv = v_texCoord;

  // Compute strict face center & local bounding mask so warp NEVER leaks outside this face
  vec2 cheekMid = (u_leftCheekbone + u_rightCheekbone) * 0.5;
  vec2 jawMid = (u_leftJaw + u_rightJaw) * 0.5;
  vec2 faceCenter = mix(u_noseCenter, (cheekMid + jawMid) * 0.5, 0.35);

  vec2 toFace = uv - faceCenter;
  vec2 toFaceAspect = vec2(toFace.x * u_aspectRatio, toFace.y);
  float distFromFace = length(toFaceAspect);

  // Strict outer cutoff: pixels beyond 1.15x faceRadius stay 100% untouched
  float outerLimit = max(u_faceRadius * 1.15, 0.01);
  if (distFromFace >= outerLimit) {
    gl_FragColor = texture2D(u_image, uv);
    return;
  }

  // Smooth boundary damping near the edge of the face ROI
  float roiMask = 1.0 - smoothstep(u_faceRadius * 0.78, outerLimit, distFromFace);

  // Face-aligned 3D rotation axes derived from live cheekbones & nose-to-chin vector
  vec2 cheekVec = u_rightCheekbone - u_leftCheekbone;
  float cheekSpan = max(length(vec2(cheekVec.x * u_aspectRatio, cheekVec.y)), 0.02);
  vec2 cheekAxis = normalize(cheekVec + vec2(0.00001, 0.0));

  vec2 chinVec = u_chinTip - u_noseCenter;
  vec2 chinAxis = normalize(chinVec + vec2(0.0, -0.00001));

  vec2 warpedUV = uv;

  // 1. Cheekbone Slimming (#116 & #345 pushed inward toward cheek midpoint)
  float cheekRadius = min(cheekSpan * 0.42, u_faceRadius * 0.52);
  float cheekStrength = clamp(u_cheekboneSlim, -0.30, 1.0) * 0.14 * roiMask;
  warpedUV = liquifyPush(warpedUV, u_leftCheekbone, cheekMid, cheekRadius, cheekStrength, u_aspectRatio);
  warpedUV = liquifyPush(warpedUV, u_rightCheekbone, cheekMid, cheekRadius, cheekStrength, u_aspectRatio);

  // 2. Jawline Reduction (#172 & #397 tapered inward toward lower-center axis)
  float jawRadius = min(cheekSpan * 0.48, u_faceRadius * 0.56);
  vec2 jawTarget = mix(u_noseCenter, u_chinTip, 0.48);
  float jawStrength = clamp(u_jawReduction, 0.0, 1.0) * 0.17 * roiMask;
  warpedUV = liquifyPush(warpedUV, u_leftJaw, jawTarget, jawRadius, jawStrength, u_aspectRatio);
  warpedUV = liquifyPush(warpedUV, u_rightJaw, jawTarget, jawRadius, jawStrength, u_aspectRatio);

  // 3. Nose Wing Narrowing (symmetric alar pinch along rotated cheekAxis around #1)
  float noseWingOffset = cheekSpan * 0.145;
  vec2 leftWing = u_noseCenter - cheekAxis * (noseWingOffset / max(u_aspectRatio, 0.01));
  vec2 rightWing = u_noseCenter + cheekAxis * (noseWingOffset / max(u_aspectRatio, 0.01));
  float noseRadius = min(cheekSpan * 0.24, u_faceRadius * 0.30);
  float noseStrength = clamp(u_noseWing, 0.0, 1.0) * 0.22 * roiMask;
  warpedUV = liquifyPush(warpedUV, leftWing, u_noseCenter, noseRadius, noseStrength, u_aspectRatio);
  warpedUV = liquifyPush(warpedUV, rightWing, u_noseCenter, noseRadius, noseStrength, u_aspectRatio);

  // 4. Chin Length Adjustment (#152 extended or shortened along chinAxis)
  float chinRadius = min(cheekSpan * 0.40, u_faceRadius * 0.46);
  float chinDelta = clamp(u_chinLength, -0.5, 0.5) * 0.22 * roiMask;
  vec2 chinTarget = u_chinTip + chinAxis * (cheekSpan * 0.35);
  warpedUV = liquifyPush(warpedUV, u_chinTip, chinTarget, chinRadius, chinDelta, u_aspectRatio);

  warpedUV = clamp(warpedUV, vec2(0.001), vec2(0.999));
  gl_FragColor = texture2D(u_image, warpedUV);
}
