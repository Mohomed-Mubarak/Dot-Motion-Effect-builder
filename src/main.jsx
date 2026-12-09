import sampleUrl from './assets/blue-morpho.webp?inline';
import RegionEditor from './RegionEditor.jsx';
import { natureEffects, panelMotions, turnFragment, beginBlastCollection, collectBlastedPiece, mouseEffects, updatePointerTilt, collectStar, drawStarLinks, motionFamily, moveFieldCanvas, moveImageTiles, fieldLabels, fieldShape, layoutRatio, imageStyleLabels, ambientPose, projectPoint, particleStyle, depthMotion, drawParticle, drawNormalImage } from './ambient.js';
import ambientSource from './ambient.js?raw';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, ArrowDownToLine, Check, ChevronDown, Code2, Copy, ImagePlus, MousePointer2, RotateCcw, ShieldCheck, Sparkles, Upload, X } from 'lucide-react';
import './style.css';

const DEFAULTS = { displayStyle: "particles", normalEffect: "drift", region: null, interaction: "auto", shape: "dots", preserveColors: true, dotColor: '#69e2ff', density: 48, dotSize: 2.1, motion: 0.65, effect: 'smoke', speed: 1, autoplay: null, background: '#080d19' };
const PRESETS = {
  "Neon mist": { effect: "smoke", shape: "dots", dotColor: "#9b8cff", speed: 0.75, motion: 0.85 },
  "Arcade scan": { effect: "hologram", shape: "pixels", dotColor: "#a6f0c6", speed: 1.25, motion: 1 },
  "Crystal orbit": { effect: "orbit", shape: "cubes", dotColor: "#69e2ff", speed: 1, motion: 1.15 },
};
const MOTION_EFFECTS = [
  ...Object.entries(panelMotions).map(([id, { label, detail }]) => ({ id, label, detail })),
  ...natureEffects,
  { id: 'spring', label: 'Spring', detail: 'Stretch, overshoot, and settle' },
  { id: '3d-spin-blast', label: '3D Blast, spin & rebuild', detail: 'Burst, tumble in depth, and reassemble' },
  { id: '3d-blast', label: '3D Blast & rebuild', detail: 'Scatter through depth and spring back' },
  { id: '3d-convert', label: '3D Convert', detail: 'Fold the image into a rotating cube' },
  { id: 'blast', label: 'Blast & rebuild', detail: 'Burst outward and reform' },
  { id: 'blast-collect', label: 'Blast + mouse collect', detail: 'Sweep up fragments before they rebuild' },
  { id: 'wave-crest', label: 'Wave crest', detail: 'A diagonal crest lifts the dots' },
  { id: 'spiral-bloom', label: 'Spiral bloom', detail: 'Unwind and reform the image' },
  { id: 'zipper', label: 'Zipper sweep', detail: 'Close and release each column' },
  { id: 'gravity', label: 'Gravity', detail: 'Fall, bounce, and rise' },
  { id: 'star-link', label: 'Star link', detail: 'Drifting points joined by light' },
  { id: 'firefly', label: 'Fireflies', detail: 'Drifting points of light' },
  { id: 'cascade', label: 'Cascade', detail: 'Falling particle columns' },
  { id: 'accordion', label: 'Accordion', detail: 'Opening and closing pleats' },
  { id: 'scatter', label: 'Scatter', detail: 'Disperse and reassemble' },
  { id: '3d-globe', label: 'Globe', detail: 'Rotating image sphere' },
  { id: '3d-helix', label: 'Helix', detail: 'Twisting image ribbon' },
  { id: '3d-torus', label: 'Torus', detail: 'Spinning particle ring' },
  { id: '3d-terrain', label: 'Terrain', detail: 'Rolling depth waves' },
  { id: 'smoke', label: 'Smoke', detail: 'Rising, fading wisps' },
  { id: 'hologram', label: 'Hologram', detail: 'A shifting scan line' },
  { id: 'warp', label: 'Warp', detail: 'Outward particle bursts' },
  { id: 'aurora', label: 'Aurora', detail: 'Folding ribbons' },
  { id: 'flow', label: 'Flow', detail: 'Silky traveling waves' },
  { id: 'ripple', label: 'Ripple', detail: 'Concentric moving rings' },
  { id: 'vortex', label: 'Vortex', detail: 'A twisting particle field' },
  { id: 'pulse', label: 'Pulse', detail: 'Breathing light and depth' },
  { id: 'orbit', label: 'Orbit', detail: 'A slow orbital drift' },
];
const MAX_DIMENSION = 480;
const palettes = ['#69e2ff', '#9b8cff', '#f2a3da', '#a6f0c6', '#f7bd72'];

