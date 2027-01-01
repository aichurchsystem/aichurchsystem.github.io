/* 「대나무 숲」 히어로 — 죽순이 3D 14차(나안 확정) · connected_loop
   ------------------------------------------------------------------------
   ※ 2027-01-02 — 지금은 연결을 꺼 둠(index.html에서 이 파일·importmap·heroArt·hero3d 를 뺐다).
     지금 히어로는 활짝 웃는 죽순이 B안 사진(assets/hero-soonsun-b.webp).
     새 3D 준비되면 다시 연결한다 — 이 파일·soonsun-14.glb·vendor/three 는 지우지 않고 남아 있다.
   ------------------------------------------------------------------------
   - 히어로 그림 자리(#heroArt, 1080×570)에 투명 캔버스(#hero3d)로 3D를 얹는다.
     배경은 대나무 숲 SVG(hero-bamboo-bg.svg · 2D 죽순이를 뺀 판) 그대로 두고,
     그 위에 3D 죽순이만 그린다. 자리·크기는 2D 죽순이(346~514 × 213~499)에 맞췄다.
   - 3D 가 준비되기 전: 지금의 2D 그림(hero-soonsun.svg)을 그대로 보여 준다.
   - 준비되면: 배경을 hero-bamboo-bg.svg 로 바꾸고 캔버스를 서서히 띄운다.
   - 동작 줄이기(prefers-reduced-motion)·WebGL 없음·로딩 실패·모듈 실패:
     정지 그림(hero-soonsun-3d-still.png · 14차 정면)으로 남는다.
   - 화면 밖(IntersectionObserver) · 탭 숨김(document.hidden) 일 때는 렌더를 멈춘다.
   - three.js r160 (MIT) · GLTFLoader — assets/vendor/three/ 에서 불러온다.
   ------------------------------------------------------------------------ */
/* 그림·모델은 파일 이름으로 판을 구분하므로 주소에 ?v= 를 붙이지 않는다(서비스워커 캐시와 같은 열쇠) */
const STILL = 'assets/hero-soonsun-3d-still.png';
const BG = 'assets/hero-bamboo-bg.svg';
const GLB = 'assets/soonsun-14.glb';
const THREE_URL = './vendor/three/build/three.module.min.js';
const GLTF_URL = './vendor/three/examples/jsm/loaders/GLTFLoader.js';

/* 1080×570 히어로 기준 — 2D 죽순이가 서 있던 자리(bbox 346~514 × 213~499, 가운데 430×356)에
   3D 죽순이의 정면 실루엣이 오도록 잡은 카메라 값.
   cx·cy = 화면 안에서 모델 중심이 놓일 자리(0~1), hf = 모델 키가 화면 높이에서 차지하는 비율 */
const FRAME = { fov: 22, cx: 0.400, cy: 0.617, hf: 0.4955 };

const hero = document.querySelector('.hero-art');
const img = document.getElementById('heroArt');
const canvas = document.getElementById('hero3d');

