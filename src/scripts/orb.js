

  function resize() {
    const rect = hero.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    // world-space scale so the orb's screen radius tracks the layout target
    const target = Math.min(h * 0.42, w * (isMobile ? 0.46 : 0.33), 560);
    orbRadiusPx = target;
    const viewH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const pxPerWorld = h / viewH;
    const s = target / pxPerWorld;
    orbGroup.scale.setScalar(s);
    material.uniforms.uScale.value = s * 30;
  }
  resize();
  window.addEventListener('resize', resize);

  // ---- pointer interaction --------------------------------------------------
  const pointer = { x: 0, y: 0, inside: false, lastX: 0, lastY: 0, lastT: 0 };
  let rotX = 0, rotY = 0, rotVX = 0, rotVY = 0;     // springed tilt
  let spinX = 0, spinY = 0;                          // throw momentum
  let push = 0, pushV = 0;
  const pointerDir = new THREE.Vector3(0, 0, 1);
  const targetPointerDir = new THREE.Vector3(0, 0, 1);

  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    pointer.x = nx;
    pointer.y = ny;
    pointer.inside = nx >= -1.15 && nx <= 1.15 && ny >= -1.15 && ny <= 1.15;

    const now = performance.now();
    const dt = Math.max((now - pointer.lastT) / 1000, 0.008);
    const vx = (event.clientX - pointer.lastX) / dt;
    const vy = (event.clientY - pointer.lastY) / dt;
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;
    pointer.lastT = now;

    // throw momentum from cursor velocity (clamped)
    if (pointer.inside && !REDUCED.matches) {
      const rectW = Math.max(rect.width, 1);
      spinY += THREE.MathUtils.clamp((vx / rectW) * 2.4, -1.6, 1.6);
      spinX += THREE.MathUtils.clamp((-vy / rectW) * 2.4, -1.6, 1.6);
    }
  }
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  function updatePointerTarget() {
    // unproject cursor onto the orb sphere
    const v = new THREE.Vector3(pointer.x, pointer.y, 0.5).unproject(camera);
    const dir = v.sub(camera.position).normalize();
    const distToCenter = camera.position.length();
    const t = distToCenter; // approximate: direction toward the orb surface
    targetPointerDir.copy(dir.multiplyScalar(t)).sub(orbGroup.position).normalize();
  }

  // ---- lifecycle ------------------------------------------------------------
  let running = false;
  let rafId = 0;
  let last = performance.now();
  let entrance = 0;
  let entranceStart = 0;
  const BASE_SPIN = 0.055; // rad/s

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    if (!entranceStart) entranceStart = now;
    entrance = Math.min((now - entranceStart) / 2400, 1);
    material.uniforms.uEntrance.value = entrance;

    // spring the tilt toward the cursor position
    const targetY = pointer.inside ? pointer.x * 0.55 : 0;
    const targetX = pointer.inside ? -pointer.y * 0.38 : 0;
    [rotY, rotVY] = spring(rotY, rotVY, targetY, 42, 11, dt);
    [rotX, rotVX] = spring(rotX, rotVX, targetX, 42, 11, dt);

    // throw momentum decay
    spinX *= Math.exp(-dt * 2.1);
    spinY *= Math.exp(-dt * 2.1);

    orbGroup.rotation.y += (BASE_SPIN + spinY) * dt;
    orbGroup.rotation.x = 0.16 + rotX + spinX * 0.4 + Math.sin(now * 0.00011) * 0.05;
    orbGroup.rotation.z = Math.sin(now * 0.00007) * 0.03;

    // hover push spring
    const targetPush = pointer.inside ? 1 : 0;
    [push, pushV] = spring(push, pushV, targetPush, 60, 13, dt);
    material.uniforms.uPush.value = push;
    if (push > 0.002) {
      updatePointerTarget();
      pointerDir.lerp(targetPointerDir, 1 - Math.exp(-dt * 14));
      material.uniforms.uPointerDir.value.copy(pointerDir);
    }

    material.uniforms.uTime.value = now / 1000;
    renderer.render(scene, camera);
  }

  function renderStill() {
    material.uniforms.uEntrance.value = 1;
    material.uniforms.uTime.value = 8;
    orbGroup.rotation.set(0.18, 0.6, 0);
    renderer.render(scene, camera);
  }

  function start() {
    if (running || REDUCED.matches) return;
    running = true;
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
  }

  if (REDUCED.matches) {
    renderStill();
  } else {
    // only animate while the hero is on screen
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => (e.isIntersecting ? start() : stop())),
      { threshold: 0.02 },
    );
    io.observe(hero);
    document.addEventListener('visibilitychange', () =>
      document.hidden ? stop() : start(),
    );
  }
}
