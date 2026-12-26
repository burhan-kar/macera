// Adadaki 3D Pofi: Blender'da üretilen models/pofi.glb dosyasını yükler ve oynatır.
// Model yüklenemezse ada eksiksiz çalışmaya devam eder (Pofi görünmez).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const CLIPS = ['idle', 'wave', 'jump', 'talk'];

export function loadPofi(scene, { position = [0, 0, 0], scale = 0.55, onReady } = {}) {
  const group = new THREE.Group();
  group.position.set(...position);
  scene.add(group);

  const api = {
    group,
    ready: false,
    /** Animasyonu çalar. once=true ise bitince idle'a döner. */
    play() {},
    update() {},
    /** Konuşurken ağzı oynat */
    talk() {},
  };

  new GLTFLoader().load(
    'models/pofi.glb',
    (gltf) => {
      const model = gltf.scene;
      model.scale.setScalar(scale);
      model.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          if (o.material) o.material.flatShading = false;
        }
      });
      group.add(model);

      const mixer = new THREE.AnimationMixer(model);
      const actions = {};
      for (const name of CLIPS) {
        const clip = gltf.animations.find(a => a.name === name);
        if (!clip) continue;
        const act = mixer.clipAction(clip);
        actions[name] = act;
      }
      let currentName = null;
      let talkAction = null;

      function play(name, { once = false, fade = 0.25 } = {}) {
        const act = actions[name];
        if (!act || currentName === name) return;
        const prev = currentName && actions[currentName];
        act.reset();
        act.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
        act.clampWhenFinished = once;
        act.enabled = true;
        act.setEffectiveWeight(1);
        act.fadeIn(fade).play();
        if (prev) prev.fadeOut(fade);
        currentName = name;
        if (once) {
          const back = (e) => {
            if (e.action !== act) return;
            mixer.removeEventListener('finished', back);
            currentName = null;
            play('idle', { fade: 0.3 });
          };
          mixer.addEventListener('finished', back);
        }
      }

      // Konuşma ağzı, gövde animasyonundan bağımsız katman olarak çalışır
      if (actions.talk) {
        talkAction = actions.talk;
        talkAction.setLoop(THREE.LoopRepeat, Infinity);
        talkAction.setEffectiveWeight(0);
        talkAction.play();
      }

      api.ready = true;
      api.play = play;
      api.talk = (on) => {
        if (!talkAction) return;
        talkAction.setEffectiveWeight(on ? 1 : 0);
        if (on) talkAction.reset().play();
      };
      api.update = (dt) => mixer.update(dt);
      play('idle', { fade: 0 });
      onReady && onReady(api);
    },
    undefined,
    () => { /* model yoksa ada yine de çalışır */ },
  );

  return api;
}

/** Pofi'yi kameraya doğru döndürür (yalnızca Y ekseni) */
export function facePofi(group, camera, dt) {
  const dx = camera.position.x - group.position.x;
  const dz = camera.position.z - group.position.z;
  const want = Math.atan2(dx, dz);
  let diff = want - group.rotation.y;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  group.rotation.y += diff * Math.min(1, dt * 3.2);
}
