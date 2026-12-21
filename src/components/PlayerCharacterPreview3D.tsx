import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PLAYER_DEFAULT_SKIN, resolvePlayerOutfitMeta } from '../data/catalog';
import { glbRegistry, startPreloadGlbs } from '../engine3d/glbRegistry';
import {
  animateHumanoid3D,
  createHumanoid3D,
  disposeHumanoid3D,
  HumanoidRig,
} from '../engine3d/humanoid3d';
import { createTextureBundle } from '../engine3d/textures3d';
import { usePlayerOutfitThumb } from '../engine3d/thumbRenderer';
import { PlayerCharacterConfig } from '../types/clinic';

interface PlayerCharacterPreview3DProps {
  profile: PlayerCharacterConfig;
  isNight: boolean;
  compact?: boolean;
  altLabel?: string;
}

/**
 * Clean live portrait frame that instantly reflects every student customization change
 * (outfit, skin tone, scrub color, eyewear, stethoscope, tarha) with zero rotation buttons,
 * zero arrows, and zero stale thumbnail spinners.
 */
export const PlayerCharacterPreview3D: React.FC<PlayerCharacterPreview3DProps> = ({
  profile,
  isNight,
  compact = false,
  altLabel,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [glbReady, setGlbReady] = useState(() => glbRegistry.coreReady);

  const genderRef = useRef(profile.gender);
  const rigRef = useRef<HumanoidRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const pbrMapsRef = useRef<{
    skinMicroMap: THREE.Texture;
    skinRoughMap: THREE.Texture;
    fabricWeaveBump: THREE.Texture;
    leatherBump: THREE.Texture;
    brushedMetalBump: THREE.Texture;
    contactShadowTex: THREE.Texture;
  } | null>(null);
  const frameStatsRef = useRef<{ centerY: number; dist: number }>({
    centerY: 0.78,
    dist: 2.95,
  });

  useEffect(() => {
    genderRef.current = profile.gender;
  }, [profile.gender]);

  useEffect(() => {
    startPreloadGlbs();
    if (glbRegistry.coreReady) {
      setGlbReady(true);
      return;
    }
    return glbRegistry.onCoreReady(() => setGlbReady(true));
  }, []);

  const fallbackThumb = usePlayerOutfitThumb(
    profile.gender,
    profile.outfitId,
    profile.hasTarha,
    webglFailed
      ? {
          skinTone: profile.skinTone || PLAYER_DEFAULT_SKIN,
          scrubColorOverride: profile.scrubColorOverride || '',
          eyewearStyle: profile.eyewearStyle || 'none',
          eyewearColor: profile.eyewearColor || '#1e293b',
          showStethoscope: profile.showStethoscope !== false,
        }
      : undefined
  );

  useEffect(() => {
    const container = mountRef.current;
    if (!container || webglFailed) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'default',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const w = Math.max(120, container.clientWidth || (compact ? 144 : 168));
    const h = Math.max(160, container.clientHeight || (compact ? 208 : 232));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = isNight ? 0.72 : 0.85;
    roomEnv.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xf8fafc, isNight ? 0x334155 : 0x94a3b8, isNight ? 1.2 : 1.45);
    const keyLight = new THREE.DirectionalLight(0xfff9f0, isNight ? 1.65 : 1.9);
    keyLight.position.set(2.2, 4.4, 4.8);
    const fillLight = new THREE.DirectionalLight(0xe0f2fe, isNight ? 0.85 : 1.05);
    fillLight.position.set(-2.6, 2.2, 3.8);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, isNight ? 1.05 : 0.72);
    rimLight.position.set(-2.4, 3.1, -3.4);
    scene.add(hemi, keyLight, fillLight, rimLight);

    const camera = new THREE.PerspectiveCamera(26, w / h, 0.1, 20);
    cameraRef.current = camera;

    const textures = createTextureBundle(Math.min(2, renderer.capabilities.getMaxAnisotropy()), {
      catalogOnly: true,
      mobileOptimized: true,
    });
    pbrMapsRef.current = {
      skinMicroMap: textures.skinMicroMap,
      skinRoughMap: textures.skinRoughMap,
      fabricWeaveBump: textures.fabricWeaveBump,
      leatherBump: textures.leatherBump,
      brushedMetalBump: textures.brushedMetalBump,
      contactShadowTex: textures.contactShadow,
    };

    const resizeObs =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!container) return;
            const nw = Math.max(120, container.clientWidth);
            const nh = Math.max(160, container.clientHeight);
            renderer.setSize(nw, nh, false);
            camera.aspect = nw / nh;
            camera.updateProjectionMatrix();
          })
        : null;
    resizeObs?.observe(container);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const rig = rigRef.current;
      if (rig) {
        const isFemale = genderRef.current === 'female';
        animateHumanoid3D(rig, {
          pose: 'standing',
          walkPhase: 0,
          isMoving: false,
          walkBlend: 0,
          sitBlend: 0,
          lieBlend: 0,
          doorPush: 0,
          facingRad: isFemale ? 0.14 : 0.2,
          timeSec: (now - startTs) / 1000,
          isSelected: false,
          actorSeed: isFemale ? 11 : 7,
          handshakeSmile: isFemale ? 0.45 : 0.25,
          hasRelief: true,
        });
      }
      const { centerY, dist } = frameStatsRef.current;
      camera.position.set(0.24, centerY + 0.04, dist);
      camera.lookAt(0, centerY - 0.01, 0);
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs?.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        disposeHumanoid3D(rigRef.current);
        rigRef.current = null;
      }
      envTarget.dispose();
      textures.dispose();
      pbrMapsRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      const gl = renderer.getContext();
      renderer.dispose();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [isNight, compact, webglFailed]);

  useEffect(() => {
    const scene = sceneRef.current;
    const maps = pbrMapsRef.current;
    const camera = cameraRef.current;
    if (!scene || !maps || webglFailed) return;

    const outfit = resolvePlayerOutfitMeta(profile.outfitId);
    const isFemale = profile.gender === 'female';
    const effectiveTarha = isFemale ? (outfit.forceTarha ? true : profile.hasTarha) : false;
    const hasNiqab = Boolean(isFemale && outfit.hasNiqab);
    const effectiveSteth =
      profile.showStethoscope === false ? false : outfit.hasStethoscope;
    const effScrub = profile.scrubColorOverride || '';

    const rig = createHumanoid3D({
      skinTone: profile.skinTone || PLAYER_DEFAULT_SKIN,
      hairColor: '#18100c',
      shirtColor: effScrub || outfit.shirtColor,
      pantsColor: outfit.pantsColor,
      hasHijab: effectiveTarha,
      hasNiqab,
      isFemale,
      outfitStyle: outfit.outfitStyle,
      medicalWear: outfit.medicalWear,
      scrubColorOverride: effScrub || undefined,
      hasStethoscope: effectiveSteth,
      eyewearStyle: profile.eyewearStyle || 'none',
      eyewearColor: profile.eyewearColor || '#1e293b',
      shirtStyle: outfit.medicalWear === 'none' && !isFemale ? 'shirt' : undefined,
      isStaff: false,
      isPlayer: true,
      variantSeed: isFemale ? 11 : 7,
      role: 'therapist',
      ...maps,
    });

    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      disposeHumanoid3D(rigRef.current);
      rigRef.current = null;
    }

    animateHumanoid3D(rig, {
      pose: 'standing',
      walkPhase: 0,
      isMoving: false,
      walkBlend: 0,
      sitBlend: 0,
      lieBlend: 0,
      doorPush: 0,
      facingRad: isFemale ? 0.14 : 0.2,
      timeSec: 0,
      isSelected: false,
      actorSeed: isFemale ? 11 : 7,
      handshakeSmile: isFemale ? 0.45 : 0.25,
      hasRelief: true,
    });

    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    rigRef.current = rig;

    const headBone = rig.bones?.Head?.bone;
    const footLBone = rig.bones?.FootL?.bone;
    const _tmpBonePos = new THREE.Vector3();
    const headY = headBone ? headBone.getWorldPosition(_tmpBonePos).y + 0.16 : 1.54;
    const footY = footLBone ? Math.max(0, footLBone.getWorldPosition(_tmpBonePos).y - 0.08) : 0;
    const totalH = THREE.MathUtils.clamp(headY - footY, 1.32, 1.78);
    const centerY = footY + totalH * 0.5;
    const fovRad = THREE.MathUtils.degToRad(camera?.fov || 26);
    const aspect = camera?.aspect || 0.72;
    const fitH = totalH * 1.18;
    const fitW = 0.76 * 1.22;
    const distY = fitH / (2 * Math.tan(fovRad / 2));
    const distX = fitW / (2 * Math.tan(fovRad / 2) * Math.max(0.55, aspect));
    frameStatsRef.current = {
      centerY,
      dist: Math.max(distY, distX, compact ? 3.15 : 2.95),
    };
  }, [
    glbReady,
    webglFailed,
    isNight,
    compact,
    profile.gender,
    profile.outfitId,
    profile.hasTarha,
    profile.skinTone,
    profile.scrubColorOverride,
    profile.eyewearStyle,
    profile.eyewearColor,
    profile.showStethoscope,
  ]);

  return (
    <div
      className={`rounded-2xl border flex items-center justify-center shrink-0 overflow-hidden shadow-inner ${
        compact ? 'w-36 h-52' : 'w-40 h-56'
      } ${
        isNight
          ? 'bg-gradient-to-b from-slate-800 via-slate-950 to-slate-900 border-slate-700'
          : 'bg-gradient-to-b from-sky-100/80 via-white to-emerald-50/75 border-sky-200/80'
      }`}
    >
      {!webglFailed ? (
        <div ref={mountRef} className="w-full h-full" aria-label={altLabel || profile.outfitId} />
      ) : fallbackThumb ? (
        <img
          src={fallbackThumb}
          alt={altLabel || profile.outfitId}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain p-1 drop-shadow-lg"
        />
      ) : (
        <div className="w-7 h-7 rounded-full border-2 border-sky-400/40 border-t-sky-500 animate-spin" />
      )}
    </div>
  );
};