if (hero && img && canvas) {
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false, addEventListener: null };
  const st = { mode: 'placeholder', built: false, inView: true };
  let api = null;   // 3D 준비가 끝나면 { renderer, scene, camera, mixer, frame, resize, syncLoop, ... }

  function preload(url) {
    return new Promise(function (res) {
      const im = new Image();
      im.onload = im.onerror = function () { res(); };
      im.src = url;
    });
  }

  function stopLoop() { if (api) api.pause(); }

  function showStill() {
    stopLoop();
    canvas.classList.remove('is-on');
    canvas.hidden = true;
    if (img.getAttribute('src') !== STILL) img.src = STILL;
    st.mode = 'still';
  }

  function resume3D() {
    if (!api) return;
    img.src = BG;
    canvas.hidden = false;
    requestAnimationFrame(function () {
      canvas.classList.add('is-on');
      api.syncLoop();
    });
    st.mode = '3d';
  }

  function hasWebGL() {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
  }

  async function start() {
    if (st.mode === 'starting' || st.mode === '3d') return;
    if (mq.matches) { showStill(); return; }
    if (!hasWebGL()) { showStill(); return; }
    st.mode = 'starting';
    try {
      const THREE = await import(THREE_URL);
      const mod = await import(GLTF_URL);
      if (mq.matches) { showStill(); return; }
      const loader = new mod.GLTFLoader();
      const gltf = await loader.loadAsync(GLB);
      if (mq.matches) { showStill(); return; }
      build(THREE, gltf);
    } catch (e) {
      showStill();
    }
  }

  function build(THREE, gltf) {
    const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FRAME.fov, 1080 / 570, 0.05, 60);

    /* 부드러운 3점 조명 — 앞 왼쪽 위(키) · 앞 오른쪽(필) · 뒤 위(림) + 하늘/땅 반구광
       (12차~14차 Cycles 렌더의 밝기·색감에 맞춘 세기 — 밝은 크림 몸통, 부드러운 그늘) */
    scene.add(new THREE.HemisphereLight(0xFFF8EC, 0xE7D9C0, 2.0));
    const key = new THREE.DirectionalLight(0xFFF6E8, 1.3); key.position.set(-2.5, 3.5, 4.5); scene.add(key);
    const fill = new THREE.DirectionalLight(0xEFF4FF, 0.6); fill.position.set(3.0, 1.2, 3.0); scene.add(fill);
    const rim = new THREE.DirectionalLight(0xFFE7C4, 0.6); rim.position.set(0.5, 3.0, -3.5); scene.add(rim);

    const model = gltf.scene;
    scene.add(model);

    const clip = gltf.animations.find(function (a) { return a.name === 'connected_loop'; }) || gltf.animations[0];
    const mixer = new THREE.AnimationMixer(model);
    if (clip) mixer.clipAction(clip).play();
    mixer.setTime(0);            // 안정된 첫 자세
    model.updateMatrixWorld(true);

    /* 모델 크기·중심을 재서 FRAME 자리에 맞추는 카메라 */
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const mid = box.getCenter(new THREE.Vector3());
    function frame() {
      const aspect = camera.aspect;
      const visH = size.y / FRAME.hf;
      const visW = visH * aspect;
      const dist = (visH / 2) / Math.tan(THREE.MathUtils.degToRad(FRAME.fov / 2));
      const tx = mid.x + (0.5 - FRAME.cx) * visW;
      const ty = mid.y + (FRAME.cy - 0.5) * visH;
      camera.position.set(tx, ty, mid.z + dist);
      camera.lookAt(tx, ty, mid.z);
      camera.updateProjectionMatrix();
    }

    function resize() {
      const w = hero.clientWidth, h = hero.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      frame();
    }

    let raf = 0, last = 0, frames = 0;
    function running() {
      return st.mode === '3d' && st.inView && !document.hidden && !mq.matches;
    }
    function tick(now) {
      raf = 0;
      if (!running()) return;
      raf = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      mixer.update(dt);
      renderer.render(scene, camera);
      frames++;
    }
    function syncLoop() {
      if (running()) {
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
      } else if (raf) {
        cancelAnimationFrame(raf); raf = 0;
      }
    }

    api = { mixer: mixer, renderer: renderer, scene: scene, camera: camera, resize: resize, syncLoop: syncLoop,
            pause: function () { if (raf) { cancelAnimationFrame(raf); raf = 0; } } };
    st.built = true;

    /* 확인용 — 콘솔·검수 스크립트에서만 (window.__reeds 와 같은 방식) */
    window.__soonsun3d = {
      state: st,
      frames: function () { return frames; },
      isRunning: running,
      setTime: function (t) { mixer.setTime(t); renderer.render(scene, camera); }
    };

    resize();
    renderer.render(scene, camera);           // 첫 프레임을 먼저 그려 둔다

    /* 캔버스를 보여 주기 전에 배경 SVG 를 미리 받아 둔 뒤, 배경에서 2D 죽순이를 빼고 캔버스를 띄운다 */
    preload(BG).then(function () {
      if (mq.matches) { showStill(); return; }
      resume3D();
      requestAnimationFrame(function () { renderer.render(scene, camera); });
    });

    if (window.IntersectionObserver) {
      const io = new IntersectionObserver(function (entries) {
        st.inView = entries[0].isIntersecting;
        syncLoop();
      }, { threshold: 0.01 });
      io.observe(hero);
    }
    document.addEventListener('visibilitychange', syncLoop);
    window.addEventListener('resize', function () { resize(); renderer.render(scene, camera); });
  }

  function onMotionChange() {
    if (mq.matches) showStill();
    else if (st.built && api) resume3D();
    else start();
  }
  if (mq.addEventListener) mq.addEventListener('change', onMotionChange);

  /* 출발: 동작 줄이기면 정지 그림, 아니면 3D 를 곧바로 받기 시작(그동안 2D 그림이 먼저 보인다) */
  if (mq.matches) showStill(); else start();
}
