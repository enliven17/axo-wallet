// Without GSAP or with reduced motion the page falls back to the static layout.
const root = document.documentElement;
const $ = (s) => document.querySelector(s);
if (!window.gsap || !window.ScrollTrigger || !window.Lenis) root.classList.remove("motion");
const moving = root.classList.contains("motion");

// One dot per signature byte. The first 64 are what an Ed25519 signature has.
const BYTES = 2420;
const proof = $("#proof canvas");
const ctx = proof.getContext("2d");
const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (v) => 1 - (1 - v) ** 3;
let dots = [];
let gathered = moving ? 0 : 1;

function facePoints() {
  const face = new Path2D($("#mascot path").getAttribute("d"));
  const eyes = new Path2D();
  eyes.ellipse(35, 55, 5, 11, 0, 0, 7);
  eyes.moveTo(70, 55);
  eyes.ellipse(65, 55, 5, 11, 0, 0, 7);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  let points = [];
  for (let step = 1.6; points.length < BYTES; step -= 0.02) {
    points = [];
    for (let y = 5; y < 90; y += step)
      for (let x = 2; x < 98; x += step)
        if (ctx.isPointInPath(face, x, y) && !ctx.isPointInPath(eyes, x, y))
          points.push([x, y]);
  }
  return points.slice(0, BYTES);
}

function layoutDots() {
  const ratio = Math.min(devicePixelRatio, 2);
  const w = (proof.width = proof.clientWidth * ratio);
  const h = (proof.height = proof.clientHeight * ratio);
  const wide = innerWidth > 800;
  const size = wide ? Math.min(w * 0.44, h * 0.74) : Math.min(w * 0.86, h * 0.5);
  const cx = w * (wide ? 0.73 : 0.5);
  const cy = h * (wide ? 0.52 : 0.68);
  // A fixed stride shuffles the order, so the face fills in evenly.
  dots = facePoints().map((_, i, all) => {
    const [x, y] = all[(i * 997) % BYTES];
    const a = i * 2.39996;
    const far = Math.max(w, h) * (0.85 + ((i * 37) % 100) / 140);
    const first = i < 64;
    return {
      x: cx + (x / 100 - 0.5) * size,
      y: cy + (y / 100 - 0.48) * size,
      fromX: first ? cx + ((i % 8) - 3.5) * size * 0.045 : cx + Math.cos(a) * far,
      fromY: first
        ? cy + (Math.floor(i / 8) - 3.5) * size * 0.045
        : cy + Math.sin(a) * far,
      delay: first ? 0 : (i / BYTES) * 0.5,
      r: size * (first ? 0.0085 : 0.0062),
      color: first ? "#fff" : y < 38 ? "#8df0ff" : y < 62 ? "#3ccbff" : "#1f8dff",
    };
  });
  drawDots();
}

function drawDots() {
  ctx.clearRect(0, 0, proof.width, proof.height);
  // The 64 hold still first, then the rest arrive.
  const t = clamp((gathered - 0.2) / 0.65);
  for (const d of dots) {
    const k = ease(clamp((t - d.delay) / 0.5));
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.fromX + (d.x - d.fromX) * k, d.fromY + (d.y - d.fromY) * k, d.r, 0, 7);
    ctx.fill();
  }
  $("#count").textContent = Math.round(64 + (BYTES - 64) * t).toLocaleString("en-US");
}
layoutDots();
new ResizeObserver(layoutDots).observe(proof);