function sampleImage(image, density) {
  const scale = Math.min(1, MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
  const w = Math.max(1, Math.round(image.naturalWidth * scale));
  const h = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.clearRect(0, 0, w, h); ctx.drawImage(image, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const shortSide = Math.min(w, h); const step = Math.max(2, Math.round(shortSide / density)); const dots = [];
  for (let y = Math.floor(step / 2); y < h; y += step) for (let x = Math.floor(step / 2); x < w; x += step) {
    const i = (y * w + x) * 4; if (data[i + 3] < 8) continue;
    const lum = (data[i] * .2126 + data[i + 1] * .7152 + data[i + 2] * .0722) / 255;
    dots.push({ x: x / w - .5, y: y / h - .5, r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] / 255, z: lum });
  }
  return { dots, width: w, height: h, ratio: w / h };
}

function hexRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function getExportFiles(dataUrl, settings) {
  const config = JSON.stringify(settings, null, 2);
  const runtime = `${ambientSource.replace(/^export (?=(?:function|const) )/gm, '')}
const imageSrc = ${JSON.stringify(dataUrl)};
const settings = ${config};

function startMotion(canvas) {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const image = new Image(); let raf; let points = []; let size = { w: 0, h: 0 }; let pointer = { x: -1000, y: -1000 }; let target = { x: -1000, y: -1000 }; let time = 0, previous = performance.now();
    const buffer = document.createElement('canvas');
    const family = motionFamily(settings);
    const collection = {};
    const tilt = { x: 0, y: 0 };
    const webMotion = family === 'image' && (settings.normalEffect === 'soft-reveal' || mouseEffects[settings.normalEffect]);
    const linked = fieldLabels[settings.displayStyle] && family === 'field' &&
      (settings.effect === 'star-link' || settings.region?.effect === 'star-link');
    const stars = linked ? new Map() : null;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const resize = () => { const box = canvas.getBoundingClientRect(); const dpr = Math.min(window.devicePixelRatio || 1, 2); size = { w: box.width, h: box.height }; canvas.width = Math.round(box.width*dpr); canvas.height = Math.round(box.height*dpr); ctx.setTransform(dpr,0,0,dpr,0,0); };
    const move = e => { const b = canvas.getBoundingClientRect(); target = { active:true, x:e.clientX-b.left-b.width/2, y:e.clientY-b.top-b.height/2 }; };
    const leave = () => { target = { x:-1000, y:-1000 }; };
    const draw = () => {
      stars?.clear();
      const {w,h}=size; ctx.clearRect(0,0,w,h); pointer.x+=(target.x-pointer.x)*.08; pointer.y+=(target.y-pointer.y)*.08; const now = performance.now(); if (settings.autoplay ?? !reduced) time += Math.min(0.06, (now - previous) / 1000) * 1.6 * settings.speed; previous = now;
      const t=time; const ratio=layoutRatio(settings.displayStyle,image.naturalWidth/image.naturalHeight); const iw=Math.min(w*.78,h*.72*ratio), ih=iw/ratio; const pose=ambientPose(webMotion ? 0 : time,settings.motion,iw,ih); const [cr,cg,cb]=${JSON.stringify(hexRgb(settings.dotColor))}; const pointerActive=settings.interaction!=="off" && Math.abs(pointer.x)<w*.7&&Math.abs(pointer.y)<h*.7;
      if (family === 'field' && (settings.effect === 'blast-collect' || settings.region?.effect === 'blast-collect')) {
        beginBlastCollection(collection, time, target.x, target.y, target.active && settings.interaction !== 'off');
      }
      pose.motionEnabled = settings.autoplay ?? !reduced;
      if (webMotion) {
        updatePointerTilt(tilt, target.x, target.y, w, h, target.active && pose.motionEnabled);
        pose.pointerTilt = tilt;
      }
      if (!fieldLabels[settings.displayStyle]) {
        if (family === 'field') moveImageTiles(ctx, image, w / 2, h / 2, iw, ih, settings, time, collection);
        else drawNormalImage(ctx, image, w / 2, h / 2, iw, ih, pose, settings.normalEffect, time, settings.motion, settings.displayStyle);
      } else for(const p of points){
        const px=(p.x-.5)*iw, py=(p.y-.5)*ih, nx=p.x, ny=p.y; let ox=0, oy=0, pulse=0;
        const region = settings.region;
        const inside = region && nx >= region.left && nx <= region.left + region.width &&
          ny >= region.top && ny <= region.top + region.height;
        const effect = family === 'image' ? 'still' : inside ? region.effect : settings.effect;
        const u = inside ? (nx - region.left) / region.width : nx;
        const v = inside ? (ny - region.top) / region.height : ny;
        const regionWidth = inside ? iw * region.width : iw;
        const regionHeight = inside ? ih * region.height : ih;
        ctx.globalAlpha = 1;

        if(effect==='flow'){ox=Math.cos(ny*9+t)*2.8*settings.motion; oy=(Math.sin(nx*11+t*1.3)*4.7+Math.cos(ny*9-t)*2.2)*settings.motion;}
        else if(effect==='ripple'){const rx=px-(pointerActive?pointer.x:0), ry=py-(pointerActive?pointer.y:0), d=Math.hypot(rx,ry), ring=Math.sin(d*.045-t*2.5)*Math.exp(-d/260)*7*settings.motion; ox=ring*(rx/(d||1))*.55; oy=ring;}
        else if(effect==='vortex'){const rx=px-(pointerActive?pointer.x:0), ry=py-(pointerActive?pointer.y:0), d=Math.hypot(rx,ry), a=Math.sin(t*.8+d*.014)*.16*settings.motion*Math.exp(-d/520), ca=Math.cos(a), sa=Math.sin(a); ox=rx*ca-ry*sa-rx; oy=rx*sa+ry*ca-ry;}
        else if(effect==='pulse'){pulse=Math.sin(t*2.4)*.14*settings.motion; oy=Math.sin(t*2.4)*5.5*settings.motion*(.45+p.z*.55);}
        else if(effect==='orbit'){const a=Math.sin(t*.65)*.075*settings.motion, ca=Math.cos(a), sa=Math.sin(a); ox=px*ca-py*sa-px+Math.sin(t+ny*7)*4*settings.motion; oy=px*sa+py*ca-py+Math.cos(t*.8+nx*8)*3.5*settings.motion;}
        else {
          const style = effect === 'still' ? [0, 0, 0, 1] : effect.startsWith('3d-')
            ? depthMotion(effect, u, v, t, settings.motion, regionWidth, regionHeight)
            : particleStyle(effect, u, v, t, settings.motion, Math.min(regionWidth, regionHeight), regionWidth, regionHeight);
          [ox, oy, pulse] = style;
          ctx.globalAlpha = style[3];
        }
        const dx=px-pointer.x,dy=py-pointer.y,d2=dx*dx+dy*dy,d=Math.sqrt(d2),force=Math.exp(-d2/8200)*Math.max(0,1-d/185)*settings.motion*22;
        if (effect !== 'blast-collect' && pointerActive && ["attract", "repel"].includes(settings.interaction)) {
          const direction = settings.interaction === "attract" ? -1 : 1;
          ox += direction * dx / (d || 1) * force;
          oy += direction * dy / (d || 1) * force;
        } else if(pointerActive && effect !== 'blast-collect'){if(effect==='vortex'){const twist=Math.exp(-d2/15000)*settings.motion*.18;ox+=dx*Math.cos(twist)-dy*Math.sin(twist)-dx;oy+=dx*Math.sin(twist)+dy*Math.cos(twist)-dy;}else{ox+=dx/(d||1)*force*.65;oy+=force*.55;}}
        const depth=1+(px/Math.max(1,iw))*.08, radius=settings.dotSize*(.66+p.z*.42)*depth*(1+pulse); let [screenX, screenY] = projectPoint(px + ox, py + oy, pose);
        if (effect === 'blast-collect') {
          [screenX, screenY] = collectBlastedPiece(collection, p, screenX, screenY, Math.min(iw, ih), settings.motion);
        }
        const rgb = settings.preserveColors ? [p.r, p.g, p.b] : [cr, cg, cb];
        const color = 'rgba(' + rgb.join(',') + ',' + p.a + ')';
        if (stars && effect === 'star-link') collectStar(stars, nx, ny, w / 2 + screenX, h / 2 + screenY);
        if (effect === '3d-spin-blast') {
          ctx.save();
          turnFragment(ctx, w / 2 + screenX, h / 2 + screenY, u, v, time, settings.motion);
          drawParticle(ctx, fieldShape(settings), 0, 0, Math.max(0.5, radius), color, time, settings.motion);
          ctx.restore();
        } else drawParticle(ctx, fieldShape(settings), w / 2 + screenX, h / 2 + screenY, Math.max(0.5, radius), color, time, settings.motion);
      }
      if (stars) drawStarLinks(ctx, stars, Math.max(iw / 12, ih / 8) * 1.85);
      if (fieldLabels[settings.displayStyle] && family === 'image') moveFieldCanvas(ctx, buffer, w, h, pose, settings, time);
      raf=requestAnimationFrame(draw);
    };
    image.onload=()=>{ const c=document.createElement('canvas'); const scale=Math.min(1,480/Math.max(image.naturalWidth,image.naturalHeight)); c.width=Math.max(1,Math.round(image.naturalWidth*scale)); c.height=Math.max(1,Math.round(image.naturalHeight*scale)); const cctx=c.getContext('2d',{willReadFrequently:true}); cctx.drawImage(image,0,0,c.width,c.height); const px=cctx.getImageData(0,0,c.width,c.height).data; const step=Math.max(2,Math.round(Math.min(c.width,c.height)/settings.density)); for(let y=Math.floor(step/2);y<c.height;y+=step) for(let x=Math.floor(step/2);x<c.width;x+=step){const i=(y*c.width+x)*4;if(px[i+3]<8)continue;points.push({x:x/c.width,y:y/c.height,r:px[i],g:px[i+1],b:px[i+2],a:px[i+3]/255,z:(px[i]*.2126+px[i+1]*.7152+px[i+2]*.0722)/255});} resize(); draw();};
    image.src=imageSrc; const ro=new ResizeObserver(resize); ro.observe(canvas); canvas.addEventListener('pointermove',move); canvas.addEventListener('pointerleave',leave); return()=>{image.onload=null;cancelAnimationFrame(raf);ro.disconnect();canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerleave',leave);};
}
`;
  return {
    'DotMotionImage.jsx': `import React, { useEffect, useRef } from 'react';

${runtime}
export default function DotMotionImage({ className = '', width = '100%', height = 420 }) {
  const ref = useRef(null);
  useEffect(() => startMotion(ref.current), []);
  return <canvas ref={ref} className={className} style={{width,height,display:'block',background:settings.background,borderRadius:18}} aria-label="Animated image dot field" />;
}
`,
    'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>DotMotion animation</title>
  <link rel="stylesheet" href="./style.css">
  <script defer src="./animation.js"></script>
</head>
<body>
  <canvas id="dotmotion" aria-label="Animated image"></canvas>
</body>
</html>
`,
    'style.css': `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: ${settings.background};
}

#dotmotion {
  display: block;
  width: 100%;
  height: min(80vh, 420px);
  background: ${settings.background};
  border-radius: 18px;
}
`,
    'animation.js': `(() => {
${runtime}
startMotion(document.getElementById('dotmotion'));
})();
`,
  };
}
function DotCanvas({ image, settings, playing, onReset }) {
  const playback = useRef(playing);
  useEffect(() => { playback.current = playing; }, [playing]);
  const canvasRef = useRef(null), hostRef = useRef(null), pointer = useRef({ x: -1000, y: -1000, tx: -1000, ty: -1000 });
  const sampled = useMemo(() => image ? sampleImage(image, settings.density) : null, [image, settings.density]);
  useEffect(() => {
    const canvas = canvasRef.current, host = hostRef.current; if (!canvas || !host || !sampled) return;
    const ctx = canvas.getContext('2d'); let raf = 0, previous = performance.now(), time = 0, width = 0, height = 0;
    const buffer = document.createElement('canvas');
    const family = motionFamily(settings);
    const collection = {};
    const tilt = { x: 0, y: 0 };
    const webMotion = family === 'image' && (settings.normalEffect === 'soft-reveal' || mouseEffects[settings.normalEffect]);
    const linked = fieldLabels[settings.displayStyle] && family === 'field' &&
      (settings.effect === 'star-link' || settings.region?.effect === 'star-link');
    const stars = linked ? new Map() : null;
    let needsDraw = true;
    const resize = () => { needsDraw = true; const rect = host.getBoundingClientRect(); const dpr = Math.min(window.devicePixelRatio || 1, 2); width = rect.width; height = rect.height; canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const observer = new ResizeObserver(resize); observer.observe(host); resize();
    const frame = () => {
      if (!playback.current && !needsDraw) {
        previous = performance.now();
        raf = requestAnimationFrame(frame);
        return;
      }
      needsDraw = false;
      stars?.clear();
      ctx.globalAlpha = 1; ctx.clearRect(0, 0, width, height); pointer.current.x += (pointer.current.tx - pointer.current.x) * .085; pointer.current.y += (pointer.current.ty - pointer.current.y) * .085; const now = performance.now(); if (playback.current) time += Math.min(0.06, (now - previous) / 1000) * 1.6 * settings.speed; previous = now;
      const ratio = layoutRatio(settings.displayStyle, sampled.ratio);
      const iw = Math.min(width * .78, height * .72 * ratio), ih = iw / ratio; const pose = ambientPose(webMotion ? 0 : time, settings.motion, iw, ih); const mx = width / 2, my = height / 2; const [cr,cg,cb] = hexRgb(settings.dotColor);
      if (family === 'field' && (settings.effect === 'blast-collect' || settings.region?.effect === 'blast-collect')) {
        beginBlastCollection(collection, time, pointer.current.tx, pointer.current.ty, pointer.current.active && settings.interaction !== 'off');
      }
      pose.motionEnabled = playback.current;
      if (webMotion) {
        updatePointerTilt(tilt, pointer.current.tx, pointer.current.ty, width, height, pointer.current.active && pose.motionEnabled);
        pose.pointerTilt = tilt;
      }
      if (!fieldLabels[settings.displayStyle]) {
        if (family === 'field') moveImageTiles(ctx, image, mx, my, iw, ih, settings, time, collection);
        else drawNormalImage(ctx, image, mx, my, iw, ih, pose, settings.normalEffect, time, settings.motion, settings.displayStyle);
      } else for (const p of sampled.dots) {
        const px = p.x * iw, py = p.y * ih, nx = p.x + .5, ny = p.y + .5, t = time; let ox = 0, oy = 0, pulse = 0;
        const region = settings.region;
        const inside = region && nx >= region.left && nx <= region.left + region.width &&
          ny >= region.top && ny <= region.top + region.height;
        const effect = family === 'image' ? 'still' : inside ? region.effect : settings.effect;
        const u = inside ? (nx - region.left) / region.width : nx;
        const v = inside ? (ny - region.top) / region.height : ny;
        const regionWidth = inside ? iw * region.width : iw;
        const regionHeight = inside ? ih * region.height : ih;
        ctx.globalAlpha = 1;

        const pointerActive = settings.interaction !== "off" && Math.abs(pointer.current.x) < width * .7 && Math.abs(pointer.current.y) < height * .7;
        if (effect === 'flow') { ox = Math.cos(ny * 9 + t) * 2.8 * settings.motion; oy = (Math.sin(nx * 11 + t * 1.3) * 4.7 + Math.cos(ny * 9 - t) * 2.2) * settings.motion; }
        else if (effect === 'ripple') { const rx = px - (pointerActive ? pointer.current.x : 0), ry = py - (pointerActive ? pointer.current.y : 0), d = Math.hypot(rx, ry), ring = Math.sin(d * .045 - t * 2.5) * Math.exp(-d / 260) * 7 * settings.motion; ox = ring * (rx / (d || 1)) * .55; oy = ring; }
        else if (effect === 'vortex') { const rx = px - (pointerActive ? pointer.current.x : 0), ry = py - (pointerActive ? pointer.current.y : 0), d = Math.hypot(rx, ry), a = Math.sin(t * .8 + d * .014) * .16 * settings.motion * Math.exp(-d / 520), ca = Math.cos(a), sa = Math.sin(a); ox = rx * ca - ry * sa - rx; oy = rx * sa + ry * ca - ry; }
        else if (effect === 'pulse') { pulse = Math.sin(t * 2.4) * .14 * settings.motion; oy = Math.sin(t * 2.4) * 5.5 * settings.motion * (.45 + p.z * .55); }
        else if (effect === 'orbit') { const a = Math.sin(t * .65) * .075 * settings.motion, ca = Math.cos(a), sa = Math.sin(a); ox = px * ca - py * sa - px + Math.sin(t + ny * 7) * 4 * settings.motion; oy = px * sa + py * ca - py + Math.cos(t * .8 + nx * 8) * 3.5 * settings.motion; }
        else {
          const style = effect === 'still' ? [0, 0, 0, 1] : effect.startsWith('3d-')
            ? depthMotion(effect, u, v, t, settings.motion, regionWidth, regionHeight)
            : particleStyle(effect, u, v, t, settings.motion, Math.min(regionWidth, regionHeight), regionWidth, regionHeight);
          [ox, oy, pulse] = style;
          ctx.globalAlpha = style[3];
        }
        const dx = px - pointer.current.x, dy = py - pointer.current.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2), force = Math.exp(-d2 / 8200) * Math.max(0, 1 - d / 185) * settings.motion * 22;
        if (effect !== 'blast-collect' && pointerActive && ["attract", "repel"].includes(settings.interaction)) {
          const direction = settings.interaction === "attract" ? -1 : 1;
          ox += direction * dx / (d || 1) * force;
          oy += direction * dy / (d || 1) * force;
        } else if (pointerActive && effect !== 'blast-collect') { if (effect === 'vortex') { const twist = Math.exp(-d2 / 15000) * settings.motion * .18; ox += dx * Math.cos(twist) - dy * Math.sin(twist) - dx; oy += dx * Math.sin(twist) + dy * Math.cos(twist) - dy; } else { ox += dx / (d || 1) * force * .65; oy += force * .55; } }
        const depth = 1 + px / Math.max(1, iw) * .08;
        const radius = settings.dotSize * (.66 + p.z * .42) * depth * (1 + pulse);
        let [screenX, screenY] = projectPoint(px + ox, py + oy, pose);
        if (effect === 'blast-collect') {
          [screenX, screenY] = collectBlastedPiece(collection, p, screenX, screenY, Math.min(iw, ih), settings.motion);
        }
        const rgb = settings.preserveColors ? [p.r, p.g, p.b] : [cr, cg, cb];
        const color = 'rgba(' + rgb.join(',') + ',' + p.a + ')';
        if (stars && effect === 'star-link') collectStar(stars, nx, ny, mx + screenX, my + screenY);
        if (effect === '3d-spin-blast') {
          ctx.save();
          turnFragment(ctx, mx + screenX, my + screenY, u, v, time, settings.motion);
          drawParticle(ctx, fieldShape(settings), 0, 0, Math.max(0.5, radius), color, time, settings.motion);
          ctx.restore();
        } else drawParticle(ctx, fieldShape(settings), mx + screenX, my + screenY, Math.max(0.5, radius), color, time, settings.motion);
      }
      if (stars) drawStarLinks(ctx, stars, Math.max(iw / 12, ih / 8) * 1.85);
      if (fieldLabels[settings.displayStyle] && family === 'image') moveFieldCanvas(ctx, buffer, width, height, pose, settings, time);
      raf = requestAnimationFrame(frame);
    };
    frame(); return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  }, [sampled, settings]);
  const setPointer = e => { const r = canvasRef.current.getBoundingClientRect(); pointer.current.active = true; pointer.current.tx = e.clientX - r.left - r.width/2; pointer.current.ty = e.clientY - r.top - r.height/2; };
  const leave = () => { pointer.current.active = false; pointer.current.tx = -1000; pointer.current.ty = -1000; };
  return <div className="preview-wrap" ref={hostRef} style={{ background: settings.background }}><canvas ref={canvasRef} onPointerMove={setPointer} onPointerLeave={leave} aria-label="Live animated dot field preview" />{sampled && <div className="preview-meta"><span><i className="live-dot" /> LIVE PREVIEW</span><span>{!fieldLabels[settings.displayStyle] ? imageStyleLabels[settings.displayStyle].toUpperCase() : sampled.dots.length.toLocaleString() + ' PARTICLES'}</span></div>}{image && <button className="fit-btn" onClick={onReset} aria-label="Reset preview"><RotateCcw size={15} /></button>}</div>;
}

function App() {
  const [autoplay, setAutoplay] = useState(null);
  const playing = autoplay ?? !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [settings, setSettings] = useState({...DEFAULTS, displayStyle: 'normal', normalEffect: 'card-yaw'}), [image, setImage] = useState(null), [fileName, setFileName] = useState(''), [dataUrl, setDataUrl] = useState(''), [status, setStatus] = useState(''), [codeOpen, setCodeOpen] = useState(false), [dragging, setDragging] = useState(false);
  const fileInput = useRef(null), codeRef = useRef(null);
  const samplePending = useRef(true);
  const loadVersion = useRef(0);
  const [previewVersion, setPreviewVersion] = useState(0);
  useEffect(() => {
    const sample = new Image();
    sample.onload = () => {
      if (!samplePending.current) return;
      setImage(sample);
      setDataUrl(sampleUrl);
      setFileName('Blue morpho.webp');
    };
    sample.src = sampleUrl;
    return () => { sample.onload = null; };
  }, []);
  const files = useMemo(() => image ? getExportFiles(dataUrl, {...settings, autoplay}) : {}, [image, dataUrl, settings, autoplay]);
  const source = files['DotMotionImage.jsx'] || '';
  const [visibleFile, setVisibleFile] = useState('DotMotionImage.jsx');
  const update = (key, value) => setSettings(s => ({ ...s, [key]: value }));
  const loadFile = useCallback(file => {
    if (!file) return; if (!['image/png','image/jpeg','image/webp'].includes(file.type)) { setStatus('Choose a PNG, JPG, or WebP image.'); return; }
    const version = ++loadVersion.current;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        if (version !== loadVersion.current) return;
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const embedded = canvas.toDataURL('image/webp', .88);
        setSettings(previous => ({...previous, region: null}));
        samplePending.current = false;
        setImage(img);
        setDataUrl(embedded);
        setFileName(file.name);
        setStatus(`Loaded ${file.name} locally.`);
      } catch {
        setStatus('Could not process this image. Try a smaller file.');
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => { if (version === loadVersion.current) setStatus('This image could not be decoded. Try another file.'); URL.revokeObjectURL(url); }; img.src = url;
  }, []);
  async function copyFile(name) {
    if (!files[name]) return;
    setVisibleFile(name);
    try {
      await navigator.clipboard.writeText(files[name]);
      setStatus(`Copied ${name}.`);
    } catch {
      setCodeOpen(true);
      setStatus(`Select and copy ${name} below.`);
      requestAnimationFrame(() => {
        codeRef.current?.focus();
        codeRef.current?.select();
      });
    }
  }
  const download = () => { const blob = new Blob([source], { type: 'text/javascript' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'DotMotionImage.jsx'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setStatus('Downloaded DotMotionImage.jsx.'); };
  function saveFrame() {
    const live = document.querySelector('.preview-wrap canvas');
    if (!live || !live.width || !live.height) return;
    const frame = document.createElement('canvas');
    frame.width = live.width;
    frame.height = live.height;
    const context = frame.getContext('2d');
    context.fillStyle = settings.background;
    context.fillRect(0, 0, frame.width, frame.height);
    context.drawImage(live, 0, 0);
    frame.toBlob(blob => {
      if (!blob) { setStatus('Could not save this frame. Try again.'); return; }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'DotMotion-' + (motionFamily(settings) === 'field' ? settings.effect : settings.normalEffect) + '.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1500);
      setStatus('PNG frame exported.');
    }, 'image/png');
  }
  const codeSize = new Blob([source]).size;
  const drop = e => { e.preventDefault(); setDragging(false); loadFile(e.dataTransfer.files?.[0]); };
  return <main className="app-shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark"><Activity size={19}/></span><span>dotmotion<span className="brand-light"> studio</span></span></a><div className="top-right"><span className="privacy"><ShieldCheck size={15}/> LOCAL PROCESSING</span><span className="version">STUDIO / 01</span></div></header>
    <section className="intro"><div className="eyebrow"><span className="eyebrow-line"/> IMAGE TO INTERACTIVE 3D</div><h1>Make your image <em>move.</em></h1><p>Transform any image into a living field of light. Shape the motion, tune every dot, and export a React component ready for your next project.</p></section>
    <section className="studio-grid">
      <aside className="panel sidebar" aria-label="Image and appearance">
        <section className="upload-panel"><div className="panel-heading"><div><span className="section-index">01 / SOURCE</span><h2>Your image</h2></div>{image && <button className="icon-button" onClick={()=>{loadVersion.current++;samplePending.current = false;setImage(null);setDataUrl('');setFileName('');setStatus('Image removed.')}} title="Remove image"><X size={16}/></button>}</div>
          <div className={`dropzone ${dragging?'is-dragging':''} ${image?'has-image':''}`} onDragOver={e=>{e.preventDefault();setDragging(true)}} onDragLeave={()=>setDragging(false)} onDrop={drop}>
            {image ? <><div className="thumb"><img src={dataUrl} alt="Source image preview"/></div><div className="file-details"><strong>{fileName}</strong><span>Ready to animate · {image.naturalWidth} × {image.naturalHeight}</span></div><button className="replace" onClick={()=>fileInput.current?.click()}>Replace</button></> : <><span className="upload-icon"><ImagePlus size={20}/></span><strong>Drop an image here</strong><span>PNG, JPG or WebP · max 480 px sampling</span><button className="browse-btn" onClick={()=>fileInput.current?.click()}><Upload size={14}/> Browse files</button></>}
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e=>{loadFile(e.target.files?.[0]); e.target.value = '';}}/>
          </div>
        </section>
        <section className="controls-panel"><div className="panel-heading"><div><span className="section-index">02 / APPEARANCE</span><h2>Shape the field</h2></div><Sparkles size={16} className="subtle-icon"/></div>
          <label className="shape-control">Display style
            <select value={settings.displayStyle} onChange={event => update('displayStyle', event.target.value)}>
              <optgroup label="Particle fields">{Object.entries(fieldLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</optgroup>
              {Object.entries(imageStyleLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          {fieldLabels[settings.displayStyle] && <>
          <div className="control-row color-mode"><div><label className="control-label">Original colors</label><span className="control-hint">Keep the color from each pixel</span></div><button className={`toggle ${settings.preserveColors?'on':''}`} role="switch" aria-checked={settings.preserveColors} aria-label="Preserve original image colors" onClick={()=>update('preserveColors',!settings.preserveColors)}><span/></button></div>
          {!settings.preserveColors && <div className="color-picker-row"><label className="control-label" htmlFor="dot-color">Dot color</label><div className="palette">{palettes.map(color=><button key={color} className={`swatch ${settings.dotColor===color?'selected':''}`} style={{'--swatch':color}} onClick={()=>update('dotColor',color)} aria-label={`Use ${color}`} />)}<input id="dot-color" type="color" value={settings.dotColor} onChange={e=>update('dotColor',e.target.value)}/></div></div>}
          <Slider label="Dot density" value={settings.density} min={18} max={90} suffix="" onChange={v=>update('density',v)} />
          <Slider label="Dot size" value={settings.dotSize} min={0.8} max={4.8} step={0.1} suffix="px" onChange={v=>update('dotSize',v)} />
          <label className="shape-control">Apply preset
            <select value="" onChange={e => setSettings({...settings, ...PRESETS[e.target.value], motionFamily: 'field', preserveColors: false})}>
              <option value="" disabled>Choose a look…</option>
              {Object.keys(PRESETS).map(name => <option key={name}>{name}</option>)}
            </select>
          </label>
          {settings.displayStyle === 'particles' && <label className="shape-control">Particle style
            <select value={settings.shape} onChange={event => update('shape', event.target.value)}>
              <option value="dots">Round dots</option><option value="pixels">Square pixels</option>
              <option value="cubes">Animated 3D cubes</option><option value="diamonds">Diamonds</option>
            </select>
          </label>}
          </>}
          <div className="color-picker-row background-row"><label className="control-label" htmlFor="background">Stage color</label><div className="stage-picker"><span className="stage-swatch" style={{background:settings.background}}/><input id="background" type="color" value={settings.background} onChange={e=>update('background',e.target.value)}/><span>{settings.background.toUpperCase()}</span></div></div>
        </section>
      </aside>
      <div className="panel main-column">
        <section className="preview-panel"><div className="preview-heading"><div><span className="section-index">03 / CANVAS</span><h2>Live preview</h2></div><div className="canvas-badge"><span className="live-dot"/> INTERACTIVE</div></div>
          {image ? <DotCanvas key={previewVersion} playing={playing} image={image} settings={settings} onReset={()=>{setPreviewVersion(v=>v+1); setStatus('Preview reset.');}}/> : <div className="empty-preview"><div className="empty-art"><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/><span/></div><div className="empty-copy"><span>YOUR CANVAS IS READY</span><p>Upload an image to see it<br/>come alive as a dot field.</p></div></div>}
          <div className="preview-footer"><span><span className="dot-label"/> {image?(!fieldLabels[settings.displayStyle]?imageStyleLabels[settings.displayStyle].toUpperCase():settings.interaction==='off'?'POINTER OFF':'POINTER RESPONSIVE'):'AWAITING IMAGE'}</span><button className="secondary-btn" onClick={saveFrame} disabled={!image}>Save frame as PNG</button></div>
        </section>
        <section className="export-panel"><div className="export-top"><div><span className="section-index">04 / EXPORT</span><h2>Take it with you</h2></div><div className="export-actions"><button className="secondary-btn" onClick={()=>setCodeOpen(v=>!v)} disabled={!image}><Code2 size={15}/>{codeOpen?'Hide code':'View code'}<ChevronDown size={13} className={codeOpen?'rotated':''}/></button><button className="primary-btn" onClick={()=>copyFile('DotMotionImage.jsx')} disabled={!image}><Copy size={15}/> Copy component</button><button className="download-btn" onClick={download} disabled={!image} aria-label="Download component"><ArrowDownToLine size={16}/></button></div></div>
          <div className="web-export">
            <p>Save these three files in the same folder, then open <code>index.html</code>.</p>
            <div className="export-actions">
              {Object.entries({'index.html':'HTML','style.css':'CSS','animation.js':'JavaScript'}).map(([name,label]) =>
                <button key={name} className="secondary-btn" disabled={!image} onClick={()=>copyFile(name)}>
                  <Copy size={14} aria-hidden="true"/>Copy {label}
                </button>
              )}
            </div>
          </div>
          {image && codeSize > 180000 && <div className="size-warning">The embedded image makes this component {Math.round(codeSize/1024)} KB. Consider using a smaller source image.</div>}
          {codeOpen && image && <label className="file-source">{visibleFile}
            <textarea className="code-area" ref={codeRef} value={files[visibleFile]} readOnly aria-label={visibleFile + ' source'} onFocus={e=>e.target.select()}/>
          </label>}
          <div className="export-foot"><span><ShieldCheck size={14}/> Image embedded · works offline</span><span>REACT COMPONENT <b>.JSX</b></span></div>
        </section>
      </div>
      <aside className="panel motion-panel" aria-labelledby="motion-heading">
        <div className="panel-heading"><h2 id="motion-heading">Motion effects</h2></div>
          <button type="button" className="auto-motion-switch" role="switch" aria-label="Auto motion" aria-checked={playing} onClick={() => setAutoplay(!playing)}>
            <span>Auto motion</span>
            <span className="auto-motion-state" aria-hidden="true">{playing ? 'On' : 'Off'}<i className="auto-motion-track" /></span>
          </button>
          <label className="shape-control">Motion type
            <select value={motionFamily(settings)} onChange={e => update('motionFamily', e.target.value)}>
              <option value="image">Whole image motion</option>
              <option value="field">Field motion</option>
            </select>
          </label>
          {motionFamily(settings) === 'image' && <label className="shape-control">Image motion
            <select value={settings.normalEffect} onChange={event => update('normalEffect', event.target.value)}>
              <optgroup label="Nature effects">
                {natureEffects.map(({id, label}) => <option key={id} value={id}>{label}</option>)}
              </optgroup>
              <optgroup label="Folds and tiles">
                {Object.entries(panelMotions).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
              </optgroup>
              <optgroup label="Web interactions">
                {Object.entries(mouseEffects).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                <option value="soft-reveal">Soft reveal</option>
              </optgroup>
              <optgroup label="3D motion">
                <option value="card-yaw">3D Card swivel</option>
                <option value="card-pitch">3D Forward tilt</option>
                <option value="depth-wave">3D Rolling wave</option>
              </optgroup>
              <option value="drift">Drift and tilt</option><option value="wave">Traveling wave</option>
              <option value="zoom">Breathing zoom</option><option value="pendulum">Pendulum swing</option>
              <option value="float">Vertical float</option>
              <option value="flag">Flag flutter</option><option value="turntable">Turntable tilt</option>
              <option value="figure-eight">Figure eight</option><option value="bounce">Elastic bounce</option>
            </select>
          </label>}
          {motionFamily(settings) === 'field' && <div className="motion-block"><div className="motion-title"><label className="control-label">Motion effect</label><span>Choose a movement style</span></div><div className="effect-grid">{MOTION_EFFECTS.map(effect=><button key={effect.id} className={`effect-option ${settings.effect===effect.id?'active':''}`} onClick={()=>update('effect',effect.id)} aria-pressed={settings.effect===effect.id}><span className={`effect-glyph ${effect.id}`}><i/><i/><i/></span><span className="effect-copy"><strong>{effect.label}</strong><small>{effect.detail}</small></span></button>)}</div></div>}
          {fieldLabels[settings.displayStyle] && <>
          <label className="shape-control">Pointer interaction
            <select value={settings.interaction} onChange={e => update('interaction', e.target.value)}>
              <option value="auto">Effect default</option><option value="attract">Attract particles</option>
              <option value="repel">Repel particles</option><option value="off">Off</option>
            </select>
          </label>
          {image && motionFamily(settings) === 'field' && <RegionEditor key={dataUrl.slice(-90)} src={dataUrl} region={settings.region} effects={MOTION_EFFECTS} onChange={region=>update('region', region)}/>}
          </>}
          <Slider label="Motion speed" value={settings.speed} min={0.25} max={2.5} step={0.05} display={settings.speed.toFixed(2)+'×'} onChange={v=>update('speed',v)} />
          <Slider label="Motion strength" value={settings.motion} min={0} max={1.4} step={0.01} display={`${Math.round(settings.motion*100)}%`} onChange={v=>update('motion',v)} />
          <p className="tip"><MousePointer2 size={14}/> {motionFamily(settings) === 'field' && settings.effect === 'blast-collect' ? 'Sweep your pointer through the scattered pieces to gather them before they rebuild.' : motionFamily(settings) === 'image' && mouseEffects[settings.normalEffect] ? 'Move your pointer over the preview to try this motion.' : !fieldLabels[settings.displayStyle] ? 'Turn off Auto motion for a still image.' : 'Move over the preview to interact with the selected effect.'}</p>
      </aside>
    </section>
    <footer className="footer"><span>© DOTMOTION STUDIO</span><span>Your images never leave this device.</span><span>BUILT FOR CREATIVE FLOW <Sparkles size={12}/></span></footer>
    <div className={`status ${status?'visible':''}`} role="status">{status && <><Check size={15}/>{status}<button onClick={()=>setStatus('')} aria-label="Dismiss"><X size={13}/></button></>}</div>
  </main>;
}
function Slider({label,value,min,max,step=1,suffix='',display,onChange}) { return <div className="slider-control"><div className="slider-head"><label className="control-label">{label}</label><span>{display ?? `${value}${suffix}`}</span></div><input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.target.value))}/><div className="slider-scale"><span>{min}{suffix}</span><span>{max}{suffix}</span></div></div>; }

createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);
