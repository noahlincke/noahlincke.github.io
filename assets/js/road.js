(() => {
  const header = document.querySelector("header");
  const scene = document.querySelector(".landscape");
  const valley = document.querySelector("#valley").getContext("2d");
  const road = document.querySelector("#highway").getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let w, h, horizon, lane, travel, frame, progress, lastTime;

  function smooth(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }

  function fill(ctx, color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }

  function gradient(ctx, top, bottom, colors) {
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }

  // Only the upper canvas changes during scroll. Seed the scenery so a resize
  // or a device rotation always returns to the same stretch of highway.
  function paintValley() {
    const c = valley;
    let seed = 42;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    c.fillStyle = gradient(c, 0, horizon, ["#edf0e7", "#f5edd8", "#ffdb9f"]);
    c.fillRect(0, 0, w, h);

    const sun = Math.min(w * .113, h * .136);
    c.fillStyle = gradient(c, horizon * .28, horizon * .86, ["#ffb54e", "#f28a3c"]);
    c.beginPath();
    c.arc(w * .704, horizon * .585, sun, 0, 2 * Math.PI);
    c.fill();
    for (let i = 0; i < 22; i++) {
      const x = random() * w, y = (.27 + random() * .45) * horizon;
      fill(c, "#fffae796", [[x, y], [x + random() * w * .13, y - random() * 3], [x + w * .18, y]]);
    }

    function pine(x, y, size, color) {
      const points = [[x, y - size]];
      for (const side of [1, -1]) {
        for (let j = 0; j < 7; j++) {
          const f = (side > 0 ? j + 1 : 7 - j) / 7;
          const dx = side * size * (.06 + random() * .1) * Math.sqrt(f);
          const base = y - size * (1 - f);
          if (side < 0) points.push([x + dx * .45, base]);
          points.push([x + dx, base + .05 * size]);
          if (side > 0) points.push([x + dx * .45, base]);
        }
      }
      fill(c, color, points);
    }

    // Heights are relative to the horizon. Add smaller ridges between peaks.
    function ridge(heights, color, trees = 0) {
      const points = [];
      function segment(x, y, end, next, rough) {
        if (end - x < 3) {
          points.push([x, y]);
          return;
        }
        const mid = (x + end) / 2, level = (y + next) / 2 + (random() - .5) * rough;
        segment(x, y, mid, level, rough * .57);
        segment(mid, level, end, next, rough * .57);
      }
      const step = w / (heights.length - 1);
      heights.slice(1).forEach((v, i) => segment(i * step, heights[i] * horizon,
        (i + 1) * step, v * horizon, horizon * .11));
      fill(c, color, [...points, [w, horizon * heights.at(-1)], [w, h], [0, h]]);
      if (!trees) return;
      for (const [x, y] of points) {
        const scale = Math.abs(x / w - .5) * 2;
        pine(x, y + 2, 2 + random() ** 3 * trees * scale * h, color);
      }
    }
    ridge([.5,.59,.43,.61,.53,.74,.65,.77,.84,.73,.71,.81,.6,.47,.54,.37,.56], "#c5cbb8");
    ridge([.57,.4,.55,.7,.59,.73,.76,.9,.85,.78,.87,.75,.67,.5,.61], "#a6bcb0");
    ridge([.53,.61,.8,.71,.86,.94,.88,.8,.69,.73,.56], "#789d93", .022);
    ridge([.7,.83,.81,.94,1,.96,.9,.75,.72], "#507d72", .058);
    ridge([.8,.97,1.04,1.02,1,1.02,.98,.93,.86], "#315f57", .135);
    for (const [x, y, size] of [[.014,1,.39],[.052,1,.27],[.105,1.01,.19],
      [.16,1.05,.14],[.86,1,.19],[.91,1,.27],[.945,1,.16],[.986,1,.33]]) {
      pine(w * x, horizon * y, h * size * Math.min(1, w / h), "#315f57");
    }

    fill(c, gradient(c, horizon, h, ["#b3b77f", "#80996d", "#3c695e"]), [[0,horizon*1.1],[w*.52,horizon],[w,horizon*1.07],[w,h],[0,h]]);
    for (let i = 0; i < 200; i++) {
      const side = random() < .5 ? -1 : 1;
      const d = .08 + random() * .94;
      const x = center(d) + side * (lane * d * 1.7 + w * .38 * random());
      const y = horizon + d * (h - horizon);
      fill(c, ["#eac17e88","#51756588","#264e4988","#ffdaa099"][i%4],
        [[x,y],[x+side*w*.18,y+d*h*.048],[x+side*w*.28,y+d*h*.052]]);
    }
    for (let i = 0; i < 5; i++) {
      const x = w * (.25 + i * .029), y = horizon * (.33 - Math.sin(i * 1.9) * .05 - i * .023);
      const s = Math.min(10, w * .011) * (.55 + random() * .6);
      fill(c, "#355653", [[x-s,y-s*.3],[x,y-s*.1],[x+s,y-s*.45],[x,y+s*.16]]);
    }
  }

  // Perspective depth runs from 0 at the vanishing point to 1 at the camera.
  const ground = d => horizon + (h - horizon) * d;
  const center = d => w * .5 + lane * .13 * (1 - d) ** 3;
  const point = (d, offset) => [center(d) + lane * d * offset, ground(d)];

  function stripe(from, to, offset, width, color) {
    const points = [];
    const steps = Math.ceil((to - from) * 32);
    for (let i = 0; i <= steps; i++) {
      const d = from + (to - from) * i / steps;
      points.push(point(d, offset - width / 2));
      points.unshift(point(d, offset + width / 2));
    }
    fill(road, color, points);
  }

  function highway(p) {
    const c = road;
    stripe(0, 1, 0, 3.59, "#b8ae89");
    stripe(0, 1, 0, 3.48, gradient(c, horizon, h, ["#68847a", "#365955", "#1c393b"]));
    for (const side of [-1, 1]) {
      stripe(0, 1, side * 1.54, .027, "#fae7bc");
      stripe(0, 1, side * 1.59, .008, "#dfbc7c");
      // Equally spaced markings in world space, projected toward the camera.
      for (let i = 0; i < 44; i++) {
        const z = 1 + (i - p * 5) * .46;
        if (z + .21 <= 1) continue;
        const d = 1 / Math.max(1, z);
        stripe(1 / (z + .21), d, side * .5, .025, "#f3e9cb");
        if (z < 1 || i > 19) continue;
        const [x,y] = point(d, side * 1.87);
        const height = d * lane * .21;
        c.fillStyle = "#173c39";
        c.fillRect(x, y-height, height*.11, height);
        c.fillStyle = "#ffca6e";
        c.fillRect(x, y-height, height*.11, height*.19);
      }
    }
  }

  function coupe(x, y, width, angle, ghost) {
    const c = road;
    c.save();
    c.translate(x, y);
    c.scale(width / 100, width / 100);
    c.rotate(angle);
    const shape = (color, points) => fill(c, color, points);
    c.fillStyle = "#10272875";
    c.beginPath();
    c.ellipse(-6, 0, 54, 4, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#102428";
    for (const dx of [-44, 32]) c.fillRect(dx,-14,12,14);
    shape(ghost ? "#ffd89b" : "#162e2e", [[-46,-6],[-47,-27],[-40,-31],[-31,-46],[-25,-48],
      [25,-48],[31,-46],[40,-31],[47,-27],[46,-6],[39,-4],[-39,-4]]);
    shape(ghost ? "#926542" : "#284848", [[-46,-26],[-36,-30],[-29,-45],[29,-45],[36,-30],[46,-26]]);
    shape(gradient(c,-45,-29,["#e8c38b","#6d9184","#3e6461"]),
      [[-34,-30],[-27,-45],[27,-45],[34,-30]]);
    shape("#fee4af88", [[9,-45],[26,-45],[18,-30],[-6,-30]]);
    shape("#f7cf8c", [[-29,-46],[-25,-48],[25,-48],[31,-46]]);
    for (const side of [-1,1]) {
      c.fillStyle = ghost ? "#ffe5bc" : "#142d2e";
      c.fillRect(side * 44 - 6, -33, 12, 4);
      c.fillStyle = "#efb76f";
      c.fillRect(side * 43 - 3,-27,6,1);
    }
    c.fillStyle = ghost ? "#935631" : "#091f23";
    c.fillRect(-46,-24,92,13);
    c.fillStyle = "#c64f31";
    c.fillRect(-44,-20,88,2);
    for (const dx of [-44,22]) {
      c.fillStyle = "#ff6339";
      c.fillRect(dx,-22,22,6);
      c.fillStyle = "#ffbd61";
      c.fillRect(dx,-22,22,1.5);
    }
    c.fillStyle = "#efdcb2";
    c.fillRect(-7,-17,14,6);
    c.fillStyle = ghost ? "#fff1bb" : "#55766d";
    c.fillRect(-45,-9,90,1.6);
    c.restore();
  }

  function draw(p) {
    const c = road;
    c.clearRect(0,0,w,h);
    highway(p);

    // The forecasts start in the same lane. The passing car gains ground
    // while the car on the right hangs back, each at a different speed.
    function position(t, side) {
      const d = .84 - .64 * t + side * .09 * smooth(t / .82);
      return point(d, side * smooth((t - .045) / .68));
    }

    for (const side of [-1, 1, 0]) {
      const [x, y] = position(p, side);
      const size = Math.min(lane * .48, h * .41) * (y - horizon) / (h - horizon);
      const [nextX, nextY] = position(p + .01, side);
      const alpha = side ? smooth((p - .06) / .24) * .84 : 1;
      c.save();

      // Show the remaining forecast ahead of the windshield. Leave one
      // luminous wake behind each car, tapering into a common starting line.
      c.beginPath();
      for (let i = 0; i <= 64; i++) {
        const t = p + (1 - p) * i / 64;
        const [px, py] = position(t, side);
        c.lineTo(px, py - size * .32 * (1 - i / 64));
      }
      c.strokeStyle = gradient(c, position(1, side)[1], y, ["#ffdc8600", "#ffda8dbb", "#ffc46af5"]);
      c.lineWidth = Math.max(1.4, lane * .006);
      c.setLineDash([lane * .022, lane * .019]);
      c.stroke();
      c.setLineDash([]);

      c.beginPath();
      for (let i = 0; i <= 80; i++) {
        const t = -.25 + (p + .25) * i / 80;
        c.lineTo(...position(t, side));
      }
      c.strokeStyle = gradient(c, y, h, ["#ffe9a3","#ffad40c9","#ff8f3300"]);
      const beam = Math.max(2, lane * .01);
      for (const scale of [7, 3, 1]) {
        c.lineWidth = scale * beam;
        c.globalAlpha = alpha * smooth(p / .15) / scale;
        c.stroke();
      }
      c.globalAlpha = alpha;
      coupe(x, y, size, Math.atan2(nextX - x, y - nextY) * .035, side);
      c.restore();
    }
  }

  function target() {
    return reduced.matches ? .61 : Math.min(1, Math.max(0, scrollY / travel));
  }

  // Keep wheel steps continuous without intercepting scrolling or running
  // the animation when the page is at rest.
  function animate(now) {
    const goal = target();
    const dt = Math.min(50, now - lastTime);
    lastTime = now;
    progress += (goal - progress) * (1 - Math.exp(-dt / 54));
    if (Math.abs(goal - progress) < .0005) progress = goal;
    draw(progress);
    frame = progress === goal ? null : requestAnimationFrame(animate);
  }

  function resize() {
    w = scene.clientWidth;
    h = scene.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    horizon = h * .41;
    lane = Math.min(h * .98, Math.max(w * .304, Math.min(h * .48, w * .52)));
    travel = .79 * header.querySelector(".cover").offsetHeight;
    for (const ctx of [valley,road]) {
      ctx.canvas.width = Math.round(w * ratio);
      ctx.canvas.height = Math.round(h * ratio);
      ctx.scale(ratio, ratio);
    }
    paintValley();
    progress = target();
    draw(progress);
  }

  header.classList.add("animated");
  new ResizeObserver(resize).observe(scene);
  reduced.addEventListener("change", resize);
  window.addEventListener("scroll", () => {
    if (travel && !frame && progress !== target() && !reduced.matches) {
      lastTime = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }, { passive: true });
})();
