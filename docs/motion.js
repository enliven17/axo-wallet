// Without GSAP, WebGL or with reduced motion the page keeps its static layout.
const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const FACE =
  "M9 68Q0 48 22 35L15 15Q14 8 24 12L45 24H55L76 12Q86 8 85 15L78 35Q100 48 91 68Q83 88 50 84Q17 88 9 68";

const field =
  root.classList.contains("motion") && window.gsap && window.ScrollTrigger && window.Lenis
    ? createField($("#field"))
    : null;
if (field) start();
else root.classList.remove("motion");

async function start() {
  gsap.registerPlugin(ScrollTrigger);
  // Turns wheel notches into one continuous glide. Touch keeps its native momentum.
  const lenis = new Lenis({ lerp: 0.075, anchors: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);

  $$("[data-split]").forEach(splitWords);
  buildTour();
  buildRing();
  buildMarquee(lenis);
  ScrollTrigger.create({
    trigger: ".hero",
    start: "bottom 60%",
    end: () => ScrollTrigger.maxScroll(window) + 1000,
    toggleClass: { targets: "header", className: "past" },
  });

  // The word shapes are drawn with the page font, but never wait long for it.
  await Promise.race([
    document.fonts.load("700 100px M", "64 2,420"),
    new Promise((done) => setTimeout(done, 1500)),
  ]);
  buildField();
}

/** Wraps a piece of text in a mask it can rise out of. */
function masked(text) {
  const mask = document.createElement("span");
  const rise = document.createElement("span");
  mask.className = "mask";
  mask.ariaHidden = "true";
  rise.className = "rise";
  rise.textContent = text;
  mask.append(rise);
  return mask;
}

function splitWords(el) {
  el.setAttribute("aria-label", el.innerText.replace(/\s+/g, " ").trim());
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 1) walk(child);
      if (child.nodeType !== 3) continue;
      const parts = child.textContent.split(/(\s+)/).filter(Boolean);
      child.replaceWith(...parts.map((part) => (part.trim() ? masked(part) : " ")));
    }
  };
  walk(el);
  if (el.closest(".hero")) return;
  gsap.from($$(".rise", el), {
    yPercent: 130,
    rotation: 5,
    duration: 1.1,
    ease: "expo.out",
    stagger: 0.06,
    scrollTrigger: { trigger: el, start: "top 86%" },
  });
}

// ---------------------------------------------------------------- the payment
function buildTour() {
  const TEXT = "Send 5 XLM to Alex";
  const typed = $(".typed");
  const code = $("#tour code");
  code.replaceChildren(
    ...code.textContent.trim().match(/.{1,4}/g).map((part) => {
      const span = document.createElement("span");
      span.textContent = part;
      return span;
    }),
  );
  const parts = [...code.children];
  const links = $$(".steps a");
  const words = $$(".word");
  const letters = words.map((word) => {
    const h = $("h2", word);
    const text = h.textContent;
    h.setAttribute("aria-label", text);
    h.replaceChildren(...[...text].map(masked));
    return $$(".rise", h);
  });

  // Discrete states follow the playhead, so scrolling back undoes them.
  function sync(t) {
    typed.textContent = TEXT.slice(0, Math.round(clamp((t - 2) / 15) * TEXT.length));
    const lit = clamp((t - 37) / 13) * parts.length;
    parts.forEach((el, i) => el.classList.toggle("lit", i < lit));
    const now = t < 26 ? 0 : t < 57 ? 1 : 2;
    links.forEach((el, i) => {
      el.classList.toggle("now", i === now);
      if (i === now) el.setAttribute("aria-current", "step");
      else el.removeAttribute("aria-current");
    });
  }

  const tl = gsap.timeline({
    onUpdate: () => sync(tl.time()),
    scrollTrigger: { trigger: "#tour", start: "top top", end: "bottom bottom", scrub: 0.4 },
  });
  const enter = (i, at) => {
    tl.set(words[i], { autoAlpha: 1 }, at);
    tl.fromTo(
      letters[i],
      { yPercent: 125, rotation: 8 },
      { yPercent: 0, rotation: 0, duration: 5, stagger: 0.5, ease: "power3.out" },
      at,
    );
    tl.fromTo($("p", words[i]), { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 4 }, at + 2);
  };
  const leave = (i, at) => {
    tl.to(
      letters[i],
      { yPercent: -125, rotation: -6, duration: 4, stagger: 0.4, ease: "power2.in" },
      at,
    );
    tl.to($("p", words[i]), { opacity: 0, y: -30, duration: 3 }, at);
    tl.set(words[i], { autoAlpha: 0 }, at + 6);
  };
  leave(0, 21);
  tl.to(".typed", { opacity: 0, scale: 0.8, duration: 3 }, 21);
  enter(1, 28);
  tl.fromTo(".draft", { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 4 }, 33);
  tl.to(".draft", { autoAlpha: 0, y: -40, duration: 3 }, 50);
  tl.fromTo(".done", { autoAlpha: 0 }, { autoAlpha: 1, duration: 3 }, 90);
  leave(1, 52);
  enter(2, 59);
  leave(2, 82);
  enter(3, 89);
  tl.set({}, {}, 100);
  sync(0);
}

