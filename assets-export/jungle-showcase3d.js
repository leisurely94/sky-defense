/* 苍穹防线：原图对照级丛林河段样板。
 * 原图细节通过固定参考相机投影到真实世界网格；运行时只平移世界与少量横移相机。
 * 不使用逐行 UV、动态 FOV、镜像重复、额外锐化或相机高度动画。
 */
(function () {
  "use strict";

  const TILT_DEGREES = 30;
  const CAMERA_HEIGHT = 180;
  const CAMERA_Z = 80;
  const ENTITY_HEIGHT = 8;
  const FOV = 30;
  const CAMERA_X_SCALE = 0.03;
  const TRAVEL_PER_SCROLL = 0.5356776163;
  const MAX_TRAVEL = 360;
  const BASE_WIDTH = 1152;
  const BASE_HEIGHT = 720;
  const RENDER_SCALE = 1.5;
  const SOURCE_CROP = { x: 100, y: 700, width: 1960, height: 2000 };
  const SOURCE_VIEW = { x: 260, y: 1200, width: 1640, height: 1025 };
  const SOURCE_TEXTURE_WIDTH = 2160;
  const SOURCE_TEXTURE_HEIGHT = 3640;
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
  let waterMask = null;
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
  let worldScale = 0.14;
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

  function deactivate() {
    active = false;
    if (canvas) canvas.style.display = "none";
    if (sourceCanvas && sourceCanvas.parentElement) {
      sourceCanvas.parentElement.classList.remove("jungle3d-active");
    }
  }

  function loadImage(path) {
    return new Promise(function (resolve, reject) {
      const image = new Image();
      image.onload = function () { resolve(image); };
      image.onerror = function () { reject(new Error("样板素材加载失败：" + path)); };
      image.src = "assets-export/" + path;
    });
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
    const virtualWidth = BASE_WIDTH * SOURCE_CROP.width / SOURCE_VIEW.width;
    const virtualHeight = BASE_HEIGHT * SOURCE_CROP.height / SOURCE_VIEW.height;
    const virtualLeft = -(SOURCE_VIEW.x - SOURCE_CROP.x) / SOURCE_CROP.width * virtualWidth;
    const virtualTop = -(SOURCE_VIEW.y - SOURCE_CROP.y) / SOURCE_CROP.height * virtualHeight;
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
        if (!point) throw new Error("河段网格超出有效俯视范围");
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

  function makeGroundMaterial(maxAnisotropy) {
    const T = window.THREE;
    groundTexture = new T.Texture(groundTexture);
    groundTexture.needsUpdate = true;
    groundTexture.wrapS = T.ClampToEdgeWrapping;
    groundTexture.wrapT = T.ClampToEdgeWrapping;
    groundTexture.minFilter = T.LinearFilter;
    groundTexture.magFilter = T.LinearFilter;
    groundTexture.generateMipmaps = false;
    groundTexture.anisotropy = 1;
    groundTexture.encoding = T.sRGBEncoding;
    const material = new T.MeshBasicMaterial({ map: groundTexture, color: 0xffffff, fog: false });
    material.onBeforeCompile = function (shader) {
      shader.uniforms.jungleShowcaseReferenceProjection = { value: referenceProjection };
      shader.uniforms.jungleShowcaseReferenceView = { value: referenceView };
      shader.vertexShader = "varying vec3 vJungleShowcaseGround;\n" + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", [
        "#include <begin_vertex>",
        "vJungleShowcaseGround = transformed;"
      ].join("\n"));
      shader.fragmentShader = [
        "uniform mat4 jungleShowcaseReferenceProjection;",
        "uniform mat4 jungleShowcaseReferenceView;",
        "varying vec3 vJungleShowcaseGround;",
        "vec2 jungleShowcaseProjectUv(vec3 groundPosition) {",
        "  vec4 referenceClip = jungleShowcaseReferenceProjection * jungleShowcaseReferenceView * vec4(groundPosition, 1.0);",
        "  vec2 referenceUv = referenceClip.xy / referenceClip.w * 0.5 + 0.5;",
        "  return vec2(",
        "    (100.0 + referenceUv.x * 1960.0) / 2160.0,",
        "    1.0 - (700.0 + (1.0 - referenceUv.y) * 2000.0) / 3640.0",
        "  );",
        "}",
        ""
      ].join("\n") + shader.fragmentShader;
      const needle = "texture2D( map, vUv )";
      const mapChunk = T.ShaderChunk.map_fragment;
      referenceShaderReady = mapChunk.indexOf(needle) >= 0;
      const projectedChunk = mapChunk.replace(needle,
        "texture2D( map, clamp(jungleShowcaseProjectUv(vJungleShowcaseGround), vec2(0.0), vec2(1.0)) )");
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", projectedChunk);
      groundMaterial.userData.shader = shader;
    };
    material.customProgramCacheKey = function () { return "jungle-showcase-object-projected-full-source-v3"; };
    material.userData.maxAnisotropy = maxAnisotropy;
    return material;
  }

  function buildWaterMask(image) {
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = image.naturalWidth;
    maskCanvas.height = image.naturalHeight;
    const context = maskCanvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, maskCanvas.width, maskCanvas.height).data;
    const mask = new Uint8Array(maskCanvas.width * maskCanvas.height);
    for (let i = 0, p = 0; i < mask.length; i++, p += 4) mask[i] = pixels[p] >= 128 ? 1 : 0;
    waterMask = { width: maskCanvas.width, height: maskCanvas.height, mask };
  }

  function buildWorld(images) {
    const T = window.THREE;
    referenceCamera = makeReferenceCamera(BASE_WIDTH, BASE_HEIGHT);
    referenceProjection = referenceCamera.projectionMatrix.clone();
    referenceView = referenceCamera.matrixWorldInverse.clone();
    groundTexture = images[0];
    buildWaterMask(images[1]);
    groundMaterial = makeGroundMaterial(Math.min(16, renderer.capabilities.getMaxAnisotropy()));
    ground = new T.Mesh(makeGroundGeometry(), groundMaterial);
    ground.frustumCulled = false;
    world = new T.Group();
    world.add(ground);
    scene.add(world);
  }

  function initialize(source) {
    if ((ready || loading) && !failed) return;
    if (failed || !window.THREE || !source) return;
    sourceCanvas = source;
    try {
      const T = window.THREE;
      canvas = document.createElement("canvas");
      canvas.id = "jungleShowcaseCanvas";
      canvas.setAttribute("aria-hidden", "true");
      source.insertAdjacentElement("afterend", canvas);
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
      renderer.setPixelRatio(RENDER_SCALE);
      renderer.outputEncoding = T.sRGBEncoding;
      renderer.setClearColor(0x17281f, 1);
      renderer.sortObjects = true;
      scene = new T.Scene();
      scene.background = new T.Color(0x17281f);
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
      loading = true;
      Promise.all([
        loadImage("jungle-showcase-river-v2.png"),
        loadImage("jungle-showcase-water-mask-v2.png")
      ]).then(function (images) {
        buildWorld(images);
        resize(source);
        rebuildProjectionTable();
        loading = false;
        ready = true;
        failureReason = "";
      }).catch(function (error) {
        loading = false;
        failed = true;
        failureReason = String(error && error.message || error);
        deactivate();
      });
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
    const referenceU = point.x * 0.5 + 0.5;
    const referenceV = point.y * 0.5 + 0.5;
    return {
      u: (SOURCE_CROP.x + referenceU * SOURCE_CROP.width) / SOURCE_TEXTURE_WIDTH,
      v: 1 - (SOURCE_CROP.y + (1 - referenceV) * SOURCE_CROP.height) / SOURCE_TEXTURE_HEIGHT
    };
  }

  function sourceTextureUvAtGamePoint(x, y, width, height) {
    if (!ready || !camera) return null;
    const W = width || logicalWidth;
    const H = height || logicalHeight;
    const point = screenToGround(x, y, W, H, camera, 0);
    if (!point) return null;
    return sourceUvAtWorld(point.x, point.z - travel);
  }

  function projectSourcePixel(sourceX, sourceY) {
    if (!ready || !referenceCamera) return null;
    const virtualWidth = BASE_WIDTH * SOURCE_CROP.width / SOURCE_VIEW.width;
    const virtualHeight = BASE_HEIGHT * SOURCE_CROP.height / SOURCE_VIEW.height;
    const virtualLeft = -(SOURCE_VIEW.x - SOURCE_CROP.x) / SOURCE_CROP.width * virtualWidth;
    const virtualTop = -(SOURCE_VIEW.y - SOURCE_CROP.y) / SOURCE_CROP.height * virtualHeight;
    const u = (sourceX - SOURCE_CROP.x) / SOURCE_CROP.width;
    const v = (sourceY - SOURCE_CROP.y) / SOURCE_CROP.height;
    const base = screenToGround(
      virtualLeft + u * virtualWidth,
      virtualTop + v * virtualHeight,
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

  function isWaterAtGamePoint(x, y, radius, width) {
    if (!ready || !waterMask) return false;
    const W = width || logicalWidth;
    const r = Math.max(0, Number(radius) || 0) * worldScale;
    const worldX = (x - W / 2) * worldScale;
    const z = interpolate(projectionZ, y) - travel;
    const samples = [[0, 0], [-r, 0], [r, 0], [0, -r], [0, r]];
    for (const sample of samples) {
      const uv = sourceUvAtWorld(worldX + sample[0], z + sample[1]);
      if (uv.u < 0 || uv.u > 1 || uv.v < 0 || uv.v > 1) continue;
      const mx = Math.max(0, Math.min(waterMask.width - 1, Math.round(uv.u * waterMask.width)));
      const my = Math.max(0, Math.min(waterMask.height - 1, Math.round((1 - uv.v) * waterMask.height)));
      if (waterMask.mask[my * waterMask.width + mx]) return true;
    }
    return false;
  }

  function render(options) {
    lastOptions = options || null;
    if (!options || !options.active || !options.canvas) {
      deactivate();
      return false;
    }
    logicalWidth = Math.max(1, Number(options.logicalWidth) || BASE_WIDTH);
    logicalHeight = Math.max(1, Number(options.logicalHeight) || BASE_HEIGHT);
    initialize(options.canvas);
    if (!ready || failed || failureReason === "context-lost") {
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

  function getDebugInfo() {
    let gpu = "unavailable";
    if (renderer) {
      try {
        const gl = renderer.getContext();
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      } catch (error) {
        gpu = "unknown";
      }
    }
    return {
      active, ready, loading, failed, failureReason, gpu, fps,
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
      sourceCrop: SOURCE_CROP,
      initialSourceView: SOURCE_VIEW,
      waterMaskWidth: waterMask ? waterMask.width : 0,
      waterMaskHeight: waterMask ? waterMask.height : 0,
      filtering: "linear-native-pixels-soft-edge-medium-detail-v2",
      assetVersion: "soft-detail-extended-v2",
      sourceProcessing: "luminance-soft-edge-plus-selective-medium-scale-detail",
      travelExtensionFactor: 2,
      textureMapping: "initial-crop-preserving-full-long-source",
      projection: "reference-camera-object-locked-projective-texture-on-real-3d-ground",
      fog: false,
      nonlinearUvWarp: false,
      dynamicFov: false,
      cameraHeightAnimation: false,
      mirroredRepeat: false,
      singleReachSample: true
    };
  }

  window.SkyJungleShowcase3D = {
    render,
    deactivate,
    getDebugInfo,
    projectGamePoint,
    unprojectGamePoint,
    projectSourcePixel,
    sourceTextureUvAtGamePoint,
    isWaterAtGamePoint,
    isReady: function () { return ready && !failed; },
    retry: function () {
      if (loading) return;
      failed = false;
      failureReason = "";
      if (lastOptions && lastOptions.canvas) initialize(lastOptions.canvas);
    },
    TILT_DEGREES,
    CAMERA_HEIGHT,
    FOV,
    TRAVEL_PER_SCROLL,
    MAX_TRAVEL
  };
})();
