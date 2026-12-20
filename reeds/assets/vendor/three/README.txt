three.js — 3D 히어로용 로컬 사본 (외부 CDN 없이 동작하도록 vendoring)

버전   : three.js r160 (npm three@0.160.0) — 고정
원본   : https://unpkg.com/three@0.160.0/
  build/three.module.min.js                              ← unpkg three@0.160.0/build/three.module.min.js
  examples/jsm/loaders/GLTFLoader.js                     ← unpkg three@0.160.0/examples/jsm/loaders/GLTFLoader.js
  examples/jsm/utils/BufferGeometryUtils.js              ← unpkg three@0.160.0/examples/jsm/utils/BufferGeometryUtils.js
  LICENSE                                                ← unpkg three@0.160.0/LICENSE
수정 없음 (공식 npm 패키지 구조 그대로). index.html 의 importmap 이 "three" 를
./assets/vendor/three/build/three.module.min.js 로 연결한다.

sha256
  3e690ac7d180b0aadf0891bea39eec643e29e2d3e75c99b18689518665f69ba6  build/three.module.min.js
  d073b438e6a07e1359741dd5d6c76c953420cc0d4fd84eb1bdde94315540e6a3  examples/jsm/loaders/GLTFLoader.js
  9be041e96308775d00e2695cc607645b9a9b64fd7c0e759dd8f7c00a8d92becb  examples/jsm/utils/BufferGeometryUtils.js
  852e0e8699169bf9f6fdc6bda3e682d078dcbc738b5d33e74df594721bff271d  LICENSE

라이선스: MIT (LICENSE 파일 참고) — Copyright © 2010-2023 three.js authors