// ---------------------------------------------------------------- app screens
function buildRing() {
  const items = $$("#more li");
  const turn = { at: 0 };
  function place() {
    const box = $("#more ul").clientWidth;
    const radius = Math.min(560, ((box - items[0].offsetWidth) / 2) * 0.96);
    items.forEach((el, i) => {
      const angle = ((i - turn.at) / items.length) * Math.PI * 2;
      const front = (Math.cos(angle) + 1) / 2;
      gsap.set(el, {
        x: Math.sin(angle) * radius,
        z: (front - 1) * 620,
        rotationY: Math.sin(angle) * -38,
        zIndex: Math.round(front * 100),
        filter: `brightness(${0.22 + 0.78 * front ** 2})`,
      });
      gsap.set($("h3", el), { opacity: clamp((front - 0.94) / 0.06) });
    });
  }
  gsap.to(turn, {
    at: items.length - 1,
    ease: "none",
    onUpdate: place,
    scrollTrigger: {
      trigger: "#more",
      start: "top top",
      end: "bottom bottom",
      scrub: 0.6,
      onRefresh: place,
    },
  });
  gsap.from("#more ul", {
    y: 260,
    rotationX: 24,
    ease: "none",
    scrollTrigger: { trigger: "#more", start: "top 90%", end: "top top", scrub: 0.4 },
  });
  place();
}

// ---------------------------------------------------------------- phrases
function buildMarquee(lenis) {
  const rows = $$("#talk ul").map((row, i) => {
    for (const item of [...row.children]) {
      const copy = item.cloneNode(true);
      copy.ariaHidden = "true";
      row.append(copy);
    }
    return { row, back: i % 2 === 1, x: 0 };
  });
  gsap.ticker.add((_, ms) => {
    // scrolling pushes the rows along
    const speed = 0.045 + Math.min(1.2, Math.abs(lenis.velocity) * 0.03);
    for (const r of rows) {
      const half = r.row.scrollWidth / 2;
      r.x = (r.x + Math.min(ms, 60) * speed) % half;
      r.row.style.transform = `translateX(${r.back ? r.x - half : -r.x}px)`;
    }
  });
}

