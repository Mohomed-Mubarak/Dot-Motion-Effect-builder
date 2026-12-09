import React, { useRef, useState } from 'react';

function bounds(a, b) {
  return { left: Math.min(a.x, b.x), top: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

export default function RegionEditor({ src, region, onChange, effects }) {
  const start = useRef(null);
  const [draft, setDraft] = useState(null);
  const [choice, setChoice] = useState('ripple');
  const effect = region?.effect ?? choice;
  const box = draft ?? region;
  function point(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = n => Math.max(0, Math.min(1, n));
    return { x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height) };
  }
  function finish(event) {
    if (!start.current) return;
    const result = bounds(start.current, point(event));
    if (result.width >= 0.01 && result.height >= 0.01) onChange({ ...result, effect });
    start.current = null;
    setDraft(null);
  }
  return <details className="region-editor"><summary>Motion region</summary>
    <p>Drag a rectangle on the source image. Particles inside it use the region effect.</p>
    <div className="region-map" onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      start.current = point(event);
      event.currentTarget.setPointerCapture(event.pointerId);
      setDraft(bounds(start.current, start.current));
    }} onPointerMove={event => {
      if (event.isPrimary && start.current) setDraft(bounds(start.current, point(event)));
    }} onPointerUp={event => event.isPrimary && finish(event)} onPointerCancel={() => { start.current = null; setDraft(null); }}>
      <img src={src} draggable={false} alt="Source image for drawing a motion region"/>
      {box && <span style={{left:box.left*100+'%',top:box.top*100+'%',width:box.width*100+'%',height:box.height*100+'%'}}/>}
    </div>
    <label className="shape-control">Region effect<select value={effect} onChange={event => {
      setChoice(event.target.value);
      if (region) onChange({...region, effect:event.target.value});
    }}>{effects.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
    <div className="region-actions"><button className="secondary-btn" onClick={() => onChange({left:.25,top:.25,width:.5,height:.5,effect})}>Select center</button>
    <button className="secondary-btn" disabled={!region} onClick={() => onChange(null)}>Clear region</button></div>
  </details>;
}