if (moving) {
  gsap.registerPlugin(ScrollTrigger);
  // Turns wheel notches into one continuous glide. Touch keeps its native momentum.
  const lenis = new Lenis({ lerp: 0.075, anchors: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  buildHero();
  playSplash();
  buildStory();

  ScrollTrigger.create({
    trigger: "#proof",
    start: "top top",
    end: "bottom bottom",
    onUpdate: (self) => {
      gathered = self.progress;
      drawDots();
    },
  });

  // The screens arrive as an open fan and line up.
  gsap.utils.toArray("#more li").forEach((el, i) =>
    gsap.from(el, {
      y: 90 + Math.abs(i - 2) * 70,
      rotation: (i - 2) * 5,
      ease: "power1.out",
      scrollTrigger: { trigger: "#more ul", start: "top 95%", end: "top 25%", scrub: 0.5 },
    }),
  );

  gsap.from("#mascot", {
    yPercent: 75,
    ease: "none",
    scrollTrigger: { trigger: "#get", start: "top 90%", end: "top 45%", scrub: 0.5 },
  });
  addEventListener(
    "pointermove",
    (e) => {
      const box = $("#mascot").getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight) return;
      const dx = e.clientX - box.left - box.width / 2;
      const dy = e.clientY - box.top - box.height / 2;
      const far = Math.hypot(dx, dy) || 1;
      gsap.to("#mascot .eyes", { x: (dx / far) * 5, y: (dy / far) * 4, duration: 0.3 });
    },
    { passive: true },
  );
}

function playSplash() {
  const splash = $(".splash");
  if (location.hash || scrollY > 5) return splash.remove();
  const mark = splash.querySelector("svg");
  const from = mark.getBoundingClientRect();
  const to = $("header .brand img").getBoundingClientRect();
  gsap
    .timeline({ defaults: { ease: "power3.out" }, onComplete: () => splash.remove() })
    .from(mark, { scale: 0.6, opacity: 0, duration: 0.45 })
    .to(".splash .eyes", {
      scaleY: 0.1,
      transformOrigin: "50% 50%",
      duration: 0.09,
      yoyo: true,
      repeat: 3,
      ease: "none",
    })
    .addLabel("fly", "+=0.12")
    .to(
      mark,
      {
        x: to.left + to.width / 2 - from.left - from.width / 2,
        y: to.top + to.height / 2 - from.top - from.height / 2,
        scale: to.width / from.width,
        duration: 0.8,
        ease: "power3.inOut",
      },
      "fly",
    )
    .to(".splash .ground", { opacity: 0, duration: 0.8 }, "fly+=0.2")
    .from(".intro > *", { opacity: 0, y: 28, duration: 0.7, stagger: 0.07 }, "fly+=0.45")
    .from(".hero .phone", { opacity: 0, y: 120, duration: 1 }, "fly+=0.35");
}

function buildHero() {
  gsap.set(".hero .phone", { rotation: 5, rotationY: -14, rotationX: 5 });
  if (!matchMedia("(hover: hover)").matches) return;
  const to = (el, prop) => gsap.quickTo(el, prop, { duration: 0.8, ease: "power2" });
  const turn = to(".hero .phone", "rotationY");
  const tip = to(".hero .phone", "rotationX");
  $(".hero").addEventListener(
    "pointermove",
    (e) => {
      const x = e.clientX / innerWidth - 0.5;
      turn(-14 + x * 16);
      tip(5 - (e.clientY / innerHeight - 0.5) * 10);
    },
    { passive: true },
  );
}

function buildStory() {
  const TEXT = "Send 5 XLM to Alex";
  const typed = $(".typed");
  const hint = $(".composer em");
  const code = $("#tour code");
  const address = code.textContent.trim();
  code.replaceChildren(
    ...address.match(/.{1,4}/g).map((part) => {
      const span = document.createElement("span");
      span.textContent = part;
      return span;
    }),
  );
  const parts = [...code.children];
  const links = [...document.querySelectorAll(".steps a")];

  // Discrete states follow the playhead, so scrolling back undoes them.
  function sync(t) {
    const n = t > 19 ? 0 : Math.round(clamp((t - 3) / 14) * TEXT.length);
    typed.textContent = TEXT.slice(0, n);
    hint.hidden = n > 0;
    const lit = clamp((t - 37) / 14) * parts.length;
    parts.forEach((el, i) => el.classList.toggle("lit", i < lit));
    $("#tour .card").classList.toggle("sent", t > 73);
    const now = t < 31 ? 0 : t < 56 ? 1 : 2;
    links.forEach((el, i) => {
      el.classList.toggle("now", i === now);
      if (i === now) el.setAttribute("aria-current", "step");
      else el.removeAttribute("aria-current");
    });
  }

  gsap.matchMedia().add(
    { small: "(max-width: 800px)", big: "(min-width: 801px)" },
    ({ conditions: { small } }) => {
      const words = gsap.utils.toArray(".word");
      const tl = gsap.timeline({
        defaults: { ease: "power2.out" },
        onUpdate: () => sync(tl.time()),
        scrollTrigger: {
          trigger: "#tour",
          start: "top top",
          end: "bottom bottom",
          scrub: 0.5,
          invalidateOnRefresh: true,
        },
      });
      const enter = (el, at) =>
        tl.fromTo(el, { autoAlpha: 0, y: 50 }, { autoAlpha: 1, y: 0, duration: 4 }, at);
      const leave = (el, at) =>
        tl.to(el, { autoAlpha: 0, y: -50, duration: 4, ease: "power2.in" }, at);

      tl.fromTo(
        ".log .bubble",
        { autoAlpha: 0, y: 160, scale: 0.9 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 4 },
        19,
      );
      tl.fromTo(".reply", { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 3 }, 24);
      tl.fromTo("#tour .card", { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: 5 }, 26);
      leave(words[0], 28);

      enter(words[1], 32);
      if (!small) {
        tl.to("#tour .device", { scale: 1.16, duration: 6, ease: "power2.inOut" }, 32);
        tl.to("#tour .device", { scale: 1, duration: 6, ease: "power2.inOut" }, 53);
      }
      leave(words[1], 53);

      enter(words[2], 57);
      tl.fromTo("#tour .fill", { scaleX: 0 }, { scaleX: 1, duration: 12, ease: "none" }, 61);
      tl.fromTo(
        ".ring",
        { scale: 0.3, opacity: 0.9 },
        { scale: 3.2, opacity: 0, duration: 11, immediateRender: false },
        73,
      );
      tl.set({}, {}, 86);
      sync(0);
    },
  );
}
