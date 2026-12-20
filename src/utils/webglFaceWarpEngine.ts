import proWebGLFaceWarpFrag from '../shaders/ProWebGLFaceWarp.glsl?raw';
import type { ProFaceSculptSettings } from '../config/ProFaceSculptConfig';

export interface NormalizedPoint {
  x: number; // 0..1 (left -> right)
  y: number; // 0..1 (top -> bottom, screen space)
}

export interface FaceWarpLandmarks {
  leftCheekbone: NormalizedPoint;  // MediaPipe #116
  rightCheekbone: NormalizedPoint; // MediaPipe #345
  leftJaw: NormalizedPoint;        // MediaPipe #172
  rightJaw: NormalizedPoint;       // MediaPipe #397
  noseCenter: NormalizedPoint;     // MediaPipe #1
  chinTip: NormalizedPoint;        // MediaPipe #152
  faceRadius: number;              // Normalized radius in aspect-corrected space
}

export interface FaceSeatBox {
  x: number;      // percentage 0..100
  y: number;      // percentage 0..100
  width: number;  // percentage 0..100
  height: number; // percentage 0..100
}

export interface FaceWarpRenderTarget {
  userId: string;
  baseStyle: 'female' | 'male' | 'neutral';
  box: FaceSeatBox;
  landmarks: FaceWarpLandmarks;
  settings: ProFaceSculptSettings;
}

