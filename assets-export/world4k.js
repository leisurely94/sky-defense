/* 苍穹防线：海洋 / 城市 / 沙漠 / 太空原生 4K 世界投影。
 * 与 F7 共用高度 180、30° 俯角、30° FOV 和实体投影规则。
 * 网格局部坐标锁定纹理，实际相机固定，世界平移形成近快远慢。
 */
(function () {
  "use strict";

  const THEMES = Object.freeze({
    sea: { name: "海洋", clear: 0x082d43 },
    city: { name: "城市", clear: 0x263038 },
    desert: { name: "沙漠", clear: 0x735331 },
    space: { name: "太空", clear: 0x071323 }
  });
  const TILT_DEGREES = 30;
  const CAMERA_HEIGHT = 180;
  const CAMERA_Z = 80;
  const ENTITY_HEIGHT = 8;
  const FOV = 30;
  const CAMERA_X_SCALE = 0.03;
  const TRAVEL_PER_SCROLL = 0.5353569330;
  const MAX_TRAVEL = 400;
  const BASE_WIDTH = 1152;
  const BASE_HEIGHT = 720;
  const RENDER_SCALE = 1.5;
  const LONG_SOURCE_PROFILE = Object.freeze({
    id: "f7-long-land",
    textureWidth: 2160,
    textureHeight: 3840,
    assetSuffix: "v4",
    crop: Object.freeze({ x: 100, y: 700, width: 1960, height: 2000 }),
    view: Object.freeze({ x: 260, y: 1200, width: 1640, height: 1025 }),
    sampleRect: Object.freeze({ x: 100, y: 700, width: 1960, height: 2000 }),
    textureLodBias: 0
  });
  const SPACE_SOURCE_PROFILE = Object.freeze({
    id: "space-landscape-preserved",
    textureWidth: 3840,
    textureHeight: 2160,
    assetSuffix: "v2",
    crop: Object.freeze({ x: 0, y: 0, width: 3840, height: 2160 }),
    view: Object.freeze({ x: 480, y: 360, width: 2880, height: 1800 }),
    sampleRect: Object.freeze({ x: 480, y: 360, width: 2880, height: 1800 }),
    textureLodBias: 0
  });
  const GRID_SEGMENTS = 48;

  let renderer = null;
  let scene = null;
  let camera = null;
  let canvas = null;
  let sourceCanvas = null;
  let world = null;
  let ground = null;
  let groundMaterial = null;
  let groundTexture = null;
  let referenceProjection = null;
  let referenceView = null;
  let referenceCamera = null;
  let loading = false;
  let ready = false;
  let active = false;
  let failed = false;
  let failureReason = "";
  let referenceShaderReady = false;
  let travel = 0;
  let requestedTravel = 0;
  let logicalWidth = BASE_WIDTH;
  let logicalHeight = BASE_HEIGHT;
  let worldScale = 0.19748437327282578;
  let projectionZ = new Float64Array(1);
  let projectionK = new Float64Array(1);
  let lastRenderWidth = 0;
  let lastRenderHeight = 0;
  let lastCssWidth = 0;
  let lastCssHeight = 0;
  let lastCssLeft = 0;
  let lastCssTop = 0;
  let fps = 0;
  let fpsFrames = 0;
  let fpsStarted = 0;
  let lastOptions = null;
  let currentTheme = "";
  let loadingTheme = "";
  let loadSerial = 0;
  let sourceProfile = LONG_SOURCE_PROFILE;

  function profileForTheme(theme) {
    return theme === "space" ? SPACE_SOURCE_PROFILE : LONG_SOURCE_PROFILE;
  }

  function setSourceProfile(theme) {
    sourceProfile = profileForTheme(theme);
    if (ground) {
      const previous = ground.geometry;
      ground.geometry = makeGroundGeometry();
      previous.dispose();
    }
    const shader = groundMaterial && groundMaterial.userData.shader;
    if (shader) {
      const rect = sourceProfile.sampleRect;
      shader.uniforms.world4KSampleRect.value.set(rect.x, rect.y, rect.width, rect.height);
      shader.uniforms.world4KSourceSize.value.set(sourceProfile.textureWidth, sourceProfile.textureHeight);
      shader.uniforms.world4KTextureLodBias.value = sourceProfile.textureLodBias;
    }
  }

  function deactivate() {
    active = false;
    if (canvas) canvas.style.display = "none";
    if (sourceCanvas && sourceCanvas.parentElement) {
      sourceCanvas.parentElement.classList.remove("jungle3d-active");
    }
  }

  function makeReferenceCamera(width, height) {
    const T = window.THREE;
    const result = new T.PerspectiveCamera(FOV, width / height, 1, 6000);
    result.position.set(0, CAMERA_HEIGHT, CAMERA_Z);
    result.lookAt(0, 0, CAMERA_Z - CAMERA_HEIGHT / Math.tan(TILT_DEGREES * Math.PI / 180));
    result.updateMatrixWorld(true);
    return result;
  }

  function screenToGround(screenX, screenY, width, height, targetCamera, planeHeight) {
    const T = window.THREE;
    const origin = targetCamera.position;
    const direction = new T.Vector3(
      screenX / width * 2 - 1,
      1 - screenY / height * 2,
      0.5
    ).unproject(targetCamera).sub(origin).normalize();
    if (Math.abs(direction.y) < 0.000001) return null;
    const y = Number.isFinite(planeHeight) ? planeHeight : 0;
    const distance = (y - origin.y) / direction.y;
    if (!Number.isFinite(distance) || distance <= 0) return null;
    return origin.clone().add(direction.multiplyScalar(distance));
  }

  function makeGroundGeometry() {
    const T = window.THREE;
    const crop = sourceProfile.crop;
    const view = sourceProfile.view;
    const virtualWidth = BASE_WIDTH * crop.width / view.width;
    const virtualHeight = BASE_HEIGHT * crop.height / view.height;
    const virtualLeft = -(view.x - crop.x) / crop.width * virtualWidth;
    const virtualTop = -(view.y - crop.y) / crop.height * virtualHeight;
    const positions = [];
    const uvs = [];
    const indices = [];
    const stride = GRID_SEGMENTS + 1;
    for (let row = 0; row <= GRID_SEGMENTS; row++) {
      const v = row / GRID_SEGMENTS;
      for (let column = 0; column <= GRID_SEGMENTS; column++) {
        const u = column / GRID_SEGMENTS;
        const point = screenToGround(
          virtualLeft + u * virtualWidth,
          virtualTop + v * virtualHeight,
          BASE_WIDTH, BASE_HEIGHT, referenceCamera, 0
        );
        if (!point) throw new Error("4K 世界网格超出有效俯视范围");
        positions.push(point.x, 0, point.z);
        uvs.push(u, 1 - v);
      }
    }
    for (let row = 0; row < GRID_SEGMENTS; row++) {
      for (let column = 0; column < GRID_SEGMENTS; column++) {
        const a = row * stride + column;
        const b = a + stride;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }

  function makeGroundMaterial() {
    const T = window.THREE;
    const material = new T.MeshBasicMaterial({ color: 0xffffff, fog: false });
    material.onBeforeCompile = function (shader) {
      const rect = sourceProfile.sampleRect;
      shader.uniforms.world4KReferenceProjection = { value: referenceProjection };
      shader.uniforms.world4KReferenceView = { value: referenceView };
      shader.uniforms.world4KSampleRect = { value: new T.Vector4(rect.x, rect.y, rect.width, rect.height) };
      shader.uniforms.world4KSourceSize = { value: new T.Vector2(sourceProfile.textureWidth, sourceProfile.textureHeight) };
      shader.uniforms.world4KTextureLodBias = { value: sourceProfile.textureLodBias };
      shader.vertexShader = "varying vec3 vWorld4KGround;\n" + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", [
        "#include <begin_vertex>",
        "vWorld4KGround = transformed;"
      ].join("\n"));
      shader.fragmentShader = [
        "uniform mat4 world4KReferenceProjection;",
        "uniform mat4 world4KReferenceView;",
        "uniform vec4 world4KSampleRect;",
        "uniform vec2 world4KSourceSize;",
        "uniform float world4KTextureLodBias;",
        "varying vec3 vWorld4KGround;",
        "vec2 world4KProjectUv(vec3 groundPosition) {",
        "  vec4 referenceClip = world4KReferenceProjection * world4KReferenceView * vec4(groundPosition, 1.0);",
        "  vec2 projected = referenceClip.xy / referenceClip.w * 0.5 + 0.5;",
        "  vec2 sourcePixel = world4KSampleRect.xy + vec2(projected.x, 1.0 - projected.y) * world4KSampleRect.zw;",
        "  return clamp(vec2(sourcePixel.x / world4KSourceSize.x, 1.0 - sourcePixel.y / world4KSourceSize.y), vec2(0.0), vec2(1.0));",
        "}",
        ""
      ].join("\n") + shader.fragmentShader;
      const needle = "texture2D( map, vUv )";
      const mapChunk = T.ShaderChunk.map_fragment;
      referenceShaderReady = mapChunk.indexOf(needle) >= 0;
      const projectedChunk = mapChunk.replace(needle,
        "texture2D( map, world4KProjectUv(vWorld4KGround), world4KTextureLodBias )");
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", projectedChunk);
      groundMaterial.userData.shader = shader;
    };
    material.customProgramCacheKey = function () { return "world4k-local-object-projection-v3-profiled"; };
    return material;
  }

  function buildWorld() {
    const T = window.THREE;
    referenceCamera = makeReferenceCamera(BASE_WIDTH, BASE_HEIGHT);
    referenceProjection = referenceCamera.projectionMatrix.clone();
    referenceView = referenceCamera.matrixWorldInverse.clone();
    groundMaterial = makeGroundMaterial();
    ground = new T.Mesh(makeGroundGeometry(), groundMaterial);
    ground.frustumCulled = false;
    world = new T.Group();
    world.add(ground);
    scene.add(world);
  }

  function loadTheme(theme) {
    if (!THEMES[theme] || failed) return;
    if (theme === currentTheme && ready) return;
    if (theme === loadingTheme && loading) return;
    const serial = ++loadSerial;
    setSourceProfile(theme);
    loading = true;
    ready = false;
    loadingTheme = theme;
    const image = new Image();
    image.onload = function () {
      if (serial !== loadSerial || failed) return;
      if (image.naturalWidth !== sourceProfile.textureWidth || image.naturalHeight !== sourceProfile.textureHeight) {
        loading = false;
        failed = true;
        failureReason = "4K 素材尺寸不符：" + theme;
        deactivate();
        return;
      }
      const T = window.THREE;
      const nextTexture = new T.Texture(image);
      nextTexture.needsUpdate = true;
      nextTexture.wrapS = T.ClampToEdgeWrapping;
      nextTexture.wrapT = T.ClampToEdgeWrapping;
      nextTexture.minFilter = T.LinearMipmapLinearFilter;
      nextTexture.magFilter = T.LinearFilter;
      nextTexture.generateMipmaps = true;
      nextTexture.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      nextTexture.encoding = T.sRGBEncoding;
      if (groundTexture) groundTexture.dispose();
      groundTexture = nextTexture;
      groundMaterial.map = groundTexture;
      groundMaterial.needsUpdate = true;
      currentTheme = theme;
      loadingTheme = "";
      loading = false;
      ready = true;
      failureReason = "";
      scene.background.setHex(THEMES[theme].clear);
      resize(sourceCanvas);
    };
    image.onerror = function () {
      if (serial !== loadSerial) return;
      loading = false;
      ready = false;
      failed = true;
      failureReason = "4K 素材加载失败：" + theme;
      deactivate();
    };
    image.src = "assets-export/world4k-" + theme + "-" + sourceProfile.assetSuffix + ".png";
  }

  function initialize(source, theme) {
    if (failed || !window.THREE || !source) return;
    sourceCanvas = source;
    try {
      if (!renderer) {
        const T = window.THREE;
        canvas = document.createElement("canvas");
        canvas.id = "world4KCanvas";
        canvas.setAttribute("aria-hidden", "true");
        source.insertAdjacentElement("afterend", canvas);
        renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
        renderer.setPixelRatio(RENDER_SCALE);
        renderer.outputEncoding = T.sRGBEncoding;
        renderer.sortObjects = true;
        scene = new T.Scene();
        scene.background = new T.Color(THEMES[theme].clear);
        camera = makeReferenceCamera(logicalWidth, logicalHeight);
        camera.far = 6000;
        camera.updateProjectionMatrix();
        canvas.addEventListener("webglcontextlost", function (event) {
          event.preventDefault();
          failureReason = "context-lost";
          deactivate();
        });
        canvas.addEventListener("webglcontextrestored", function () {
          failureReason = "";
          lastRenderWidth = 0;
          lastRenderHeight = 0;
        });
        buildWorld();
      }
      loadTheme(theme);
    } catch (error) {
      failed = true;
      failureReason = String(error && error.message || error);
      deactivate();
    }
  }

  function resize(source) {
    if (!renderer || !canvas || !source) return;
    const sourceRect = source.getBoundingClientRect();
    const parent = source.offsetParent || source.parentElement;
    const parentRect = parent ? parent.getBoundingClientRect() : { left: 0, top: 0 };
    let zoom = 1;
    for (let node = source; node; node = node.parentElement) {
      const value = Number(getComputedStyle(node).zoom);
      if (Number.isFinite(value) && value > 0) zoom *= value;
    }
    if (!Number.isFinite(zoom) || zoom <= 0) zoom = 1;
    const cssLeft = (sourceRect.left - parentRect.left) / zoom;
    const cssTop = (sourceRect.top - parentRect.top) / zoom;
    const cssWidth = Math.max(1, (sourceRect.width || source.clientWidth || source.width || 1) / zoom);
    const cssHeight = Math.max(1, (sourceRect.height || source.clientHeight || source.height || 1) / zoom);
    const renderWidth = Math.max(1, source.width || cssWidth);
    const renderHeight = Math.max(1, source.height || cssHeight);
    if (renderWidth === lastRenderWidth && renderHeight === lastRenderHeight &&
      cssWidth === lastCssWidth && cssHeight === lastCssHeight &&
      cssLeft === lastCssLeft && cssTop === lastCssTop) return;
    lastCssLeft = cssLeft;
    lastCssTop = cssTop;
    lastCssWidth = cssWidth;
    lastCssHeight = cssHeight;
    lastRenderWidth = renderWidth;
    lastRenderHeight = renderHeight;
    canvas.style.left = cssLeft + "px";
    canvas.style.top = cssTop + "px";
    canvas.style.width = cssWidth + "px";
    canvas.style.height = cssHeight + "px";
    renderer.setSize(renderWidth, renderHeight, false);
    camera.aspect = renderWidth / renderHeight;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    rebuildProjectionTable();
  }

  function rebuildProjectionTable() {
    if (!camera || !renderer) return;
    const oldX = camera.position.x;
    camera.position.x = 0;
    camera.updateMatrixWorld(true);
    const height = Math.max(1, Math.round(logicalHeight));
    const zValues = new Float64Array(height + 1);
    const kValues = new Float64Array(height + 1);
    const rawValues = new Float64Array(height + 1);
    const tangent = Math.tan(FOV * Math.PI / 360);
    for (let y = 0; y <= height; y++) {
      const point = screenToGround(0.5, y, 1, height, camera, ENTITY_HEIGHT);
      if (!point) {
        zValues[y] = y ? zValues[y - 1] : 0;
        rawValues[y] = y ? rawValues[y - 1] : 1;
        continue;
      }
      zValues[y] = point.z;
      const cameraPoint = point.clone().applyMatrix4(camera.matrixWorldInverse);
      rawValues[y] = logicalHeight / (2 * tangent * Math.max(1, -cameraPoint.z));
    }
    const playerY = Math.min(height, Math.max(0, Math.round(height * 0.82)));
    worldScale = 1 / Math.max(0.00001, rawValues[playerY]);
    for (let y = 0; y <= height; y++) kValues[y] = rawValues[y] * worldScale;
    projectionZ = zValues;
    projectionK = kValues;
    camera.position.x = oldX;
    camera.updateMatrixWorld(true);
  }

  function interpolate(table, y) {
    const max = table.length - 1;
    if (max <= 0) return 0;
    if (y < 0) return table[0] + y * (table[1] - table[0]);
    if (y > max) return table[max] + (y - max) * (table[max] - table[max - 1]);
    const a = Math.floor(y);
    const b = Math.min(max, a + 1);
    return table[a] + (table[b] - table[a]) * (y - a);
  }

  function projectGamePoint(x, y, width, height) {
    if (!camera || !ready) return { x, y, k: 1 };
    const W = width || logicalWidth;
    const H = height || logicalHeight;
    if (W !== logicalWidth || H !== logicalHeight) {
      logicalWidth = W;
      logicalHeight = H;
      rebuildProjectionTable();
    }
    const z = interpolate(projectionZ, y);
    const k = interpolate(projectionK, y);
    const raw = k / worldScale;
    const worldX = (x - W / 2) * worldScale;
    if (y >= 0 && y <= H) {
      return { x: W / 2 + (worldX - camera.position.x) * raw, y, k };
    }
    const point = new window.THREE.Vector3(worldX, ENTITY_HEIGHT, z).project(camera);
    return { x: (point.x * 0.5 + 0.5) * W, y: (-point.y * 0.5 + 0.5) * H, k: Math.max(0.04, k) };
  }

  function unprojectGamePoint(x, y, width, height) {
    if (!camera || !ready) return { x, y };
    const W = width || logicalWidth;
    const H = height || logicalHeight;
    const point = screenToGround(x, y, W, H, camera, ENTITY_HEIGHT);
    if (!point) return { x, y };
    return { x: W / 2 + point.x / worldScale, y };
  }

  function sourceUvAtWorld(worldX, worldZ) {
    const point = new window.THREE.Vector3(worldX, 0, worldZ);
    point.applyMatrix4(referenceView).applyMatrix4(referenceProjection);
    const u = point.x * 0.5 + 0.5;
    const v = point.y * 0.5 + 0.5;
    const rect = sourceProfile.sampleRect;
    return {
      u: (rect.x + u * rect.width) / sourceProfile.textureWidth,
      v: 1 - (rect.y + (1 - v) * rect.height) / sourceProfile.textureHeight
    };
  }

  function sourceTextureUvAtGamePoint(x, y, width, height) {
    if (!ready || !camera) return null;
    const point = screenToGround(x, y, width || logicalWidth, height || logicalHeight, camera, 0);
    if (!point) return null;
    return sourceUvAtWorld(point.x, point.z - travel);
  }

  function projectSourcePixel(sourceX, sourceY) {
    if (!ready || !referenceCamera) return null;
    const rect = sourceProfile.sampleRect;
    const base = screenToGround(
      (sourceX - rect.x) / rect.width * BASE_WIDTH,
      (sourceY - rect.y) / rect.height * BASE_HEIGHT,
      BASE_WIDTH, BASE_HEIGHT, referenceCamera, 0
    );
    if (!base) return null;
    const projected = new window.THREE.Vector3(base.x, 0, base.z + travel).project(camera);
    return {
      x: (projected.x * 0.5 + 0.5) * logicalWidth,
      y: (-projected.y * 0.5 + 0.5) * logicalHeight,
      worldX: base.x,
      worldZ: base.z,
      travel
    };
  }

  function render(options) {
    lastOptions = options || null;
    const theme = options && options.theme;
    if (!options || !options.active || !options.canvas || !THEMES[theme]) {
      deactivate();
      return false;
    }
    logicalWidth = Math.max(1, Number(options.logicalWidth) || BASE_WIDTH);
    logicalHeight = Math.max(1, Number(options.logicalHeight) || BASE_HEIGHT);
    if (theme !== currentTheme) {
      ready = false;
      deactivate();
    }
    initialize(options.canvas, theme);
    if (!ready || theme !== currentTheme || failed || failureReason === "context-lost") {
      deactivate();
      return false;
    }
    try {
      sourceCanvas = options.canvas;
      if (projectionZ.length !== Math.round(logicalHeight) + 1) rebuildProjectionTable();
      resize(options.canvas);
      const playerX = Number.isFinite(options.playerX) ? options.playerX : logicalWidth / 2;
      camera.position.x = (playerX - logicalWidth / 2) * worldScale * CAMERA_X_SCALE;
      camera.updateMatrixWorld(true);
      requestedTravel = Math.max(0, (Number(options.scroll) || 0) * TRAVEL_PER_SCROLL);
      travel = Math.min(MAX_TRAVEL, requestedTravel);
      world.position.z = travel;
      active = true;
      canvas.style.display = "block";
      sourceCanvas.parentElement.classList.add("jungle3d-active");
      renderer.render(scene, camera);
      const now = performance.now();
      if (!fpsStarted) fpsStarted = now;
      fpsFrames++;
      if (now - fpsStarted >= 1000) {
        fps = fpsFrames * 1000 / (now - fpsStarted);
        fpsStarted = now;
        fpsFrames = 0;
      }
      return true;
    } catch (error) {
      failed = true;
      failureReason = String(error && error.message || error);
      deactivate();
      return false;
    }
  }

  // 性能修复（第31次）：gpu/webglVersion/maxAnisotropy 在上下文存活期内不变，
  // 首次查询后缓存；gl.getParameter 是阻塞式 GPU 同步，per-frame 调用会造成严重卡顿。
  let cachedGpuInfo = null;
  let cachedGpuInfoFor = null;
  function getDebugInfo() {
    let gpu = "unavailable";
    let webglVersion = "unavailable";
    let maxAnisotropy = 0;
    if (renderer) {
      if (cachedGpuInfoFor !== renderer) { cachedGpuInfo = null; cachedGpuInfoFor = renderer; }
      if (!cachedGpuInfo) {
        try {
          const gl = renderer.getContext();
          const ext = gl.getExtension("WEBGL_debug_renderer_info");
          gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
          webglVersion = gl.getParameter(gl.VERSION);
          maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
          cachedGpuInfo = { gpu: gpu, webglVersion: webglVersion, maxAnisotropy: maxAnisotropy };
        } catch (error) {
          gpu = "unknown";
          cachedGpuInfo = { gpu: "unknown", webglVersion: "unavailable", maxAnisotropy: 0 };
        }
      } else {
        gpu = cachedGpuInfo.gpu;
        webglVersion = cachedGpuInfo.webglVersion;
        maxAnisotropy = cachedGpuInfo.maxAnisotropy;
      }
    }
    return {
      active, ready, loading, failed, failureReason, gpu, fps, webglVersion, maxAnisotropy,
      theme: currentTheme,
      themeName: THEMES[currentTheme] ? THEMES[currentTheme].name : "",
      loadingTheme,
      drawCalls: renderer ? renderer.info.render.calls : 0,
      triangles: renderer ? renderer.info.render.triangles : 0,
      geometries: renderer ? renderer.info.memory.geometries : 0,
      textures: renderer ? renderer.info.memory.textures : 0,
      referenceShaderReady,
      cameraY: camera ? camera.position.y : CAMERA_HEIGHT,
      cameraZ: camera ? camera.position.z : CAMERA_Z,
      cameraX: camera ? camera.position.x : 0,
      tiltDegrees: TILT_DEGREES,
      fov: FOV,
      entityHeight: ENTITY_HEIGHT,
      worldScale,
      travel,
      requestedTravel,
      maxTravel: MAX_TRAVEL,
      worldZ: world ? world.position.z : 0,
      renderWidth: lastRenderWidth,
      renderHeight: lastRenderHeight,
      renderScale: RENDER_SCALE,
      bufferWidth: canvas ? canvas.width : 0,
      bufferHeight: canvas ? canvas.height : 0,
      sourceWidth: groundTexture && groundTexture.image ? groundTexture.image.naturalWidth : 0,
      sourceHeight: groundTexture && groundTexture.image ? groundTexture.image.naturalHeight : 0,
      sourceCrop: sourceProfile.crop,
      initialSourceView: sourceProfile.view,
      sourceProfile: sourceProfile.id,
      sourceAsset: "world4k-" + currentTheme + "-" + sourceProfile.assetSuffix + ".png",
      sourceUrl: groundTexture && groundTexture.image ? groundTexture.image.src : "",
      sampleRect: sourceProfile.sampleRect,
      filtering: "trilinear-mipmap-anisotropic-native4k-no-sharpen",
      textureMipmaps: groundTexture ? groundTexture.generateMipmaps : false,
      textureAnisotropy: groundTexture ? groundTexture.anisotropy : 0,
      textureLodBias: sourceProfile.textureLodBias,
      native4K: true,
      nativePixelCount: sourceProfile.textureWidth * sourceProfile.textureHeight,
      sourcePixelsPerScreenPixel: sourceProfile.sampleRect.width / BASE_WIDTH,
      textureMapping: sourceProfile.id === "f7-long-land" ? "f7-full-crop-object-locked-long-source" : "source-view-local-object-locked-projection",
      projection: "F7-matched-reference-camera-on-real-3d-ground",
      fog: false,
      nonlinearUvWarp: false,
      dynamicFov: false,
      cameraHeightAnimation: false,
      mirroredRepeat: false,
      singleReachSample: true
    };
  }

  window.SkyWorld4K = {
    render,
    deactivate,
    getDebugInfo,
    getCurrentTheme: function () { return currentTheme; },
    projectGamePoint,
    unprojectGamePoint,
    projectSourcePixel,
    sourceTextureUvAtGamePoint,
    isReady: function () { return ready && !failed; },
    retry: function () {
      if (loading) return;
      failed = false;
      failureReason = "";
      if (lastOptions && lastOptions.canvas) initialize(lastOptions.canvas, lastOptions.theme);
    },
    THEMES,
    TILT_DEGREES,
    CAMERA_HEIGHT,
    FOV,
    TRAVEL_PER_SCROLL,
    MAX_TRAVEL
  };
})();
