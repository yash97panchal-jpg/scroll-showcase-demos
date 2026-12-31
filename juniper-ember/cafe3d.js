import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.min.js';

/**
 * Juniper & Ember — Detailed Interactive 3D Café & Garden Model (Three.js)
 * Real WebGL geometry: raised land plot, oak floor, glass facade, wood-fired oven,
 * espresso bar, garden lawn, stone path, timber pergola, 3D trees, bollards,
 * and 9 designed tables with individual 4-leg chairs & backrests.
 * Includes smooth drag-orbit, wheel/button zoom, camera presets & zoom-to-table focus.
 */
export function mountCafe3D(container, labelsLayer, tableLayout, callbacks) {
  const w = container.clientWidth || 720;
  const h = container.clientHeight || 520;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0f1916);
  scene.fog = new THREE.Fog(0x0f1916, 26, 52);

  const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  // Lighting
  const hemi = new THREE.HemisphereLight(0xdfe8df, 0x263128, 0.9);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe7c2, 1.45);
  sun.position.set(11, 16, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 42;
  const d = 12;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const ovenGlow = new THREE.PointLight(0xff7b36, 3.8, 8);
  ovenGlow.position.set(-4.3, 1.4, 3.4);
  scene.add(ovenGlow);

  const barLight = new THREE.PointLight(0xffd08a, 2.2, 10);
  barLight.position.set(-1.5, 3.4, 2.8);
  scene.add(barLight);

  // Materials
  const matPlinth = new THREE.MeshStandardMaterial({ color: 0x27322d, roughness: 0.9 });
  const matOak = new THREE.MeshStandardMaterial({ color: 0x6f513b, roughness: 0.72 });
  const matLawn = new THREE.MeshStandardMaterial({ color: 0x3b6e44, roughness: 0.95 });
  const matStone = new THREE.MeshStandardMaterial({ color: 0xc4bca9, roughness: 0.85 });
  const matWall = new THREE.MeshStandardMaterial({ color: 0x223029, roughness: 0.85 });
  const matBrick = new THREE.MeshStandardMaterial({ color: 0x8b4630, roughness: 0.9 });
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xdca553, metalness: 0.75, roughness: 0.28 });
  const matGlass = new THREE.MeshPhysicalMaterial({ color: 0xb7d9db, transparent: true, opacity: 0.26, roughness: 0.1, metalness: 0.05 });
  const matFrame = new THREE.MeshStandardMaterial({ color: 0x1b2420, metalness: 0.4, roughness: 0.5 });
  const matWalnut = new THREE.MeshStandardMaterial({ color: 0xa4754b, roughness: 0.48 });
  const matWalnutSel = new THREE.MeshStandardMaterial({ color: 0xefb458, roughness: 0.35, emissive: 0x5c360a, emissiveIntensity: 0.35 });
  const matWalnutOff = new THREE.MeshStandardMaterial({ color: 0x5e4a46, roughness: 0.75 });
  const matChair = new THREE.MeshStandardMaterial({ color: 0x2f5e45, roughness: 0.65 });
  const matChairSel = new THREE.MeshStandardMaterial({ color: 0xd88e3b, roughness: 0.45 });
  const matDarkMetal = new THREE.MeshStandardMaterial({ color: 0x232624, metalness: 0.5, roughness: 0.5 });
  const matTrunk = new THREE.MeshStandardMaterial({ color: 0x4d3423, roughness: 0.95 });
  const matLeaf1 = new THREE.MeshStandardMaterial({ color: 0x467f4d, roughness: 0.82 });
  const matLeaf2 = new THREE.MeshStandardMaterial({ color: 0x619e5c, roughness: 0.78 });
  const matEmber = new THREE.MeshBasicMaterial({ color: 0xff8c42 });

  const addBox = (bw, bh, bd, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // Raised Architectural Land Plot
  addBox(16.6, 0.7, 11.4, matPlinth, 0, -0.35, 0, false);

  // Indoor Café Oak Floor (left)
  addBox(10.8, 0.14, 10.2, matOak, -2.3, 0.07, 0, false);

  // Subtle floor plank grooves
  for (let i = -7; i <= 2.6; i += 1.2) {
    addBox(0.03, 0.15, 10.1, matFrame, i, 0.07, 0, false);
  }

  // Outdoor Courtyard Garden Lawn (right)
  addBox(4.8, 0.16, 10.2, matLawn, 5.5, 0.08, 0, false);

  // Stone Stepping Path through Garden
  for (let i = 0; i < 6; i++) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.08, 12), matStone);
    stone.position.set(3.85, 0.18, -3.5 + i * 1.4);
    stone.scale.set(1.15, 1, 0.8);
    stone.receiveShadow = true;
    stone.castShadow = true;
    scene.add(stone);
  }

  // Timber Pergola over Garden Seating
  const pergolaPoles = [[3.35, -4.4], [7.55, -4.4], [3.35, 4.4], [7.55, 4.4]];
  pergolaPoles.forEach(([px, pz]) => addBox(0.18, 3.1, 0.18, matTrunk, px, 1.65, pz));
  addBox(4.5, 0.14, 0.18, matTrunk, 5.45, 3.2, -4.4);
  addBox(4.5, 0.14, 0.18, matTrunk, 5.45, 3.2, 4.4);
  for (let i = -4; i <= 4; i += 1.35) {
    addBox(4.45, 0.1, 0.12, matTrunk, 5.45, 3.28, i);
  }

  // Back Wall (West side) + Window Glass Facade (North side)
  addBox(0.28, 3.2, 10.2, matWall, -7.7, 1.6, 0);
  addBox(10.8, 3.2, 0.12, matGlass, -2.3, 1.6, -5.04, false);
  for (let x = -7.6; x <= 3.1; x += 2.65) {
    addBox(0.14, 3.26, 0.2, matFrame, x, 1.63, -5.04);
  }
  addBox(10.9, 0.16, 0.22, matFrame, -2.3, 3.22, -5.04);

  // Espresso Bar Counter (South-west indoor)
  addBox(5.6, 1.05, 1.25, matWall, -3.2, 0.6, 3.65);
  addBox(5.8, 0.1, 1.42, matBrass, -3.2, 1.15, 3.65);

  // Espresso Machine Silhouette
  addBox(1.15, 0.56, 0.68, matDarkMetal, -1.5, 1.48, 3.65);
  addBox(0.95, 0.12, 0.35, matBrass, -1.5, 1.8, 3.65);

  // Hanging Brass Pendant Lamps over Bar
  [-4.4, -2.9, -1.4].forEach(lx => {
    addBox(0.03, 1.2, 0.03, matDarkMetal, lx, 3.2, 3.65, false);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.26, 16), matBrass);
    shade.position.set(lx, 2.55, 3.65);
    scene.add(shade);
  });

  // Brick Wood-Fired Pizza Oven (corner)
  const ovenBase = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 1.2, 20), matBrick);
  ovenBase.position.set(-6.1, 0.72, 3.5);
  ovenBase.castShadow = true;
  ovenBase.receiveShadow = true;
  scene.add(ovenBase);
  const ovenDome = new THREE.Mesh(new THREE.SphereGeometry(1.02, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), matBrick);
  ovenDome.position.set(-6.1, 1.32, 3.5);
  ovenDome.castShadow = true;
  scene.add(ovenDome);
  const ovenMouth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.28), matEmber);
  ovenMouth.position.set(-5.22, 1.44, 3.5);
  scene.add(ovenMouth);
  const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.9, 12), matDarkMetal);
  flue.position.set(-6.1, 2.8, 3.5);
  flue.castShadow = true;
  scene.add(flue);

  // Stylized Multi-Cluster 3D Garden Trees
  function addTree(tx, tz, s = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * s, 0.22 * s, 1.7 * s, 10), matTrunk);
    trunk.position.y = 0.85 * s;
    trunk.castShadow = true;
    g.add(trunk);
    const blobs = [[0, 2.15, 0, 0.95], [-0.45, 1.95, 0.32, 0.65], [0.46, 2.0, -0.25, 0.68], [0.1, 2.55, 0.2, 0.58]];
    blobs.forEach(([bx, by, bz, br], i) => {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(br * s, 1), i % 2 === 0 ? matLeaf1 : matLeaf2);
      m.position.set(bx * s, by * s, bz * s);
      m.castShadow = true;
      g.add(m);
    });
    g.position.set(tx, 0.12, tz);
    scene.add(g);
  }
  addTree(6.8, -3.7, 1.1);
  addTree(6.9, 3.5, 0.92);
  addTree(6.9, 0.1, 0.72);

  // Garden Warm Bollard Lights
  [[-0.2, 4.7], [4.4, -4.5], [4.4, 4.5]].forEach(([bx, bz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.65, 10), matDarkMetal);
    post.position.set(bx, 0.44, bz);
    scene.add(post);
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 10), new THREE.MeshBasicMaterial({ color: 0xffd58a }));
    bulb.position.set(bx, 0.78, bz);
    scene.add(bulb);
  });

  // Build Detailed 3D Tables & Individual 4-Leg Chairs
  const tableGroups = new Map();
  const hitMeshes = [];

  function createChair() {
    const cg = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.46), matChair);
    seat.position.y = 0.46;
    seat.castShadow = true;
    seat.receiveShadow = true;
    cg.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.06), matChair);
    back.position.set(0, 0.7, -0.2);
    back.castShadow = true;
    cg.add(back);
    [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.45, 6), matDarkMetal);
      leg.position.set(lx, 0.225, lz);
      cg.add(leg);
    });
    return { group: cg, parts: [seat, back] };
  }

  tableLayout.forEach(t => {
    const g = new THREE.Group();
    g.position.set(t.wx, 0.14, t.wz);

    // Pedestal / legs
    if (t.round) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.74, 12), matDarkMetal);
      stem.position.y = 0.37;
      stem.castShadow = true;
      g.add(stem);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.06, 16), matDarkMetal);
      foot.position.y = 0.03;
      g.add(foot);
    } else {
      [[-t.tw / 2 + 0.18, -t.td / 2 + 0.18], [t.tw / 2 - 0.18, -t.td / 2 + 0.18], [-t.tw / 2 + 0.18, t.td / 2 - 0.18], [t.tw / 2 - 0.18, t.td / 2 - 0.18]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.74, 8), matDarkMetal);
        leg.position.set(lx, 0.37, lz);
        leg.castShadow = true;
        g.add(leg);
      });
    }

    // Tabletop
    const topGeo = t.round
      ? new THREE.CylinderGeometry(t.tw / 2, t.tw / 2, 0.09, 28)
      : new THREE.BoxGeometry(t.tw, 0.09, t.td);
    const topMesh = new THREE.Mesh(topGeo, matWalnut);
    topMesh.position.y = 0.78;
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    topMesh.userData = { tableId: t.id };
    g.add(topMesh);
    hitMeshes.push(topMesh);

    // Subtle brass rim / candle centerpiece
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.16, 12), matBrass);
    vase.position.y = 0.9;
    g.add(vase);

    // Individual chairs around table
    const chairParts = [];
    if (t.round) {
      for (let i = 0; i < t.seats; i++) {
        const a = (i / t.seats) * Math.PI * 2;
        const r = t.tw / 2 + 0.42;
        const ch = createChair();
        ch.group.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        ch.group.lookAt(0, 0, 0);
        g.add(ch.group);
        chairParts.push(...ch.parts);
      }
    } else {
      const perSide = Math.ceil(t.seats / 2);
      for (let i = 0; i < perSide; i++) {
        const xOff = perSide === 1 ? 0 : -t.tw / 2 + 0.42 + (i / (perSide - 1)) * (t.tw - 0.84);
        const c1 = createChair();
        c1.group.position.set(xOff, 0, -t.td / 2 - 0.36);
        g.add(c1.group);
        chairParts.push(...c1.parts);
        if (chairParts.length / 2 < t.seats) {
          const c2 = createChair();
          c2.group.position.set(xOff, 0, t.td / 2 + 0.36);
          c2.group.rotation.y = Math.PI;
          g.add(c2.group);
          chairParts.push(...c2.parts);
        }
      }
    }

    // Floating HTML Label Pill
    const labelEl = document.createElement('button');
    labelEl.type = 'button';
    labelEl.className = 'label3d';
    labelEl.textContent = `${t.id} · ${t.seats}`;
    labelEl.onclick = () => callbacks.onSelect(t.id);
    labelsLayer.appendChild(labelEl);

    scene.add(g);
    tableGroups.set(t.id, { t, group: g, topMesh, chairParts, labelEl });
  });

  // Smooth Spherical Orbit Camera + Zoom-to-Table Target
  let target = new THREE.Vector3(0.4, 0.5, 0);
  let goalTarget = target.clone();
  let theta = 0.62;
  let phi = 0.86;
  let radius = 19.5;
  let goalTheta = theta;
  let goalPhi = phi;
  let goalRadius = radius;

  const presets = {
    overview: { t: [0.4, 0.5, 0], th: 0.62, ph: 0.86, r: 19.5 },
    interior: { t: [-2.8, 0.8, 0.4], th: 0.25, ph: 1.02, r: 12.2 },
    garden: { t: [5.4, 0.8, 0], th: 1.28, ph: 0.96, r: 10.8 },
    top: { t: [0, 0.5, 0], th: 0, ph: 0.14, r: 20.5 }
  };

  function setPreset(name) {
    const p = presets[name] || presets.overview;
    goalTarget.set(p.t[0], p.t[1], p.t[2]);
    goalTheta = p.th;
    goalPhi = p.ph;
    goalRadius = p.r;
  }

  function focusTable(id) {
    const item = tableGroups.get(id);
    if (!item) return;
    goalTarget.set(item.t.wx, 0.85, item.t.wz);
    goalRadius = item.t.seats >= 6 ? 6.8 : 5.4;
    goalPhi = 0.88;
  }

  function zoomBy(delta) {
    goalRadius = Math.max(4.4, Math.min(28, goalRadius + delta));
  }

  // Pointer drag orbit & click raycast
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down = false, moved = false, lx = 0, ly = 0;

  renderer.domElement.addEventListener('pointerdown', e => {
    down = true; moved = false; lx = e.clientX; ly = e.clientY;
  });
  window.addEventListener('pointermove', e => {
    if (!down) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    goalTheta -= dx * 0.007;
    goalPhi = Math.max(0.14, Math.min(1.38, goalPhi - dy * 0.006));
    lx = e.clientX; ly = e.clientY;
  });
  window.addEventListener('pointerup', e => {
    if (down && !moved && e.target === renderer.domElement) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length) {
        callbacks.onSelect(hits[0].object.userData.tableId);
      }
    }
    down = false;
  });
  renderer.domElement.addEventListener('wheel', e => {
    e.preventDefault();
    zoomBy(e.deltaY * 0.008);
  }, { passive: false });

  // Resize observer
  const ro = new ResizeObserver(() => {
    const nw = container.clientWidth || 720;
    const nh = container.clientHeight || 520;
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  });
  ro.observe(container);

  // Sync visual states (selected / unavailable)
  function updateStates(selectedId, disabledSet) {
    tableGroups.forEach((item, id) => {
      const isOff = disabledSet.has(id);
      const isSel = id === selectedId && !isOff;
      item.topMesh.material = isOff ? matWalnutOff : isSel ? matWalnutSel : matWalnut;
      item.chairParts.forEach(p => { p.material = isSel ? matChairSel : matChair; });
      item.labelEl.classList.toggle('selected', isSel);
      item.labelEl.classList.toggle('off', isOff);
      item.labelEl.disabled = isOff;
    });
  }

  // Animation loop
  let raf = 0;
  const proj = new THREE.Vector3();
  function animate() {
    raf = requestAnimationFrame(animate);
    theta += (goalTheta - theta) * 0.1;
    phi += (goalPhi - phi) * 0.1;
    radius += (goalRadius - radius) * 0.1;
    target.lerp(goalTarget, 0.1);

    camera.position.set(
      target.x + radius * Math.sin(phi) * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * Math.sin(phi) * Math.cos(theta)
    );
    camera.lookAt(target);
    renderer.render(scene, camera);

    // Project floating 3D table labels
    const cw = container.clientWidth;
    const ch = container.clientHeight;
    tableGroups.forEach(item => {
      proj.set(item.t.wx, 1.38, item.t.wz);
      proj.project(camera);
      const visible = proj.z > -1 && proj.z < 1;
      item.labelEl.style.opacity = visible ? '1' : '0';
      item.labelEl.style.left = `${((proj.x * 0.5 + 0.5) * cw).toFixed(1)}px`;
      item.labelEl.style.top = `${((-proj.y * 0.5 + 0.5) * ch).toFixed(1)}px`;
    });
  }
  animate();

  return {
    setPreset,
    focusTable,
    zoomBy,
    updateStates,
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
    }
  };
}
