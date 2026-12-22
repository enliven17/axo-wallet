// Both the diffuse light and the grains follow one travelling surface.
const canvas = document.querySelector(".art canvas");
const hero = canvas.closest(".hero");
const gl = canvas.getContext("webgl", {
  alpha: false,
  antialias: false,
  depth: false,
  powerPreference: "low-power",
});
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const touch = matchMedia("(max-width:800px)");
const vertex = `
precision highp float;
attribute vec4 seed;
uniform float time,dpr,scroll,aspect,mobile;
uniform vec3 cursor;
varying vec3 tint;
varying vec2 field;
void main(){
 bool ribbon=seed.w<0.;
 float t=time*.42+scroll*1.4;
 float x=ribbon?seed.x:fract(seed.x+time*(.015+.014*seed.w)+scroll*.06)*2.12-1.06;
 float k=5.1*x-t;
 float y=1.36*x-.72+.17*sin(3.9*x+.15)+.09*sin(k)+.035*sin(2.4*k+.6);
 y=mix(y,.66*x+.13*sin(k)+.055*cos(7.*x+t),mobile)+scroll*.19;
 float width=.19+.06*cos(6.3*x-.72*t)+.033*sin(10.*x+t*.54);
 float dx=(x-cursor.x)*aspect;
 float pull=cursor.z*exp(-6.*dx*dx);
 y+=.12*pull*sin((cursor.y-y)*2.7);
 width*=1.+.33*pull;
 if(ribbon){
   field=vec2((seed.y-y)/width,k);
   gl_Position=vec4(x,seed.y,0.,1.);
   gl_PointSize=1.;
   tint=vec3(0.);
 }else{
   float phase=6.283185*seed.y+.5*k+seed.w;
   float depth=sin(phase);
   float v=cos(phase)*pow(seed.z,1.3)*2.15;
   v+=.16*sin(k*2.+phase)+.08*cos(22.*x-t*2.+depth*3.);
   v+=.24*pull*depth;
   float heat=exp(-v*v);
   float intensity=(.24+.76*seed.w)*(.58+.25*depth+.17*sin(phase*5.+t));
   tint=mix(vec3(.02,.21,.93),vec3(.39,.94,1.),heat)*intensity*(.24+.55*heat);
   field=vec2(0.);
   gl_PointSize=max(1.,dpr*(.72+.66*seed.w+.21*depth));
   gl_Position=vec4(x,y+width*v,0.,1.);
 }
}`;
const fragment = `
precision mediump float;
varying vec3 tint;
varying vec2 field;
uniform bool diffuse;
void main(){
 if(diffuse){
   float z=field.x;
   float core=exp(-1.85*z*z);
   float veil=exp(-.28*z*z);
   float edge=z+.98+.24*sin(field.y*1.6);
   float fold=exp(-5.*edge*edge);
   vec3 light=vec3(.002,.047,.57)*veil+vec3(.026,.64,.46)*core+vec3(.004,.18,.42)*fold;
   gl_FragColor=vec4(light,1.);
 }else{
   vec2 q=gl_PointCoord*2.-1.;
   gl_FragColor=vec4(tint*(1.-smoothstep(.05,1.,dot(q,q))),1.);
 }
}`;
function start() {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const count = touch.matches ? 36000 : 125000;

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const columns = 321;
  const data = new Float32Array(columns * 8 + count * 4);
  for (let i = 0; i < columns; i++) {
    const x = (2 * i) / (columns - 1) - 1;
    data.set([x, -1, 0, -1, x, 1, 0, -1], 8 * i);
  }
  for (let i = columns * 8; i < data.length; i++) data[i] = Math.random();
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const attr = gl.getAttribLocation(program, "seed");
  gl.enableVertexAttribArray(attr);
  gl.vertexAttribPointer(attr, 4, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(
    ["time", "dpr", "scroll", "aspect", "mobile", "cursor", "diffuse"].map(
      (name) => [name, gl.getUniformLocation(program, name)],
    ),
  );
  gl.clearColor(0.0196, 0.0235, 0.0314, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  let px = 0,
    py = 0,
    x = 0,
    y = 0,
    power = 0,
    active = 0,
    clock = 0,
    last = 0,
    frame = 0,
    visible = true;
  function resize() {
    const ratio = Math.min(devicePixelRatio, 1.8);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(u.dpr, ratio);
    gl.uniform1f(u.aspect, canvas.width / canvas.height);
    gl.uniform1f(u.mobile, touch.matches ? 1 : 0);
    schedule();
  }
  function schedule() {
    if (!frame && visible && !document.hidden)
      frame = requestAnimationFrame(render);
  }
  function render(now) {
    frame = 0;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const follow = 1 - Math.exp(-dt * 7);
    if (!reduced.matches) clock += dt;
    x += (px - x) * follow;
    y += (py - y) * follow;
    power += (active - power) * follow;
    gl.uniform3f(u.cursor, x, y, power);
    gl.uniform1f(u.time, clock);
    gl.uniform1f(
      u.scroll,
      reduced.matches ? 0 : Math.min(1, scrollY / hero.clientHeight),
    );
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1i(u.diffuse, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, columns * 2);
    gl.uniform1i(u.diffuse, 0);
    gl.drawArrays(gl.POINTS, columns * 2, count);
    if (!reduced.matches) schedule();
  }
  function move(e) {
    if (reduced.matches) return;
    const box = canvas.getBoundingClientRect();
    px = (2 * (e.clientX - box.left)) / box.width - 1;
    py = 1 - (2 * (e.clientY - box.top)) / box.height;
    active = 1;
  }
  hero.addEventListener("pointermove", move, { passive: true });
  hero.addEventListener("pointerdown", move, { passive: true });
  for (const type of ["pointerleave", "pointercancel", "pointerup"])
    hero.addEventListener(type, () => (active = 0));
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(hero);
  reduced.addEventListener("change", schedule);
  document.addEventListener("visibilitychange", schedule);
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    visible = false;
  });
  canvas.addEventListener("webglcontextrestored", () => location.reload());
  resize();
}
if (gl) start();
else {
  // Low-power fallback when the browser has disabled WebGL.
  const ctx = canvas.getContext("2d");
  const particles = Array.from({ length: 11000 }, () => [
    Math.random(),
    Math.random(),
    Math.random(),
  ]);
  canvas.width = 1100;
  canvas.height = 680;
  let running = false;
  function draw(now) {
    if (!running) return;
    ctx.clearRect(0, 0, 1100, 680);
    const t = reduced.matches ? 0 : now * 0.00042;
    const center = (x) => {
      const u = x / 550 - 1;
      const y = touch.matches
        ? 0.66 * u + 0.13 * Math.sin(5.1 * u - t)
        : 1.36 * u -
          0.72 +
          0.17 * Math.sin(3.9 * u + 0.15) +
          0.09 * Math.sin(5.1 * u - t);
      return 340 * (1 - y);
    };
    ctx.globalAlpha = 1;
    const glow = ctx.createLinearGradient(0, -180, 0, 180);
    for (const [offset, color] of [
      [0, "#003afa00"],
      [0.28, "#063bdfaa"],
      [0.5, "#04bdff"],
      [0.72, "#063bdfaa"],
      [1, "#003afa00"],
    ])
      glow.addColorStop(offset, color);
    ctx.fillStyle = glow;
    for (let x = 0; x < 1100; x += 2) {
      ctx.setTransform(1, 0, 0, 1, x, center(x));
      ctx.fillRect(0, -180, 2, 360);
    }
    ctx.resetTransform();
    ctx.fillStyle = "#a2faff";
    for (const [a, b, c] of particles) {
      const x = ((a + t * (0.032 + c * 0.024)) % 1) * 1100;
      const offset = Math.cos(b * 6.283 + x * 0.004 - t) * c;
      ctx.globalAlpha = (1 - Math.abs(offset)) * 0.54;
      ctx.fillRect(x, center(x) + offset * 118, 1.2, 1.2);
    }
    if (!reduced.matches) requestAnimationFrame(draw);
  }
  new IntersectionObserver(([e]) => {
    running = e.isIntersecting;
    if (running) requestAnimationFrame(draw);
  }).observe(hero);
}
