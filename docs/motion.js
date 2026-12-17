const steps = [...document.querySelectorAll(".steps a")];
if (
  window.gsap &&
  window.ScrollTrigger &&
  window.Lenis &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches
) {
  document.body.classList.remove("static");
  gsap.registerPlugin(ScrollTrigger);
  const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  if (!location.hash && scrollY < 5) {
    gsap
      .timeline({ defaults: { ease: "power3.out" } })
      .set(".splash", { display: "grid" })
      .from(".splash .brand", { scale: 0.85, opacity: 0, duration: 0.42 })
      .to(
        ".splash img",
        { rotate: 13, y: -8, yoyo: true, repeat: 1, duration: 0.18 },
        0.25,
      )
      .to(
        ".splash",
        { yPercent: -100, duration: 0.62, ease: "power3.inOut" },
        0.65,
      )
      .from(
        "nav,.intro>*",
        { opacity: 0, y: 22, duration: 0.58, stagger: 0.065 },
        0.97,
      )
      .from(".device", { opacity: 0, y: 60, rotation: 8, duration: 0.86 }, 1);
  }
  const track = {
    trigger: ".hero",
    start: "top top",
    end: "bottom top",
    scrub: true,
  };

  gsap.to(".phone", { rotation: -6, rotationY: 9, scrollTrigger: track });
  const tour = document.querySelector("#tour");
  const panels = gsap.utils.toArray(".panel"),
    texts = gsap.utils.toArray("article");
  gsap.to(".glow", {
    rotation: 32,
    scale: 1.2,
    scrollTrigger: {
      trigger: tour,
      start: "top bottom",
      end: "bottom top",
      scrub: true,
    },
  });
  const scenes = gsap.timeline({
    scrollTrigger: {
      trigger: tour,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => select(Math.round(self.progress * 2)),
    },
  });
  function select(active) {
    steps.forEach((el, i) => {
      el.classList.toggle("active", i === active);
      el.setAttribute("aria-current", String(i === active));
      texts[i].lastElementChild.setAttribute(
        "aria-hidden",
        String(i !== active),
      );
      panels[i].setAttribute("aria-hidden", String(i !== active));
    });
  }
  select(0);
  for (let i = 1; i < 3; i++) {
    const time = i - 0.63;
    scenes
      .to(
        panels[i - 1],
        { autoAlpha: 0, y: -32, duration: 0.18, ease: "power1.in" },
        time,
      )
      .fromTo(
        panels[i],
        { autoAlpha: 0, y: 42 },
        { autoAlpha: 1, y: 0, duration: 0.2, ease: "power1.out" },
        time + 0.095,
      );
  }
  scenes.to({}, { duration: 0.365 });
  function navigate(hash, instant = false) {
    const index = steps.findIndex((a) => a.hash === hash);
    if (index >= 0)
      lenis.scrollTo(
        tour.offsetTop + ((tour.offsetHeight - innerHeight) * index) / 2,
        { immediate: instant },
      );
    else if (document.getElementById(hash.slice(1)))
      lenis.scrollTo(hash, { immediate: instant });
  }
  document.querySelectorAll('a[href^="#"]').forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      history.pushState(null, "", a.hash);
      navigate(a.hash, e.detail === 0);
    }),
  );
  window.addEventListener("popstate", () =>
    navigate(location.hash || "#top", true),
  );
  if (location.hash) requestAnimationFrame(() => navigate(location.hash, true));
  gsap.from("#get > img", {
    y: 32,
    scale: 0.7,
    scrollTrigger: {
      trigger: "#get",
      scrub: true,
      start: "top bottom",
      end: "center center",
    },
  });
} else document.body.classList.add("static");
