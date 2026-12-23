import * as THREE from 'three';
export const T = {};
const base = import.meta.env.BASE_URL;
const SRGB = ['grass.jpg', 'grass_dry.jpg', 'dirt.jpg', 'rock.jpg', 'gravel.jpg', 'canopy.jpg', 'asphalt.jpg', 'bark_oak.jpg', 'bark_pine.jpg', 'leaf_oak.webp', 'leaf_ash.webp', 'leaf_aspen.webp', 'leaf_pine.webp'];
const LIN = ['grass_n.jpg', 'rock_n.jpg', 'gravel_n.jpg', 'canopy_n.jpg', 'asphalt_n.jpg', 'roadmask.png', 'water_n.jpg', 'noise.png', 'bark_oak_n.jpg', 'bark_pine_n.jpg'];
export async function loadAssets(renderer, onProgress) {
  const tl = new THREE.TextureLoader(); let n = 0; const all = [...SRGB, ...LIN], tick = () => onProgress(++n / all.length);
  await Promise.all([
    ...[...SRGB, ...LIN].map(async (f) => {
      const t = await tl.loadAsync(`${base}tex/${f}`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(!matchMedia('(pointer:coarse)').matches ? 8 : /asphalt|road/.test(f) ? 4 : 2, renderer.capabilities.getMaxAnisotropy()); /* 땅은 재질을 여러 장 겹쳐 읽어 폰에서는 비등방 표본이 비싸다 */
      if (SRGB.includes(f)) t.colorSpace = THREE.SRGBColorSpace; T[f.split('.')[0]] = t; tick();
    }),
  ]);
}