// ---------------------------------------------------------------- the light
function buildField() {
  const { shapes, word, face } = field;
  const canvas = $("#field");
  const stage = $(".stage");
  const plain = (buffer) => ({ buffer });
  const axo = { buffer: face(FACE), eyes: true };
  const wave = plain(shapes.wave());

  const PHONE = [0.36, -0.03, 1.2];

  // Each scene holds its shape over a stretch of the page and morphs in between.
  // big and small are [x, y, scale]: clip space, with scale in half viewport heights.
  // On phones a slot replaces them: the shape fills the gap the text leaves.
  // on is [section, from, to] in fractions of that section's pinned travel.
  const scenes = [
    { shape: plain(shapes.dust()), big: [0, 0, 1], small: [0, 0, 1], light: 0.5 },
    { shape: axo, big: [0.46, 0.02, 0.7], slot: "hero", light: 1, on: ["top", 0, 0.3] },
    { shape: plain(shapes.ask()), big: PHONE, slot: "tour", light: 1, on: ["#tour", -0.04, 0.21] },
    { shape: plain(shapes.review()), big: PHONE, slot: "tour", light: 1, on: ["#tour", 0.31, 0.52] },
    { shape: plain(shapes.print()), big: PHONE, slot: "tour", light: 1, on: ["#tour", 0.61, 0.82] },
    { shape: plain(shapes.check()), big: PHONE, slot: "tour", light: 1, on: ["#tour", 0.9, 1.04] },
    { shape: wave, big: [0, 0, 1], small: [0, 0, 0.8], light: 0.55, on: ["#talk"] },
    { shape: plain(word("64")), big: [0.42, 0, 0.42], slot: "few", light: 1, on: ["#proof", -0.05, 0.25] },
    { shape: plain(word("2,420")), big: [0.48, 0, 0.7], slot: "many", light: 1, on: ["#proof", 0.6, 1.05] },
    { shape: wave, big: [0, -0.1, 1], small: [0, 0, 0.8], light: 0.32, on: ["#more", 0, 1] },
    { shape: axo, big: [0, 0.4, 0.43], slot: "get", light: 1, on: ["end"] },
  ];

  const rect = (s) => $(s).getBoundingClientRect();
  // top and bottom of each gap, then half the width and height of the shape in it
  const slots = {
    hero: () => [rect(".hero").top + 84, rect(".hero h1").top - 8, 1.12, 1],
    tour: () => [rect(".words").bottom + 18, rect("#tour .pin").bottom - 22, 0.4, 0.68],
    few: () => [rect("#proof p").bottom + 20, rect("#proof .pin").bottom - 30, 1.7, 0.42],
    many: () => [rect("#proof p").bottom + 20, rect("#proof .pin").bottom - 30, 1.02, 0.42],
    get: () => [rect("footer").bottom - innerHeight + 88, rect("#get h2").top - 10, 1.12, 1],
  };
  /** Where a scene's shape sits right now, as [x, y, scale]. */
  function spot(scene, small) {
    if (!small) {
      const [x, y, scale] = scene.big;
      // squarer windows leave less room beside the text
      return [x, y, scale * Math.min(1, innerWidth / innerHeight / 1.6)];
    }
    if (!scene.slot) return scene.small;
    const [top, bottom, wide, tall] = slots[scene.slot]();
    const half = canvas.clientHeight / 2;
    const size = Math.min((canvas.clientWidth / 2 - 14) / wide, Math.max(0, bottom - top) / 2 / tall);
    return [0, 1 - (top + bottom) / 2 / half, size / half];
  }

  let marks = [];
  function measure() {
    const view = innerHeight;
    marks = scenes.map(({ on }) => {
      if (!on) return [-Infinity, -1];
      const [where, from, to] = on;
      if (where === "top") return [0, to * view];
      if (where === "end") return [root.scrollHeight - view * 1.12, Infinity];
      const box = $(where).getBoundingClientRect();
      const top = box.top + scrollY;
      if (where === "#talk") {
        const middle = top + (box.height - view) / 2;
        return [middle - view * 0.15, middle + view * 0.15];
      }
      const travel = box.height - view;
      return [top + from * travel, top + to * travel];
    });
  }
  /** Which scene the page is at: 2.4 is 40% of the way from scene 2 to scene 3. */
  function position(y) {
    for (let i = 1; i < marks.length; i++) {
      if (y < marks[i][0]) {
        const left = marks[i - 1][1];
        return i - 1 + clamp((y - left) / (marks[i][0] - left));
      }
      if (y <= marks[i][1]) return i;
    }
    return marks.length - 1;
  }
  measure();
  ScrollTrigger.addEventListener("refresh", measure);

  // Loading builds Axo in the middle of the screen, then hands over to the hero.
  const fresh = !location.hash && scrollY < 5;
  const intro = { grow: fresh ? 0 : 1, centre: fresh ? 1 : 0 };
  const eye = { open: 1 };
  const look = { x: 0, y: 0 };
  const mouse = { x: 0, y: 0, power: 0, on: 0 };
  const cursor = { x: 0, y: 0 };
  const blink = () =>
    gsap.to(eye, { open: 0, duration: 0.09, yoyo: true, repeat: 1, ease: "power1.inOut" });

  const show = gsap.timeline({ defaults: { ease: "expo.out" } });
  if (fresh)
    show
      .to(intro, { grow: 1, duration: 1.7, ease: "power2.inOut" })
      .call(blink)
      .call(blink, null, "+=0.28")
      .to(intro, { centre: 0, duration: 1.3, ease: "power3.inOut" }, "+=0.2");
  const open = fresh ? "-=0.75" : 0;
  show
    .fromTo(".art", { opacity: 0 }, { opacity: 1, duration: 1.6, ease: "none" }, open)
    .fromTo("header", { autoAlpha: 0, y: -20 }, { autoAlpha: 1, y: 0, duration: 0.9 }, "<0.1")
    .set(".lead", { visibility: "visible" }, "<")
    .from(".hero .rise", { yPercent: 130, rotation: 5, duration: 1.2, stagger: 0.07 }, "<")
    .from(".hero [data-rise]", { opacity: 0, y: 30, duration: 0.9, stagger: 0.09 }, "<0.35");
  (function again() {
    gsap.delayedCall(2.5 + Math.random() * 4, () => {
      blink();
      again();
    });
  })();

  addEventListener(
    "pointermove",
    (e) => {
      // a finger never leaves, so it would keep pushing the grains away
      if (e.pointerType === "touch") return;
      mouse.x = (e.clientX / innerWidth) * 2 - 1;
      mouse.y = 1 - (e.clientY / innerHeight) * 2;
      mouse.on = 1;
    },
    { passive: true },
  );
  root.addEventListener("pointerleave", () => (mouse.on = 0));

  const mix = (a, b, k) => a + (b - a) * k;
  let pos = fresh ? 0 : position(scrollY);
  gsap.ticker.add((time, ms) => {
    const follow = (rate) => 1 - Math.exp((-Math.min(ms, 60) / 1000) * rate);
    pos = intro.grow < 1 ? intro.grow : mix(pos, position(scrollY), follow(9));
    const i = Math.min(Math.floor(pos), scenes.length - 2);
    const mixer = pos - i;
    const soft = mixer * mixer * (3 - 2 * mixer);
    const from = scenes[i];
    const to = scenes[i + 1];
    const small = innerWidth <= 800;
    const a = spot(from, small);
    const b = spot(to, small);
    // On phones a shape never crosses the text: it dissolves and gathers in its next gap.
    const jump = small && i > 0 && a[1] !== b[1];
    const go = jump ? Math.round(soft) : soft;
    const place = [
      mix(a[0], b[0], go) * (1 - intro.centre),
      mix(a[1], b[1], go) * (1 - intro.centre),
      mix(a[2], b[2], go),
    ];

    cursor.x = mix(cursor.x, mouse.x, follow(10));
    cursor.y = mix(cursor.y, mouse.y, follow(10));
    mouse.power = mix(mouse.power, mouse.on, follow(5));
    look.x = mix(look.x, clamp(mouse.x - place[0], -1, 1), follow(4));
    look.y = mix(look.y, clamp(mouse.y - place[1], -1, 1), follow(4));
    // Only the face turns freely. Words and icons stay flat enough to read.
    const facing = (from.shape.eyes ? 1 - soft : 0) + (to.shape.eyes ? soft : 0);
    const swing = 0.16 + 0.4 * facing;
    const box = $("#tour").getBoundingClientRect();
    const signing = clamp((-box.top / (box.height - innerHeight) - 0.65) / 0.14);
    const turn = [
      look.x * swing + Math.sin(time * 0.5) * 0.07,
      look.y * -swing * 0.6 + Math.cos(time * 0.4) * 0.04,
    ];
    // The text on the phone gets the same camera as the grains around it.
    const unit = (place[2] * canvas.clientHeight) / 2;
    const shown = clamp(Math.min(pos - 1.6, 5.3 - pos) * 4);
    stage.style.visibility = shown ? "visible" : "hidden";
    if (shown) {
      const x = ((place[0] + 1) / 2) * canvas.clientWidth;
      const y = ((1 - place[1]) / 2) * canvas.clientHeight;
      stage.style.opacity = shown;
      stage.style.setProperty("--b", `${unit / 400}px`);
      stage.style.transform = `translate(${x}px, ${y}px) perspective(${unit * 3.2}px) rotateX(${turn[1]}rad) rotateY(${turn[0]}rad)`;
    }
    field.draw({
      from: from.shape,
      to: to.shape,
      mixer,
      place,
      light: mix(from.light, to.light, soft) * (jump ? Math.abs(1 - 2 * soft) ** 1.5 : 1),
      time,
      // the reader line runs down the fingerprint; 2 keeps it off
      scan: pos > 3.6 && pos < 4.5 && signing > 0 ? 0.72 - signing * 1.44 : 2,
      eye: [look.x * 0.07 * facing, look.y * 0.07 * facing, eye.open],
      turn,
      mouse: [cursor.x, cursor.y, mouse.power],
    });
  });
}
