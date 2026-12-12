import { useEffect, useRef } from "react";

// Limit mobile drawing to visible cards. The soft current and grains share a path.
export function Flow() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const points = Array.from({ length: 2400 }, () => [
      Math.random(),
      Math.random(),
      Math.random(),
    ]);
    let visible = false,
      frame = 0,
      last = -1000,
      time = 0;
    function schedule() {
      if (!frame && visible && !document.hidden)
        frame = requestAnimationFrame(draw);
    }
    function draw(now: number) {
      frame = 0;
      if (!visible || document.hidden) return;
      if (!reduce.matches && now - last < 32) {
        schedule();
        return;
      }
      time += Math.min(now - last, 60) * 0.0006;
      last = now;
      const w = canvas.width,
        h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const center = (u: number) =>
        h *
        (1.6 -
          u * 1.3 +
          0.12 * Math.sin(6 * u - time) +
          0.07 * Math.cos(11 * u + time * 0.62));
      const gradient = ctx.createLinearGradient(0, -h * 0.65, 0, h * 0.65);
      for (const [i, color] of [
        "#0042db00",
        "#0055ddaa",
        "#37cfff",
        "#005fe2ba",
        "#0031af00",
      ].entries())
        gradient.addColorStop(i / 4, color);
      ctx.globalAlpha = 1;
      ctx.fillStyle = gradient;
      for (let x = 0; x < w; x += 2) {
        ctx.setTransform(1, 0, 0, 1, x, center(x / w));
        ctx.fillRect(0, -h, 2, 2 * h);
      }
      ctx.resetTransform();
      ctx.fillStyle = "#beffff";
      for (const [a, b, c] of points) {
        const u = (a + time * (0.028 + 0.028 * b)) % 1;
        const offset = Math.cos(b * 6.28 + u * 4 - time) * c;
        ctx.globalAlpha = (1 - Math.abs(offset)) * 0.65;
        ctx.fillRect(w * u, center(u) + h * 0.52 * offset, 1.1 + b, 1.1 + b);
      }
      if (!reduce.matches) schedule();
    }
    const size = new ResizeObserver(() => {
      const ratio = Math.min(2, devicePixelRatio);
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
      last = -1000;
      schedule();
    });
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    observer.observe(canvas);
    size.observe(canvas);
    document.addEventListener("visibilitychange", schedule);
    reduce.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      observer.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      reduce.removeEventListener("change", schedule);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" />;
}