const VERTEX_SHADER_SRC = `
attribute vec2 a_position;
varying vec2 v_texCoord;

void main() {
  v_texCoord = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

/**
 * Exponentially smooths real-time MediaPipe landmarks between 20Hz detection frames
 * and 60fps WebGL rendering so AR Beauty 3D stays locked without jitter when turning head.
 */
export function lerpFaceWarpLandmarks(
  prev: FaceWarpLandmarks | null,
  next: FaceWarpLandmarks,
  alpha = 0.42
): FaceWarpLandmarks {
  if (!prev) return next;
  const lerp = (a: number, b: number) => a + (b - a) * alpha;
  const lerpPt = (a: NormalizedPoint, b: NormalizedPoint): NormalizedPoint => ({
    x: clamp(lerp(a.x, b.x), 0.02, 0.98),
    y: clamp(lerp(a.y, b.y), 0.02, 0.98),
  });
  return {
    leftCheekbone: lerpPt(prev.leftCheekbone, next.leftCheekbone),
    rightCheekbone: lerpPt(prev.rightCheekbone, next.rightCheekbone),
    leftJaw: lerpPt(prev.leftJaw, next.leftJaw),
    rightJaw: lerpPt(prev.rightJaw, next.rightJaw),
    noseCenter: lerpPt(prev.noseCenter, next.noseCenter),
    chinTip: lerpPt(prev.chinTip, next.chinTip),
    faceRadius: clamp(lerp(prev.faceRadius, next.faceRadius), 0.06, 0.42),
  };
}

/**
 * Computes live MediaPipe 6-point facial landmarks (top-down normalized 0..1).
 * When real 478-point MediaPipe `detectedLandmarks` are provided (webcam active),
 * uses them directly so AR Beauty 3D tracks real head turns and nods accurately.
 */
export function computeSeatLandmarks(
  box: FaceSeatBox,
  timeSec: number,
  seatIndex: number,
  aspectRatio: number,
  useWebcam: boolean,
  detectedLandmarks?: FaceWarpLandmarks | null
): FaceWarpLandmarks {
  if (detectedLandmarks) {
    return {
      leftCheekbone: {
        x: clamp(detectedLandmarks.leftCheekbone.x, 0.02, 0.98),
        y: clamp(detectedLandmarks.leftCheekbone.y, 0.02, 0.98),
      },
      rightCheekbone: {
        x: clamp(detectedLandmarks.rightCheekbone.x, 0.02, 0.98),
        y: clamp(detectedLandmarks.rightCheekbone.y, 0.02, 0.98),
      },
      leftJaw: {
        x: clamp(detectedLandmarks.leftJaw.x, 0.02, 0.98),
        y: clamp(detectedLandmarks.leftJaw.y, 0.02, 0.98),
      },
      rightJaw: {
        x: clamp(detectedLandmarks.rightJaw.x, 0.02, 0.98),
        y: clamp(detectedLandmarks.rightJaw.y, 0.02, 0.98),
      },
      noseCenter: {
        x: clamp(detectedLandmarks.noseCenter.x, 0.02, 0.98),
        y: clamp(detectedLandmarks.noseCenter.y, 0.02, 0.98),
      },
      chinTip: {
        x: clamp(detectedLandmarks.chinTip.x, 0.02, 0.98),
        y: clamp(detectedLandmarks.chinTip.y, 0.02, 0.98),
      },
      faceRadius: clamp(detectedLandmarks.faceRadius, 0.06, 0.42),
    };
  }

  const cxBase = (box.x + box.width * 0.5) / 100;
  const cyBase = (box.y + box.height * 0.5) / 100;
  const bw = box.width / 100;
  const bh = box.height / 100;

  // Subtle realistic breathing & micro head-tilt motion in studio preview mode
  const phase = timeSec * (seatIndex === 0 ? 1.15 : 0.92) + seatIndex * 1.9;
  const driftX = useWebcam ? 0 : Math.sin(phase * 0.65) * 0.005;
  const driftY = useWebcam ? 0 : Math.cos(phase) * 0.004;
  const tilt = useWebcam ? 0 : Math.sin(phase * 0.5) * 0.045;

  const cx = cxBase + driftX;
  const cy = cyBase + driftY;

  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);

  const rotateLocal = (dxNorm: number, dyNorm: number): NormalizedPoint => {
    const rx = dxNorm * cosT - dyNorm * sinT;
    const ry = dxNorm * sinT + dyNorm * cosT;
    return {
      x: clamp(cx + rx * bw, 0.02, 0.98),
      y: clamp(cy + ry * bh, 0.02, 0.98),
    };
  };

  // Face occupies the inner ~64% of the UI bounding card cleanly
  const leftCheekbone = rotateLocal(-0.24, -0.02);
  const rightCheekbone = rotateLocal(0.24, -0.02);
  const leftJaw = rotateLocal(-0.19, 0.16);
  const rightJaw = rotateLocal(0.19, 0.16);
  const noseCenter = rotateLocal(0.0, 0.03);
  const chinTip = rotateLocal(0.0, 0.27);

  // Strict max radius: never exceeds 47% of box width (in aspect-corrected space)
  const safeRadiusX = bw * 0.45 * aspectRatio;
  const safeRadiusY = bh * 0.44;
  const faceRadius = clamp(Math.min(safeRadiusX, safeRadiusY), 0.06, 0.34);

  return {
    leftCheekbone,
    rightCheekbone,
    leftJaw,
    rightJaw,
    noseCenter,
    chinTip,
    faceRadius,
  };
}

/**
 * Draws the 60fps source frame onto an offscreen 2D canvas (either real live webcam feed
 * or the calibrated studio dual-portrait stage) plus localized per-face retouch layers
 * for all 16 ProFaceSculptSettings so every slider responds instantaneously.
 */
export function renderLiveStageSourceFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  faces: FaceWarpRenderTarget[],
  webcamVideo: HTMLVideoElement | null
): void {
  const hasActiveVideo =
    webcamVideo !== null &&
    webcamVideo.readyState >= 2 &&
    webcamVideo.videoWidth > 0 &&
    webcamVideo.videoHeight > 0;

  if (hasActiveVideo && webcamVideo) {
    // Cover-fit mirrored front camera feed
    const vw = webcamVideo.videoWidth;
    const vh = webcamVideo.videoHeight;
    const videoAspect = vw / vh;
    const canvasAspect = width / height;

    let drawW = width;
    let drawH = height;
    let offsetX = 0;
    let offsetY = 0;

    if (videoAspect > canvasAspect) {
      drawH = height;
      drawW = height * videoAspect;
      offsetX = (width - drawW) * 0.5;
    } else {
      drawW = width;
      drawH = width / videoAspect;
      offsetY = (height - drawH) * 0.5;
    }

    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(webcamVideo, offsetX, offsetY, drawW, drawH);
    ctx.restore();

    // Apply localized non-warping retouch cues (skinSmooth, matteOilControl, underEyeErase, lipTint, jawlineSharp)
    faces.forEach((face) => {
      applyWebcamLocalizedRetouch(ctx, width, height, face);
    });
    return;
  }

  // --- Studio Dual-Portrait Live Preview (when camera is off / unavailable) ---
  // Background: Deep emerald-studio gradient with crisp architectural vertical lines
  // (straight vertical lines let the user visually confirm background NEVER bends during 3D warp!)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#0f3325');
  bgGrad.addColorStop(0.45, '#132a22');
  bgGrad.addColorStop(1, '#07120e');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural studio lines (strictly straight reference grid)
  ctx.save();
  ctx.strokeStyle = 'rgba(246, 216, 126, 0.08)';
  ctx.lineWidth = 1;
  const colStep = width / 8;
  for (let i = 1; i < 8; i++) {
    const x = Math.round(i * colStep) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  const rowStep = height / 10;
  for (let j = 1; j < 10; j++) {
    const y = Math.round(j * rowStep) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Soft studio rim bokeh orbs
  const drawBokeh = (bx: number, by: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(bx, by, 0, bx, by, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBokeh(width * 0.22, height * 0.24, width * 0.36, 'rgba(255, 133, 206, 0.14)');
  drawBokeh(width * 0.78, height * 0.22, width * 0.36, 'rgba(56, 189, 248, 0.14)');
  drawBokeh(width * 0.5, height * 0.65, width * 0.45, 'rgba(246, 216, 126, 0.08)');
  ctx.restore();

  // Render each live seat's stylized realistic portrait synchronized to its landmarks & 16 parameters
  faces.forEach((face, idx) => {
    drawStudioPortraitSubject(ctx, width, height, face, timeSec, idx);
  });
}

function applyWebcamLocalizedRetouch(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  face: FaceWarpRenderTarget
): void {
  const { landmarks, settings } = face;
  const cx = landmarks.noseCenter.x * width;
  const cy = landmarks.noseCenter.y * height;
  const rx = Math.abs(landmarks.rightCheekbone.x - landmarks.leftCheekbone.x) * width * 0.78;
  const ry = Math.abs(landmarks.chinTip.y - landmarks.noseCenter.y) * height * 1.42;

  if (rx < 12 || ry < 12) return;

  ctx.save();
  // Soft radial skin smoothing / luminous veil
  if (settings.skinSmooth > 0) {
    const alpha = clamp((settings.skinSmooth / 100) * 0.14, 0, 0.14);
    const smoothGrad = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, Math.max(rx, ry));
    smoothGrad.addColorStop(0, `rgba(255, 244, 236, ${alpha.toFixed(3)})`);
    smoothGrad.addColorStop(0.7, `rgba(255, 238, 228, ${(alpha * 0.45).toFixed(3)})`);
    smoothGrad.addColorStop(1, 'rgba(255, 238, 228, 0)');
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = smoothGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Matte oil-control taming on T-zone (forehead + nose bridge)
  if (settings.matteOilControl > 0) {
    const matteAlpha = clamp((settings.matteOilControl / 100) * 0.12, 0, 0.12);
    ctx.globalCompositeOperation = 'multiply';
    const tZoneGrad = ctx.createRadialGradient(cx, cy - ry * 0.18, 2, cx, cy - ry * 0.18, rx * 0.55);
    tZoneGrad.addColorStop(0, `rgba(232, 222, 214, ${matteAlpha.toFixed(3)})`);
    tZoneGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = tZoneGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy - ry * 0.18, rx * 0.55, ry * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Under-eye brightening / laugh-line lift
  if (settings.underEyeErase > 0) {
    const brightAlpha = clamp((settings.underEyeErase / 100) * 0.13, 0, 0.13);
    ctx.globalCompositeOperation = 'screen';
    const eyeOffsetX = rx * 0.34;
    const eyeY = cy - ry * 0.14;
    [-1, 1].forEach((dir) => {
      const ex = cx + dir * eyeOffsetX;
      const g = ctx.createRadialGradient(ex, eyeY, 1, ex, eyeY, rx * 0.24);
      g.addColorStop(0, `rgba(255, 245, 235, ${brightAlpha.toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 245, 235, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, rx * 0.24, ry * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Natural lip tint ONLY when lipTint > 0 (0 = 100% natural real lips)
  if (settings.lipTint > 0) {
    const lipAlpha = clamp((settings.lipTint / 100) * 0.24, 0, 0.24);
    const lipY = cy + (landmarks.chinTip.y * height - cy) * 0.52;
    ctx.globalCompositeOperation = 'multiply';
    const lipGrad = ctx.createRadialGradient(cx, lipY, 1, cx, lipY, rx * 0.24);
    lipGrad.addColorStop(0, `rgba(225, 92, 128, ${lipAlpha.toFixed(3)})`);
    lipGrad.addColorStop(1, 'rgba(225, 92, 128, 0)');
    ctx.fillStyle = lipGrad;
    ctx.beginPath();
    ctx.ellipse(cx, lipY, rx * 0.24, ry * 0.085, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawStudioPortraitSubject(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  face: FaceWarpRenderTarget,
  timeSec: number,
  seatIndex: number
): void {
  const { landmarks, settings, baseStyle } = face;
  const isMale = baseStyle === 'male';

  const cx = landmarks.noseCenter.x * width;
  const cy = landmarks.noseCenter.y * height;

  const cheekDx = (landmarks.rightCheekbone.x - landmarks.leftCheekbone.x) * width;
  const cheekDy = (landmarks.rightCheekbone.y - landmarks.leftCheekbone.y) * height;
  const headAngle = Math.atan2(cheekDy, cheekDx);

  const faceW = Math.max(Math.hypot(cheekDx, cheekDy) * 1.18, width * 0.18);
  const faceH = faceW * (isMale ? 1.28 : 1.24);
  const foreheadScale = 1 + (settings.foreheadHeight / 100) * 0.14;

  // Natural blinking animation
  const blinkCycle = (timeSec + seatIndex * 2.3) % 4.6;
  const blinkOpen = blinkCycle > 4.44 ? Math.abs(Math.cos(((blinkCycle - 4.44) / 0.16) * Math.PI)) : 1;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(headAngle);

  // Shoulders & neck
  const neckW = faceW * (isMale ? 0.42 : 0.33);
  const neckH = faceH * 0.38;
  const skinBase = isMale ? '#d7a889' : '#f1c7b0';
  const skinHighlight = isMale ? '#e9bfa2' : '#ffe0ce';
  const skinShadow = isMale ? '#9c6e52' : '#c69379';

  ctx.fillStyle = skinShadow;
  ctx.beginPath();
  ctx.roundRect(-neckW * 0.5, faceH * 0.34, neckW, neckH, 10);
  ctx.fill();

  // Outfit shoulders
  ctx.fillStyle = isMale ? '#1e293b' : '#3b1c32';
  ctx.beginPath();
  ctx.ellipse(0, faceH * 0.78, faceW * 0.92, faceH * 0.36, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Back hair silhouette
  ctx.fillStyle = isMale ? '#1b1715' : '#26181a';
  ctx.beginPath();
  if (isMale) {
    ctx.ellipse(0, -faceH * 0.15, faceW * 0.56, faceH * 0.50 * foreheadScale, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(0, faceH * 0.06, faceW * 0.66, faceH * 0.68, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // Ears
  ctx.fillStyle = skinBase;
  ctx.beginPath();
  ctx.ellipse(-faceW * 0.48, 0, faceW * 0.08, faceH * 0.14, -0.08, 0, Math.PI * 2);
  ctx.ellipse(faceW * 0.48, 0, faceW * 0.08, faceH * 0.14, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // Main face contour (WebGL shader will warp cheekbone, jaw, nose wing, and chin from this clean base!)
  const faceGrad = ctx.createRadialGradient(
    -faceW * 0.1,
    -faceH * 0.12,
    faceW * 0.08,
    0,
    0,
    faceH * 0.62
  );
  faceGrad.addColorStop(0, skinHighlight);
  faceGrad.addColorStop(0.68, skinBase);
  faceGrad.addColorStop(1, skinShadow);

  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.moveTo(0, -faceH * 0.50 * foreheadScale);
  ctx.bezierCurveTo(
    faceW * 0.52,
    -faceH * 0.48 * foreheadScale,
    faceW * 0.54,
    faceH * 0.08,
    faceW * (isMale ? 0.38 : 0.34),
    faceH * 0.33
  );
  ctx.bezierCurveTo(
    faceW * (isMale ? 0.24 : 0.18),
    faceH * 0.49,
    faceW * 0.08,
    faceH * 0.52,
    0,
    faceH * 0.52
  );
  ctx.bezierCurveTo(
    -faceW * 0.08,
    faceH * 0.52,
    -faceW * (isMale ? 0.24 : 0.18),
    faceH * 0.49,
    -faceW * (isMale ? 0.38 : 0.34),
    faceH * 0.33
  );
  ctx.bezierCurveTo(
    -faceW * 0.54,
    faceH * 0.08,
    -faceW * 0.52,
    -faceH * 0.48 * foreheadScale,
    0,
    -faceH * 0.50 * foreheadScale
  );
  ctx.closePath();
  ctx.fill();

  // Jawline sharpness contour shadow (prominent for male preset or jawlineSharp slider)
  if (settings.jawlineSharp > 5) {
    const sharpAlpha = clamp((settings.jawlineSharp / 100) * 0.32, 0, 0.32);
    ctx.strokeStyle = `rgba(92, 54, 36, ${sharpAlpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(2, faceW * 0.032);
    ctx.beginPath();
    ctx.moveTo(-faceW * 0.42, faceH * 0.14);
    ctx.quadraticCurveTo(-faceW * 0.32, faceH * 0.37, 0, faceH * 0.50);
    ctx.quadraticCurveTo(faceW * 0.32, faceH * 0.37, faceW * 0.42, faceH * 0.14);
    ctx.stroke();
  }

  // Skin smoothing luminous veil + matte oil-control specular reduction
  const oilShine = clamp(0.28 * (1 - settings.matteOilControl / 100), 0.02, 0.28);
  const shineGrad = ctx.createRadialGradient(0, -faceH * 0.22, 1, 0, -faceH * 0.22, faceW * 0.28);
  shineGrad.addColorStop(0, `rgba(255, 250, 245, ${oilShine.toFixed(3)})`);
  shineGrad.addColorStop(1, 'rgba(255, 250, 245, 0)');
  ctx.fillStyle = shineGrad;
  ctx.beginPath();
  ctx.ellipse(0, -faceH * 0.22, faceW * 0.28, faceH * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();

  if (settings.skinSmooth > 10) {
    const glowAlpha = clamp((settings.skinSmooth / 100) * 0.18, 0, 0.18);
    ctx.fillStyle = `rgba(255, 242, 236, ${glowAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, faceW * 0.42, faceH * 0.40, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle under-eye shadow that fades out as underEyeErase increases
  const underEyeDarkness = clamp(0.18 * (1 - settings.underEyeErase / 100), 0, 0.18);
  const eyeDistOffset = faceW * (0.195 + (settings.eyeDistance / 100) * 0.055);
  const eyeY = -faceH * 0.09;

  if (underEyeDarkness > 0.01) {
    ctx.fillStyle = `rgba(110, 72, 65, ${underEyeDarkness.toFixed(3)})`;
    [-1, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.ellipse(dir * eyeDistOffset, eyeY + faceH * 0.055, faceW * 0.11, faceH * 0.032, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Eyes (responds to eyeSize, eyeDistance, eyeTilt)
  const eyeScale = 1 + (settings.eyeSize / 100) * 0.34;
  const eyeW = faceW * 0.115 * eyeScale;
  const eyeH = faceH * 0.044 * eyeScale * Math.max(0.12, blinkOpen);
  const tiltRad = (settings.eyeTilt / 30) * 0.18;

  [-1, 1].forEach((dir) => {
    ctx.save();
    ctx.translate(dir * eyeDistOffset, eyeY);
    ctx.rotate(dir * -tiltRad);

    // Sclera
    ctx.fillStyle = '#fbf9f7';
    ctx.beginPath();
    ctx.ellipse(0, 0, eyeW, eyeH, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris & pupil
    if (blinkOpen > 0.25) {
      const irisR = Math.min(eyeW * 0.46, eyeH * 0.92);
      ctx.fillStyle = isMale ? '#2a1d17' : '#3a221c';
      ctx.beginPath();
      ctx.arc(0, 0, irisR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0d0908';
      ctx.beginPath();
      ctx.arc(0, 0, irisR * 0.52, 0, Math.PI * 2);
      ctx.fill();

      // Catchlight
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(-irisR * 0.28, -irisR * 0.26, irisR * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Upper lash line
    ctx.strokeStyle = '#1f1412';
    ctx.lineWidth = isMale ? 1.8 : 2.3;
    ctx.beginPath();
    ctx.moveTo(-eyeW * 1.05, 0);
    ctx.quadraticCurveTo(0, -eyeH * 1.25, eyeW * 1.05, 0);
    ctx.stroke();
    ctx.restore();
  });

  // Eyebrows (responds to eyebrowArch)
  const browLift = (settings.eyebrowArch / 50) * faceH * 0.032;
  ctx.strokeStyle = isMale ? '#1f1714' : '#3a2520';
  ctx.lineWidth = isMale ? Math.max(2.6, faceW * 0.034) : Math.max(1.8, faceW * 0.022);
  ctx.lineCap = 'round';
  [-1, 1].forEach((dir) => {
    ctx.beginPath();
    ctx.moveTo(dir * (eyeDistOffset - eyeW * 0.95), eyeY - faceH * 0.095);
    ctx.quadraticCurveTo(
      dir * (eyeDistOffset + eyeW * 0.1),
      eyeY - faceH * 0.135 - browLift,
      dir * (eyeDistOffset + eyeW * 1.05),
      eyeY - faceH * 0.092 - browLift * 0.25
    );
    ctx.stroke();
  });

  // Nose bridge highlight + wings (WebGL shader warps wings via u_noseWing)
  const noseY = faceH * 0.06;
  const bridgeAlpha = 0.14 + (settings.noseBridge / 100) * 0.34;
  const bridgeGrad = ctx.createLinearGradient(0, eyeY, 0, noseY);
  bridgeGrad.addColorStop(0, `rgba(255, 248, 240, ${(bridgeAlpha * 0.4).toFixed(3)})`);
  bridgeGrad.addColorStop(0.6, `rgba(255, 248, 240, ${bridgeAlpha.toFixed(3)})`);
  bridgeGrad.addColorStop(1, `rgba(255, 248, 240, ${(bridgeAlpha * 0.85).toFixed(3)})`);
  ctx.strokeStyle = bridgeGrad;
  ctx.lineWidth = Math.max(2, faceW * (0.045 - (settings.noseBridge / 100) * 0.015));
  ctx.beginPath();
  ctx.moveTo(0, eyeY + faceH * 0.02);
  ctx.lineTo(0, noseY);
  ctx.stroke();

  // Nose base contour
  ctx.strokeStyle = 'rgba(128, 82, 64, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-faceW * 0.085, noseY + faceH * 0.012);
  ctx.quadraticCurveTo(0, noseY + faceH * 0.045, faceW * 0.085, noseY + faceH * 0.012);
  ctx.stroke();

  // Mouth & Lips (responds to mouthSmile and lipTint; lipTint === 0 stays 100% natural lip color!)
  const mouthY = faceH * 0.245;
  const mouthW = faceW * (isMale ? 0.185 : 0.17);
  const smileCurve = (settings.mouthSmile / 50) * faceH * 0.036;

  // Interpolate natural lip tone -> rosy lip tint strictly by lipTint (0 = pure natural)
  const tintFactor = clamp(settings.lipTint / 100, 0, 1);
  const natR = isMale ? 174 : 196;
  const natG = isMale ? 118 : 132;
  const natB = isMale ? 106 : 122;
  const lipR = Math.round(natR + (226 - natR) * tintFactor);
  const lipG = Math.round(natG + (78 - natG) * tintFactor);
  const lipB = Math.round(natB + (116 - natB) * tintFactor);

  ctx.fillStyle = `rgb(${lipR}, ${lipG}, ${lipB})`;
  ctx.beginPath();
  ctx.moveTo(-mouthW, mouthY - smileCurve * 0.65);
  ctx.quadraticCurveTo(-mouthW * 0.38, mouthY - faceH * 0.032, 0, mouthY - faceH * 0.018);
  ctx.quadraticCurveTo(mouthW * 0.38, mouthY - faceH * 0.032, mouthW, mouthY - smileCurve * 0.65);
  ctx.quadraticCurveTo(0, mouthY + faceH * 0.056 + smileCurve * 0.45, -mouthW, mouthY - smileCurve * 0.65);
  ctx.closePath();
  ctx.fill();

  // Subtle lip center crease
  ctx.strokeStyle = 'rgba(95, 42, 46, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-mouthW * 0.92, mouthY - smileCurve * 0.6);
  ctx.quadraticCurveTo(0, mouthY + faceH * 0.01 + smileCurve * 0.25, mouthW * 0.92, mouthY - smileCurve * 0.6);
  ctx.stroke();

  // Front hair bangs framing the forehead
  ctx.fillStyle = isMale ? '#191513' : '#26181a';
  ctx.beginPath();
  ctx.moveTo(-faceW * 0.50, -faceH * 0.16);
  ctx.quadraticCurveTo(-faceW * 0.38, -faceH * 0.55 * foreheadScale, 0, -faceH * 0.54 * foreheadScale);
  ctx.quadraticCurveTo(faceW * 0.42, -faceH * 0.55 * foreheadScale, faceW * 0.50, -faceH * 0.16);
  ctx.quadraticCurveTo(
    faceW * 0.20,
    -faceH * (isMale ? 0.36 : 0.33) * foreheadScale,
    0,
    -faceH * (isMale ? 0.38 : 0.35) * foreheadScale
  );
  ctx.quadraticCurveTo(
    -faceW * 0.22,
    -faceH * (isMale ? 0.36 : 0.32) * foreheadScale,
    -faceW * 0.50,
    -faceH * 0.16
  );
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

interface UniformLocations {
  u_image: WebGLUniformLocation | null;
  u_aspectRatio: WebGLUniformLocation | null;
  u_leftCheekbone: WebGLUniformLocation | null;
  u_rightCheekbone: WebGLUniformLocation | null;
  u_leftJaw: WebGLUniformLocation | null;
  u_rightJaw: WebGLUniformLocation | null;
  u_noseCenter: WebGLUniformLocation | null;
  u_chinTip: WebGLUniformLocation | null;
  u_cheekboneSlim: WebGLUniformLocation | null;
  u_jawReduction: WebGLUniformLocation | null;
  u_noseWing: WebGLUniformLocation | null;
  u_chinLength: WebGLUniformLocation | null;
  u_faceRadius: WebGLUniformLocation | null;
}

/**
 * 60fps Multi-Face WebGL Face Warp Engine using Ping-Pong Framebuffers
 * and the localized ProWebGLFaceWarp.glsl fragment shader.
 */
export class ProWebGLFaceWarpRenderer {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private quadBuffer: WebGLBuffer;
  private posLoc: number;
  private uniforms: UniformLocations;

  private sourceTexture: WebGLTexture;
  private pingPongFbos: [WebGLFramebuffer, WebGLFramebuffer];
  private pingPongTextures: [WebGLTexture, WebGLTexture];

  private fboWidth = 0;
  private fboHeight = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    const gl =
      canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      }) ??
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (!gl) {
      throw new Error('WebGL context unavailable');
    }

    this.gl = gl;
    this.program = this.createProgram(VERTEX_SHADER_SRC, proWebGLFaceWarpFrag);
    this.posLoc = gl.getAttribLocation(this.program, 'a_position');

    const quadBuffer = gl.createBuffer();
    if (!quadBuffer) throw new Error('Failed to create WebGL quad buffer');
    this.quadBuffer = quadBuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    this.uniforms = {
      u_image: gl.getUniformLocation(this.program, 'u_image'),
      u_aspectRatio: gl.getUniformLocation(this.program, 'u_aspectRatio'),
      u_leftCheekbone: gl.getUniformLocation(this.program, 'u_leftCheekbone'),
      u_rightCheekbone: gl.getUniformLocation(this.program, 'u_rightCheekbone'),
      u_leftJaw: gl.getUniformLocation(this.program, 'u_leftJaw'),
      u_rightJaw: gl.getUniformLocation(this.program, 'u_rightJaw'),
      u_noseCenter: gl.getUniformLocation(this.program, 'u_noseCenter'),
      u_chinTip: gl.getUniformLocation(this.program, 'u_chinTip'),
      u_cheekboneSlim: gl.getUniformLocation(this.program, 'u_cheekboneSlim'),
      u_jawReduction: gl.getUniformLocation(this.program, 'u_jawReduction'),
      u_noseWing: gl.getUniformLocation(this.program, 'u_noseWing'),
      u_chinLength: gl.getUniformLocation(this.program, 'u_chinLength'),
      u_faceRadius: gl.getUniformLocation(this.program, 'u_faceRadius'),
    };

    this.sourceTexture = this.createLinearTexture();
    const texA = this.createLinearTexture();
    const texB = this.createLinearTexture();
    const fboA = this.createFramebufferForTexture(texA);
    const fboB = this.createFramebufferForTexture(texB);

    this.pingPongTextures = [texA, texB];
    this.pingPongFbos = [fboA, fboB];

    this.ensureFboSize(canvas.width || 360, canvas.height || 540);
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Failed to create shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
      gl.deleteShader(shader);
      throw new Error(info);
    }
    return shader;
  }

  private createProgram(vsSource: string, fsSource: string): WebGLProgram {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vsSource);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSource);
    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      throw new Error('Failed to create WebGL program');
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(program) || 'Unknown program link error';
      gl.deleteProgram(program);
      throw new Error(info);
    }
    return program;
  }

  private createLinearTexture(): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create WebGL texture');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  private createFramebufferForTexture(tex: WebGLTexture): WebGLFramebuffer {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error('Failed to create WebGL framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return fbo;
  }

  public ensureFboSize(width: number, height: number): void {
    if (this.disposed) return;
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (w === this.fboWidth && h === this.fboHeight) return;

    this.fboWidth = w;
    this.fboHeight = h;

    const gl = this.gl;
    this.pingPongTextures.forEach((tex) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    });
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  /**
   * Executes Multi-Face Ping-Pong WebGL passes at 60fps.
   * Each face runs in its own isolated GPU pass using its individual landmarks & settings.
   */
  public renderFrame(
    source: HTMLCanvasElement | HTMLVideoElement,
    faces: FaceWarpRenderTarget[]
  ): void {
    if (this.disposed) return;

    const gl = this.gl;
    const width = gl.canvas.width;
    const height = gl.canvas.height;
    if (width <= 0 || height <= 0) return;

    this.ensureFboSize(width, height);

    // 1. Upload fresh frame into sourceTexture with UNPACK_FLIP_Y_WEBGL = true
    //    so all passes (FBO and screen) share identical upright orientation.
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);

    gl.useProgram(this.program);
    gl.viewport(0, 0, width, height);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);
    gl.enableVertexAttribArray(this.posLoc);
    gl.vertexAttribPointer(this.posLoc, 2, gl.FLOAT, false, 0, 0);

    gl.uniform1i(this.uniforms.u_image, 0);
    gl.uniform1f(this.uniforms.u_aspectRatio, width / height);

    if (faces.length === 0) {
      // Neutral passthrough when no face targets exist
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
      gl.uniform1f(this.uniforms.u_cheekboneSlim, 0);
      gl.uniform1f(this.uniforms.u_jawReduction, 0);
      gl.uniform1f(this.uniforms.u_noseWing, 0);
      gl.uniform1f(this.uniforms.u_chinLength, 0);
      gl.uniform1f(this.uniforms.u_faceRadius, 0.01);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }

    // 2. Multi-Face Ping-Pong Passes: Face 0 -> FBO[0], Face 1 -> FBO[1] ... Last Face -> Screen
    for (let i = 0; i < faces.length; i++) {
      const face = faces[i];
      const isLastPass = i === faces.length - 1;
      const inputTex = i === 0 ? this.sourceTexture : this.pingPongTextures[(i - 1) % 2];
      const targetFbo = isLastPass ? null : this.pingPongFbos[i % 2];

      gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
      gl.bindTexture(gl.TEXTURE_2D, inputTex);

      const lm = face.landmarks;
      // Convert top-down screen UV (0=top) to WebGL bottom-up UV (1=top)
      gl.uniform2f(this.uniforms.u_leftCheekbone, lm.leftCheekbone.x, 1.0 - lm.leftCheekbone.y);
      gl.uniform2f(this.uniforms.u_rightCheekbone, lm.rightCheekbone.x, 1.0 - lm.rightCheekbone.y);
      gl.uniform2f(this.uniforms.u_leftJaw, lm.leftJaw.x, 1.0 - lm.leftJaw.y);
      gl.uniform2f(this.uniforms.u_rightJaw, lm.rightJaw.x, 1.0 - lm.rightJaw.y);
      gl.uniform2f(this.uniforms.u_noseCenter, lm.noseCenter.x, 1.0 - lm.noseCenter.y);
      gl.uniform2f(this.uniforms.u_chinTip, lm.chinTip.x, 1.0 - lm.chinTip.y);

      gl.uniform1f(
        this.uniforms.u_cheekboneSlim,
        clamp(face.settings.cheekboneSlim / 100, -0.3, 1.0)
      );
      gl.uniform1f(
        this.uniforms.u_jawReduction,
        clamp(face.settings.jawReduction / 100, 0.0, 1.0)
      );
      gl.uniform1f(this.uniforms.u_noseWing, clamp(face.settings.noseWing / 100, 0.0, 1.0));
      gl.uniform1f(this.uniforms.u_chinLength, clamp(face.settings.chinLength / 100, -0.5, 0.5));
      gl.uniform1f(this.uniforms.u_faceRadius, lm.faceRadius);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.deleteBuffer(this.quadBuffer);
    gl.deleteTexture(this.sourceTexture);
    this.pingPongTextures.forEach((tex) => gl.deleteTexture(tex));
    this.pingPongFbos.forEach((fbo) => gl.deleteFramebuffer(fbo));
    gl.deleteProgram(this.program);
  }
}
