// Individual point sprites follow a travelling, twisting current in 3D.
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
void main(){
 float t=time+scroll*1.6;
 float speed=.018+.025*seed.w;
 float u=fract(seed.x+time*speed+scroll*.07);
 float x=u*2.4-1.2;
 float group=floor(seed.w*3.);
 float a=seed.y*6.2831853+2.3*x-.46*t+group*2.1;
 float radius=pow(seed.z,3.4)*.36+.03;
 float v=cos(a)*radius;
 float z=sin(a)*radius+.15*sin(4.*x+t*.47+group);
 float k=x*4.1-.55*t+v*.9;
 float swell=sin(k)*.18+sin(2.17*k+1.2)*.064;
 float y=.79*x-.36+swell+.045*sin(t+.4)+scroll*.26;
 y+=.23*sin(k*1.16+group*1.85+t*.24)+v*(.85+.42*cos(k));
 y+=.045*sin(13.*x+5.*v+5.*z-t*.62)+.014*sin(23.*x+14.*z+t*.9);
 y=mix(y,.49*x-.12+.58*(y-.79*x+.36),mobile);
 float perspective=1./(1.-.34*z);
 vec2 p=vec2(x,y)*perspective;
 vec2 delta=(p-cursor.xy)*vec2(aspect,1.);
 float d=length(delta);
 float influence=cursor.z*exp(-8.*d*d);
 vec2 deflect=vec2(delta.x+.38*delta.y,delta.y-.38*delta.x);
 p+=deflect*influence*(.75+.4*z)/vec2(aspect,1.);
 float lum=.42+.58*seed.y;
 float fade=smoothstep(-.86,.12,x+mobile*1.3)*mix(smoothstep(-.39,-.04,x)+.07,1.,max(mobile,1.-smoothstep(-.97,-.55,y)));
 float sparkle=pow(max(0.,sin(seed.x*192.+time*1.35+seed.y*37.)),12.);
 vec3 blue=vec3(.018,.21,.98);
 vec3 ice=vec3(.19,.86,1.);
 float hot=smoothstep(-.22,.36,z+.17*sin(k+group*3.));
 tint=mix(blue,ice,hot)*lum*(.54+.42*sparkle+influence*.6)*fade;
 float size=1.6+seed.w*1.4+z*.75+sparkle*.65;
 if(seed.z>.985){size*=2.3;tint*=.86;} else if(seed.y<.08){size*=6.;tint*=.024;}
 gl_Position=vec4(p,0.,1.);
 gl_PointSize=max(1.,size*dpr*perspective);
}`;
const fragment = `
precision mediump float;
varying vec3 tint;
void main(){
 vec2 q=gl_PointCoord*2.-1.;
 float r=dot(q,q);
 gl_FragColor=vec4(tint*(1.-smoothstep(.05,1.,r)),1.);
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
  const seeds = Float32Array.from({ length: 4 * count }, () => Math.random());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
  const attr = gl.getAttribLocation(program, "seed");
  gl.enableVertexAttribArray(attr);
  gl.vertexAttribPointer(attr, 4, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(
    ["time", "dpr", "scroll", "aspect", "mobile", "cursor"].map((name) => [
      name,
      gl.getUniformLocation(program, name),
    ]),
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
    gl.drawArrays(gl.POINTS, 0, count);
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
  const particles = Array.from({ length: 4200 }, () => [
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
    const t = reduced.matches ? 0 : now * 0.0004;
    for (const [a, b, c] of particles) {
      const x = ((a + t * (0.02 + c * 0.05)) % 1) * 1100;
      const y =
        840 - x * 0.63 + 86 * Math.sin(x * 0.007 - t + b * 2) + 170 * (c - 0.5);
      ctx.fillStyle = b > 0.65 ? "#55deff" : "#157aff";
      ctx.globalAlpha = 0.25 + 0.65 * c;
      ctx.fillRect(x, y, 1.3 + c, 1.3 + c);
    }
    if (!reduced.matches) requestAnimationFrame(draw);
  }
  new IntersectionObserver(([e]) => {
    running = e.isIntersecting;
    if (running) requestAnimationFrame(draw);
  }).observe(hero);
}
