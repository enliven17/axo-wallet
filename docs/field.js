// One body of light that changes shape down the page. Returns null without WebGL.
// Every shape is a buffer of the same length, so a morph only rebinds two buffers.
function createField(canvas) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: true,
  });
  if (!gl) return null;
  const COUNT = innerWidth > 800 ? 42000 : 17000;

  const vertex = `
precision highp float;
attribute vec3 a, b;
attribute vec4 seed;
uniform float mixer, aspect, dpr, time, scan, light, eyesA, eyesB, px;
uniform vec3 place, eye;
uniform vec2 turn;
uniform vec3 mouse;
varying vec3 tint;
float inEye(vec2 p){
  p.x = abs(p.x - eye.x) - .3125;
  p.y += .125 - eye.y;
  p /= vec2(.104, max(.012, .23 * eye.z));
  return 1. - smoothstep(.82, 1.06, dot(p, p));
}
void main(){
  float e = smoothstep(seed.x * .4, .6 + seed.x * .4, mixer);
  float fly = sin(3.14159 * e);
  vec3 p = mix(a, b, e);
  float t = time * .5;
  vec3 drift = vec3(
    sin(p.y * 5. + t + seed.y * 6.28),
    cos(p.x * 4. - t * 1.2 + seed.z * 6.28),
    sin(p.x * 3. + p.y * 3. + t));
  p += drift * (.008 + .012 * seed.w);
  float spin = fly * (1.5 + seed.y * 2.);
  p.xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * p.xz;
  p += (seed.yzw - .5) * fly * vec3(1.5, 1.2, 1.4);

  p.xz = mat2(cos(turn.x), -sin(turn.x), sin(turn.x), cos(turn.x)) * p.xz;
  p.yz = mat2(cos(turn.y), -sin(turn.y), sin(turn.y), cos(turn.y)) * p.yz;
  float depth = 3.2 / (3.2 - p.z);
  vec2 q = place.xy * vec2(aspect, 1.) + p.xy * place.z * depth;

  vec2 away = q - mouse.xy * vec2(aspect, 1.);
  float near = exp(-dot(away, away) * 26.) * mouse.z;
  q += normalize(away + .0001) * near * (.09 + .1 * seed.y);

  float hidden = mix(eyesA * inEye(a.xy), eyesB * inEye(b.xy), e);
  float height = clamp(p.y * .62 + .5, 0., 1.);
  vec3 color = mix(vec3(.07, .34, 1.), vec3(.3, .9, 1.), height);
  color = mix(color, vec3(.85, 1., 1.), step(.955, seed.z) * .8);
  float line = (p.y - scan) * 9.;
  float band = exp(-line * line);
  color = mix(color, vec3(.62, 1., 1.), smoothstep(.05, -.05, scan - p.y) * step(-1.4, scan) * step(scan, 1.2) * .55);
  color += band * vec3(.5, .9, 1.);
  float glint = .7 + .3 * sin(time * 2. + seed.y * 40.);
  tint = color * light * glint * (.6 + .5 * depth * seed.w) * (1. + near) * (1. - hidden);
  gl_PointSize = px * dpr * (1.7 + 2.1 * seed.w * seed.w) * depth * (1. + .5 * fly);
  gl_Position = vec4(q.x / aspect, q.y, 0., 1.);
}`;
  const fragment = `
precision mediump float;
varying vec3 tint;
void main(){
  vec2 q = gl_PointCoord * 2. - 1.;
  vec3 c = min(tint * (1. - smoothstep(.1, 1., dot(q, q))), 1.);
  // premultiplied: colour above alpha is dropped by some compositors
  gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
}`;

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);

  const at = (name) => gl.getAttribLocation(program, name);
  const attr = { a: at("a"), b: at("b"), seed: at("seed") };
  const u = Object.fromEntries(
    "mixer aspect dpr time scan light eyesA eyesB px place eye turn mouse"
      .split(" ")
      .map((name) => [name, gl.getUniformLocation(program, name)]),
  );
  function upload(data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  }
  upload(Float32Array.from({ length: COUNT * 4 }, Math.random));
  gl.enableVertexAttribArray(attr.seed);
  gl.vertexAttribPointer(attr.seed, 4, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(attr.a);
  gl.enableVertexAttribArray(attr.b);

  const rand = (n = 1) => (Math.random() - 0.5) * 2 * n;
  const bell = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  function fill(point) {
    const data = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) data.set(point(i), i * 3);
    return upload(data);
  }

  // Samples whatever `draw` paints on a 2:1.4 board where x runs from -1 to 1.
  function drawn(draw, thick = 0.07) {
    const W = 800;
    const H = 560;
    const board = document.createElement("canvas");
    board.width = W;
    board.height = H;
    const ctx = board.getContext("2d", { willReadFrequently: true });
    ctx.translate(W / 2, H / 2);
    ctx.lineCap = ctx.lineJoin = "round";
    draw(ctx);
    const alpha = ctx.getImageData(0, 0, W, H).data;
    const hits = [];
    for (let i = 0; i < W * H; i++)
      // a lighter paint gets proportionally fewer grains
      if (Math.random() * 255 < alpha[i * 4 + 3]) hits.push(i);
    return fill(() => {
      const hit = hits[(Math.random() * hits.length) | 0];
      return [
        (((hit % W) + Math.random()) / W) * 2 - 1,
        ((H / 2 - Math.floor(hit / W) - Math.random()) / W) * 2,
        rand(thick),
      ];
    });
  }
  const word = (text) =>
    drawn((ctx) => {
      ctx.font = "700 100px M, sans-serif";
      ctx.font = `700 ${Math.min(420, (100 * 780) / ctx.measureText(text).width)}px M, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 0, 0);
    });

  function face(pathData) {
    const path = new Path2D(pathData);
    const ctx = document.createElement("canvas").getContext("2d");
    return fill(() => {
      let x, y;
      do {
        x = Math.random() * 100;
        y = 5 + Math.random() * 85;
      } while (!ctx.isPointInPath(path, x, y));
      const round = 1 - ((x - 50) / 46) ** 2 - ((y - 62) / 27) ** 2;
      const puff = 0.42 * Math.sqrt(Math.max(0.035, round));
      // only the front, or the back of the head would show through the eyes
      const shell = 0.75 + Math.random() * 0.25;
      return [(x - 50) / 48, (49 - y) / 48, shell * puff];
    });
  }

  const shapes = {
    dust: () =>
      fill(() => {
        const angle = Math.random() * 6.283;
        const far = 1.2 + Math.random() * 2.4;
        return [Math.cos(angle) * far * 1.5, Math.sin(angle) * far, rand(1.4)];
      }),
    wave: () =>
      fill(() => {
        const x = rand(2.6);
        return [
          x,
          0.34 * Math.sin(x * 1.7) + 0.1 * Math.sin(x * 4.1) + bell() * 0.34,
          bell() * 0.7,
        ];
      }),
    bubble: () =>
      drawn((ctx) => {
        const p = new Path2D();
        p.roundRect(-385, -200, 770, 340, 110);
        const tail = new Path2D("M150 130 L290 225 L270 110 Z");
        ctx.globalAlpha = 0.07;
        ctx.fill(p);
        ctx.globalAlpha = 1;
        ctx.lineWidth = 20;
        ctx.stroke(p);
        ctx.fill(tail);
      }, 0.1),
    print: () =>
      drawn((ctx) => {
        // nested arches with legs, cut to a fingertip, with a few breaks in the ridges
        ctx.beginPath();
        ctx.ellipse(0, 0, 188, 250, 0, 0, 7);
        ctx.clip();
        ctx.lineWidth = 13;
        for (let r = 14; r < 300; r += 27) {
          ctx.beginPath();
          ctx.moveTo(-r * 1.12, 270);
          ctx.quadraticCurveTo(-r, 120, -r, -20);
          ctx.ellipse(0, -20, r, r * 1.08, 0, Math.PI, Math.PI * 2);
          ctx.quadraticCurveTo(r, 120, r * 1.12, 270);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = "destination-out";
        ctx.lineWidth = 15;
        for (const [x, y, dx, dy] of [
          [-70, -85, 26, -26],
          [98, -112, 24, 28],
          [-150, 40, 34, 0],
          [42, 60, 30, 0],
          [-46, 130, 34, 4],
          [124, 110, 34, -4],
          [-20, -160, 6, 34],
        ]) {
          ctx.beginPath();
          ctx.moveTo(x - dx / 2, y - dy / 2);
          ctx.lineTo(x + dx / 2, y + dy / 2);
          ctx.stroke();
        }
      }, 0.05),
    check: () =>
      drawn((ctx) => {
        ctx.lineWidth = 26;
        ctx.beginPath();
        ctx.arc(0, 0, 250, 0, 7);
        ctx.stroke();
        ctx.lineWidth = 62;
        ctx.beginPath();
        ctx.moveTo(-115, 8);
        ctx.lineTo(-30, 92);
        ctx.lineTo(128, -88);
        ctx.stroke();
      }, 0.1),
  };

  let ratio = 1;
  function resize() {
    ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => location.reload());

  function bind(slot, buffer) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 0, 0);
  }
  return {
    shapes,
    word,
    face,
    /** from/to are {buffer, eyes}; place is [x, y, scale] with x and y in clip space. */
    draw({ from, to, mixer, place, light, time, scan, eye, turn, mouse }) {
      const aspect = canvas.width / canvas.height;
      bind(attr.a, from.buffer);
      bind(attr.b, to.buffer);
      gl.uniform1f(u.eyesA, from.eyes ? 1 : 0);
      gl.uniform1f(u.eyesB, to.eyes ? 1 : 0);
      gl.uniform1f(u.mixer, mixer);
      gl.uniform1f(u.aspect, aspect);
      gl.uniform1f(u.dpr, ratio);
      gl.uniform1f(u.px, Math.max(0.8, Math.min(1.3, canvas.clientHeight / 900)));
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.scan, scan);
      gl.uniform1f(u.light, light);
      gl.uniform3fv(u.place, place);
      gl.uniform3fv(u.eye, eye);
      gl.uniform2fv(u.turn, turn);
      gl.uniform3fv(u.mouse, mouse);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, COUNT);
    },
  };
}
