// Without GSAP or with reduced motion the page falls back to the static layout.
const root = document.documentElement;
const $ = (s) => document.querySelector(s);
if (!window.gsap || !window.ScrollTrigger) root.classList.remove("motion");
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

  const track = $("#more ul");
  gsap.to(track, {
    x: () => -Math.max(0, track.scrollWidth - track.clientWidth),
    ease: "none",
    scrollTrigger: {
      trigger: "#more",
      start: "top top",
      end: "bottom bottom",
      scrub: 0.5,
      invalidateOnRefresh: true,
    },
  });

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
    .from(".phone", { opacity: 0, y: 120, duration: 1 }, "fly+=0.35");
}

function buildStory() {
  const TEXT = "Send 5 XLM to Alex";
  const typed = $(".typed");
  const hint = $(".composer em");
  const code = $(".card code");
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
    const n = t > 33 ? 0 : Math.round(clamp((t - 19) / 12) * TEXT.length);
    typed.textContent = TEXT.slice(0, n);
    hint.hidden = n > 0;
    const lit = clamp((t - 51) / 14) * parts.length;
    parts.forEach((el, i) => el.classList.toggle("lit", i < lit));
    $(".card").classList.toggle("sent", t > 87);
    const now = t < 10 ? -1 : t < 45 ? 0 : t < 70 ? 1 : 2;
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
          trigger: ".hero",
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
        ".device",
        small
          ? { y: () => innerHeight * 0.27, rotation: 0 }
          : { rotationY: -20, rotationX: 8, rotation: 5 },
        { y: 0, rotationY: 0, rotationX: 0, rotation: 0, duration: 14, ease: "none" },
        0,
      );
      leave(words[0], 4);
      tl.fromTo(".chat", { yPercent: 101 }, { yPercent: 0, duration: 7 }, 8);
      tl.fromTo(".steps", { autoAlpha: 0 }, { autoAlpha: 1, duration: 3 }, 13);

      enter(words[1], 9);
      tl.fromTo(
        ".log .bubble",
        { autoAlpha: 0, y: 160, scale: 0.9 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 4 },
        33,
      );
      tl.fromTo(".reply", { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 3 }, 38);
      tl.fromTo(".card", { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: 5 }, 40);
      leave(words[1], 42);

      enter(words[2], 46);
      if (!small) {
        tl.to(".device", { scale: 1.16, duration: 6, ease: "power2.inOut" }, 46);
        tl.to(".device", { scale: 1, duration: 6, ease: "power2.inOut" }, 67);
      }
      leave(words[2], 67);

      enter(words[3], 71);
      tl.fromTo(".fill", { scaleX: 0 }, { scaleX: 1, duration: 12, ease: "none" }, 75);
      tl.fromTo(
        ".ring",
        { scale: 0.3, opacity: 0.9 },
        { scale: 3.2, opacity: 0, duration: 11, immediateRender: false },
        87,
      );
      tl.set({}, {}, 100);
      sync(0);
    },
  );

  if (matchMedia("(hover: hover)").matches) {
    const turn = gsap.quickTo(".phone", "rotationY", { duration: 0.7, ease: "power2" });
    const tip = gsap.quickTo(".phone", "rotationX", { duration: 0.7, ease: "power2" });
    $(".hero").addEventListener(
      "pointermove",
      (e) => {
        turn((e.clientX / innerWidth - 0.5) * 12);
        tip((0.5 - e.clientY / innerHeight) * 8);
      },
      { passive: true },
    );
  }
}
