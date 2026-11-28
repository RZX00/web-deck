// addons/photo.js — Holds decoded hero photo and constructs WebGL texture on demand

let cachedImg = null;
let cachedTex = null;

export function setPhoto(img) {
  cachedImg = img;
  if (cachedTex) {
    cachedTex.dispose();
    cachedTex = null;
  }
}

export function getPhotoTexture(THREE) {
  if (!cachedImg) {
    throw new Error("Photo not loaded before scene creation.");
  }
  if (!cachedTex) {
    const tex = new THREE.Texture(cachedImg);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.flipY = true; // Matches vUv (0 bottom -> 1 top) in fullscreen GLSL passes
    tex.needsUpdate = true;
    cachedTex = tex;
  }
  return cachedTex;
}
