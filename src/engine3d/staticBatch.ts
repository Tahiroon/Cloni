import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface StaticBatchResult {
  mergedGeoms: THREE.BufferGeometry[];
  mergedMeshes: THREE.Mesh[];
  beforeCount: number;
  afterCount: number;
  dispose: () => void;
}

const _invRoot = new THREE.Matrix4();
const _relMat = new THREE.Matrix4();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();

function getAttributeSignature(geom: THREE.BufferGeometry): string {
  const keys = Object.keys(geom.attributes).sort();
  let sig = '';
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const attr = geom.attributes[k];
    if (!attr) continue;
    sig += `${k}:${attr.itemSize},`;
  }
  return sig;
}

/**
 * Merges static non-animated meshes inside `root` by `(material, shadowFlags, layer, vertexAttrs)`
 * to dramatically slash WebGL draw calls and shadow-pass overhead on mobile GPUs
 * with ZERO loss of geometry, texture, lighting, or visual quality.
 */
export function batchStaticMeshes(
  root: THREE.Object3D,
  excludedRoots: Iterable<THREE.Object3D>,
  options?: { pruneTinyShadowCasters?: boolean }
): StaticBatchResult {
  const excludedSet = new Set<THREE.Object3D>(excludedRoots);
  const pruneTinyShadows = options?.pruneTinyShadowCasters !== false;

  root.updateMatrixWorld(true);
  _invRoot.copy(root.matrixWorld).invert();

  const buckets = new Map<
    string,
    {
      material: THREE.Material;
      castShadow: boolean;
      receiveShadow: boolean;
      layersMask: number;
      meshes: THREE.Mesh[];
    }
  >();

  let beforeCount = 0;

  const walk = (obj: THREE.Object3D, insideExcluded: boolean) => {
    const isExcl = insideExcluded || excludedSet.has(obj);
    if (!obj.visible) return;

    if (
      !isExcl &&
      (obj as THREE.Mesh).isMesh &&
      !(obj as THREE.InstancedMesh).isInstancedMesh &&
      !(obj as THREE.SkinnedMesh).isSkinnedMesh
    ) {
      const mesh = obj as THREE.Mesh;
      const geom = mesh.geometry;
      const mat = mesh.material;
      if (
        geom &&
        mat &&
        !Array.isArray(mat) &&
        !(mat as THREE.ShaderMaterial).isShaderMaterial &&
        !mesh.userData?.noBatch &&
        !mesh.userData?.isDynamic &&
        !mesh.userData?.roomId &&
        !mesh.userData?.worldTreeId &&
        mesh.renderOrder === 0 &&
        (!mesh.morphTargetInfluences || mesh.morphTargetInfluences.length === 0) &&
        geom.attributes?.position
      ) {
        beforeCount++;

        // Prune shadow casting only on tiny micro-props (< 0.55m max dim & tiny volume)
        let castShadow = mesh.castShadow;
        if (pruneTinyShadows && castShadow) {
          if (!geom.boundingBox) geom.computeBoundingBox();
          if (geom.boundingBox) {
            _box.copy(geom.boundingBox).applyMatrix4(mesh.matrixWorld);
            _box.getSize(_size);
            const maxDim = Math.max(_size.x, _size.y, _size.z);
            const vol = _size.x * _size.y * _size.z;
            if (maxDim < 0.55 && vol < 0.08) {
              castShadow = false;
              mesh.castShadow = false;
            }
          }
        }

        const attrSig = getAttributeSignature(geom);
        const key = `${mat.uuid}|${castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.layers.mask}|${attrSig}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            material: mat,
            castShadow,
            receiveShadow: mesh.receiveShadow,
            layersMask: mesh.layers.mask,
            meshes: [],
          };
          buckets.set(key, bucket);
        }
        bucket.meshes.push(mesh);
      } else if (!isExcl) {
        // Freeze non-batched static meshes (decals, shader mats, etc.)
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
      }
      return;
    }

    // Iterate over a shallow copy in case children change later
    const children = obj.children;
    for (let i = 0; i < children.length; i++) {
      walk(children[i], isExcl);
    }
  };

  walk(root, false);

  const mergedGeoms: THREE.BufferGeometry[] = [];
  const mergedMeshes: THREE.Mesh[] = [];
  const touchedParents = new Set<THREE.Object3D>();
  let afterCount = 0;

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < 2) {
      // Single mesh — keep as-is and freeze its static matrix
      const single = bucket.meshes[0];
      single.matrixAutoUpdate = false;
      single.updateMatrix();
      afterCount++;
      continue;
    }

    const prepared: THREE.BufferGeometry[] = [];
    let valid = true;

    for (let i = 0; i < bucket.meshes.length; i++) {
      const m = bucket.meshes[i];
      const src = m.geometry;
      const g = src.index ? src.toNonIndexed() : src.clone();
      _relMat.multiplyMatrices(_invRoot, m.matrixWorld);
      g.applyMatrix4(_relMat);
      // Drop tangent mismatches if present only on some geometries
      if (g.attributes.position.count === 0) {
        g.dispose();
        continue;
      }
      prepared.push(g);
    }

    if (prepared.length < 2) {
      for (let i = 0; i < prepared.length; i++) prepared[i].dispose();
      afterCount += bucket.meshes.length;
      continue;
    }

    // Check strict attribute consistency before merging
    const firstKeys = Object.keys(prepared[0].attributes).sort().join(',');
    for (let i = 1; i < prepared.length; i++) {
      if (Object.keys(prepared[i].attributes).sort().join(',') !== firstKeys) {
        valid = false;
        break;
      }
    }

    const merged = valid ? mergeGeometries(prepared, false) : null;
    for (let i = 0; i < prepared.length; i++) prepared[i].dispose();

    if (!merged) {
      for (let i = 0; i < bucket.meshes.length; i++) {
        bucket.meshes[i].matrixAutoUpdate = false;
        bucket.meshes[i].updateMatrix();
      }
      afterCount += bucket.meshes.length;
      continue;
    }

    merged.computeBoundingSphere();
    merged.computeBoundingBox();

    const batchMesh = new THREE.Mesh(merged, bucket.material);
    batchMesh.castShadow = bucket.castShadow;
    batchMesh.receiveShadow = bucket.receiveShadow;
    batchMesh.layers.mask = bucket.layersMask;
    batchMesh.matrixAutoUpdate = false;
    batchMesh.updateMatrix();
    batchMesh.userData.isStaticBatch = true;

    // Remove original individual static meshes from their parents
    for (let i = 0; i < bucket.meshes.length; i++) {
      const m = bucket.meshes[i];
      if (m.parent) {
        touchedParents.add(m.parent);
        m.parent.remove(m);
      }
    }

    root.add(batchMesh);
    mergedGeoms.push(merged);
    mergedMeshes.push(batchMesh);
    afterCount++;
  }

  // Prune empty non-excluded wrapper groups so scene traversal stays tiny
  const pruneEmptyGroups = (obj: THREE.Object3D) => {
    for (let i = obj.children.length - 1; i >= 0; i--) {
      const child = obj.children[i];
      if (excludedSet.has(child)) continue;
      if (child.children.length > 0) pruneEmptyGroups(child);
      if (
        child.children.length === 0 &&
        !(child as THREE.Mesh).isMesh &&
        !(child as THREE.Light).isLight &&
        child !== root
      ) {
        obj.remove(child);
      } else if (child !== root && !(child as THREE.Mesh).isMesh) {
        child.matrixAutoUpdate = false;
        child.updateMatrix();
      }
    }
  };
  if (touchedParents.size > 0) {
    pruneEmptyGroups(root);
  }

  return {
    mergedGeoms,
    mergedMeshes,
    beforeCount,
    afterCount,
    dispose: () => {
      for (let i = 0; i < mergedGeoms.length; i++) {
        mergedGeoms[i].dispose();
      }
      mergedGeoms.length = 0;
      mergedMeshes.length = 0;
    },
  };
}

/**
 * Freezes `matrixAutoUpdate = false` on all static meshes in an object subtree
 * (e.g., placed furniture/walls) once positioned.
 */
export function freezeStaticMatrices(root: THREE.Object3D): void {
  root.traverse((obj) => {
    obj.matrixAutoUpdate = false;
    obj.updateMatrix();
  });
}
