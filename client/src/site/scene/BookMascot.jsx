/*
 * Маскот — помаранчева книжка: обкладинка, кремовий блок сторінок, темніший корінець.
 * Обличчя — текстура на площині поверх обкладинки: kid (6–11), smile (9–16), visor (Frontend PRO), calm (Backend).
 * Сам «дихає» (scaleY 1 → 1.02), погойдується ±3° і моргає раз на 3–5 с. Початок координат — між «ногами»,
 * тож сцена ставить книжку на предмет просто за висотою його верху. Висота книжки ≈ 1.
 */
import { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { MASCOT, canvasTexture, cursor, trackCursor } from './kit.js';

/** DOM-елемент слота сцени (drei View) — щоб знати, де книжка на екрані. Дає CardScene. */
export const SlotContext = createContext(null);

/**
 * Обличчя малюємо шарами: part 'face' — нерухоме (білки, щічки, рот, темна смуга візора),
 * part 'eyes' — те, що стежить за курсором (зіниці, очі-крапки, очі-дужки, світлі смужки візора),
 * part 'closed' — обличчя з заплющеними очима (моргання).
 */
function drawFace(ctx, w, h, face, part) {
  const ink = '#1d1733';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const eyes = (fn) => { fn(w * 0.32); fn(w * 0.68); };
  const ey = h * 0.4;
  const still = part !== 'eyes';
  if (face === 'visor') {
    if (still) {
      ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(w * 0.1, ey - h * 0.09, w * 0.8, h * 0.17, h * 0.085); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = w * 0.045;
      ctx.beginPath(); ctx.moveTo(w * 0.4, h * 0.66); ctx.quadraticCurveTo(w * 0.53, h * 0.72, w * 0.63, h * 0.64); ctx.stroke();
    } else {
      ctx.fillStyle = '#B9A6FF';
      ctx.beginPath(); ctx.roundRect(w * 0.19, ey - h * 0.02, w * 0.22, h * 0.035, 6); ctx.fill();
      ctx.beginPath(); ctx.roundRect(w * 0.59, ey - h * 0.02, w * 0.22, h * 0.035, 6); ctx.fill();
    }
    return;
  }
  if (still) {
    if (face === 'kid') {
      ctx.fillStyle = 'rgba(255,143,163,0.8)';
      eyes((x) => { ctx.beginPath(); ctx.arc(x + (x < w / 2 ? -w * 0.08 : w * 0.08), h * 0.56, w * 0.07, 0, Math.PI * 2); ctx.fill(); });
    }
    if (part === 'closed') {
      ctx.strokeStyle = ink; ctx.lineWidth = w * 0.045;
      eyes((x) => { ctx.beginPath(); ctx.moveTo(x - w * 0.08, ey); ctx.quadraticCurveTo(x, ey + h * 0.03, x + w * 0.08, ey); ctx.stroke(); });
    } else if (face === 'kid') {
      ctx.fillStyle = '#fff';
      eyes((x) => { ctx.beginPath(); ctx.ellipse(x, ey, w * 0.11, h * 0.1, 0, 0, Math.PI * 2); ctx.fill(); });
    }
    if (face === 'kid') {
      ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(w * 0.38, h * 0.62); ctx.quadraticCurveTo(w * 0.5, h * 0.82, w * 0.62, h * 0.62); ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = ink; ctx.lineWidth = w * 0.045;
      ctx.beginPath(); ctx.moveTo(w * 0.38, h * 0.64);
      if (face === 'calm') ctx.quadraticCurveTo(w * 0.5, h * 0.7, w * 0.62, h * 0.63);
      else ctx.quadraticCurveTo(w * 0.5, h * 0.76, w * 0.62, h * 0.64);
      ctx.stroke();
    }
    return;
  }
  if (face === 'kid') {
    eyes((x) => {
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(x, ey, w * 0.06, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + w * 0.025, ey - h * 0.03, w * 0.022, 0, Math.PI * 2); ctx.fill();
    });
  } else if (face === 'smile') {
    ctx.strokeStyle = ink; ctx.lineWidth = w * 0.05;
    eyes((x) => { ctx.beginPath(); ctx.moveTo(x - w * 0.08, ey + h * 0.03); ctx.quadraticCurveTo(x, ey - h * 0.07, x + w * 0.08, ey + h * 0.03); ctx.stroke(); });
  } else {
    ctx.fillStyle = ink;
    eyes((x) => { ctx.beginPath(); ctx.ellipse(x, ey, w * 0.045, h * 0.05, 0, 0, Math.PI * 2); ctx.fill(); });
  }
}

const faceTex = (face, part) => canvasTexture(`face:${face}:${part}`, 256, 320, (ctx, w, h) => drawFace(ctx, w, h, face, part));

/** На скільки очі можуть зсунутися (у світових одиницях; площина обличчя 0.52 × 0.65): зіниці — в межах білків. */
const EYE_RANGE = { kid: [0.03, 0.026], smile: [0.018, 0.012], calm: [0.026, 0.02], visor: [0.04, 0.006] };
const hoverDevice = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(hover: hover)').matches);
const tmp = new THREE.Vector3();

/**
 * look — куди повернути книжку (радіани навколо Y), щоб вона «дивилась» на предмет.
 * Зовнішні рухи (стрибок, переміщення) робить сцена через позицію групи.
 */
export default function BookMascot({ face = 'kid', look = 0, ...props }) {
  const body = useRef();
  const faceMat = useRef();
  const eyes = useRef();
  const slot = useContext(SlotContext);
  const tex = useMemo(() => ({ open: faceTex(face, 'face'), closed: faceTex(face, 'closed'), eyes: faceTex(face, 'eyes') }), [face]);
  const blink = useRef({ next: 1.5 + Math.random() * 2, until: 0 });
  useEffect(() => { if (hoverDevice) trackCursor(); }, []);
  useFrame(({ clock, camera }, dt) => {
    const t = clock.elapsedTime;
    const b = body.current;
    if (!b) return;
    b.scale.y = 1 + 0.01 + 0.01 * Math.sin(t * 2.1);
    b.rotation.z = Math.sin(t * 0.9) * 0.05;
    b.rotation.y += (look - b.rotation.y) * 0.08;
    const k = blink.current;
    if (face !== 'visor' && t > k.next) { k.until = t + 0.13; k.next = t + 3 + Math.random() * 2; }
    const closed = t < k.until;
    if (faceMat.current) faceMat.current.map = closed ? tex.closed : tex.open;
    const e = eyes.current;
    if (!e) return;
    e.visible = !closed;
    // погляд: напрям від обличчя на екрані до курсора, де б він не був; що далі курсор, то сильніше (повністю — від ~240 px)
    let gx = 0; let gy = 0;
    const el = slot?.current;
    if (cursor.has && el) {
      const r = el.getBoundingClientRect();
      e.getWorldPosition(tmp).project(camera);
      const dx = cursor.x - (r.left + ((tmp.x + 1) / 2) * r.width);
      const dy = cursor.y - (r.top + ((1 - tmp.y) / 2) * r.height);
      const len = Math.hypot(dx, dy);
      if (len > 1) { const f = Math.min(1, len / 240) / len; gx = dx * f; gy = -dy * f; }
    }
    const [rx, ry] = EYE_RANGE[face] ?? EYE_RANGE.kid;
    const a = 1 - Math.exp(-Math.min(dt, 0.05) * 14);
    e.position.x += (0.02 + gx * rx - e.position.x) * a;
    e.position.y += (0.02 + gy * ry - e.position.y) * a;
  });
  return (
    <group {...props}>
      <group ref={body}>
        <group position={[0, 0.5, 0]}>
          <RoundedBox args={[0.6, 0.9, 0.24]} radius={0.05} smoothness={2} position={[0.03, 0, 0]}>
            <meshStandardMaterial color={MASCOT.pages} roughness={0.85} />
          </RoundedBox>
          <RoundedBox args={[0.68, 0.96, 0.06]} radius={0.04} smoothness={2} position={[0, 0, 0.14]}>
            <meshStandardMaterial color={MASCOT.cover} roughness={0.6} />
          </RoundedBox>
          <RoundedBox args={[0.68, 0.96, 0.06]} radius={0.04} smoothness={2} position={[0, 0, -0.14]}>
            <meshStandardMaterial color={MASCOT.cover} roughness={0.6} />
          </RoundedBox>
          <RoundedBox args={[0.1, 0.96, 0.34]} radius={0.04} smoothness={2} position={[-0.32, 0, 0]}>
            <meshStandardMaterial color={MASCOT.spine} roughness={0.6} />
          </RoundedBox>
          <mesh position={[0.02, 0.02, 0.175]} renderOrder={1}>
            <planeGeometry args={[0.52, 0.65]} />
            <meshBasicMaterial ref={faceMat} map={tex.open} transparent depthWrite={false} toneMapped={false} />
          </mesh>
          {/* очі окремим шаром поверх обличчя (renderOrder, без змагання глибин) — його й зсуваємо за курсором */}
          <mesh ref={eyes} position={[0.02, 0.02, 0.178]} renderOrder={2}>
            <planeGeometry args={[0.52, 0.65]} />
            <meshBasicMaterial map={tex.eyes} transparent depthWrite={false} toneMapped={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
