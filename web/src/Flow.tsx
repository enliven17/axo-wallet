import { useEffect, useRef } from "react";

// Bake the light scattering into two textures, then advect individual grains
// along the same curves. No readback or gradient allocations in the frame loop.
function path(u: number, layer: number) {
  return layer === 0
    ? 0.98 -
        0.59 * u +
        0.18 * Math.sin(5.7 * u - 0.65) +
        0.07 * Math.sin(10 * u)
    : 0.94 - 0.48 * u + 0.21 * Math.cos(5.3 * u + 0.8);
}
function widthAt(u: number, layer: number) {
  return 0.055 + 0.115 * (0.5 + 0.5 * Math.sin(9 * u + layer * 3));
}
function texture(layer: number) {
  const tile = document.createElement("canvas");
  tile.width = 896;
  tile.height = 512;
  const ctx = tile.getContext("2d")!;
  const im = ctx.createImageData(tile.width, tile.height);
  const bell = (x: number) => Math.exp(-x * x);
  for (let x = 0; x < tile.width; x++) {
    const u = x / tile.width;
    const center = path(u, layer),
      spread = widthAt(u, layer);
    for (let y = 0; y < tile.height; y++) {
      const z = (y / tile.height - center) / spread;
      const k = 1 + (0.5 - Math.random()) * 0.4;
      const core = bell(z * 1.8),
        halo = bell(z * 0.57),
        fold = bell((z - 0.75) * 3);
      const i = (y * tile.width + x) * 4;
      im.data[i] = k * (layer ? 6 : 45) * core;
      im.data[i + 1] = k * ((layer ? 70 : 184) * core + 32 * halo + 26 * fold);
      im.data[i + 2] = k * (128 * halo + 98 * core + 54 * fold);
      im.data[i + 3] = 255;
    }
  }
  ctx.putImageData(im, 0, 0);
  return tile;
}
let textures: HTMLCanvasElement[] | undefined;
export function Flow() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const light = (textures ??= [texture(0), texture(1)]);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const count = 4600;
    const dots = Float32Array.from({ length: count * 4 }, () => Math.random());
    let visible = false,
      frame = 0,
      last = 0,
      time = 0;
    function schedule() {
      if (!frame && visible && !document.hidden)
        frame = requestAnimationFrame(draw);
    }
    function draw(now: number) {
      frame = 0;
      if (!visible || document.hidden || !ctx) return;
      if (!reduce.matches && now - last < 32) {
        schedule();
        return;
      }
      time += Math.min(now - last, 60) * 0.00048;
      last = now;
      const w = canvas.width,
        h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (let layer = 1; layer >= 0; layer--) {
        const phase = time * (layer ? -0.75 : 1);
        const top = (-0.15 + 0.065 * Math.sin(phase * 1.24)) * h;
        const left = (-0.17 + 0.115 * Math.sin(phase)) * w;
        const height = h * (1.32 + 0.065 * Math.cos(phase * 0.8));
        const width = w * 1.34;
        ctx.globalAlpha = layer ? 0.81 : 0.94;
        ctx.drawImage(light[layer], left, top, width, height);
        ctx.fillStyle = layer ? "#66baff" : "#b2faff";
        for (let i = layer * 4; i < dots.length; i += 8) {
          const u = (dots[i] + time * (0.039 + 0.027 * dots[i + 1])) % 1;
          const x = left + u * width;
          if (x < 0 || x > w) continue;
          const phaseOffset = 6.283 * dots[i + 2] + u * 6 - time;
          const distance = Math.sin(phaseOffset) * dots[i + 3] ** 1.5;
          const y =
            top +
            height * (path(u, layer) + widthAt(u, layer) * distance * 1.9);
          const size = 0.75 + dots[i + 1] * 1.1;
          ctx.globalAlpha =
            (1 - Math.abs(distance)) * (0.18 + 0.21 * dots[i + 2]);
          ctx.fillRect(x, y, size, size);
        }
      }
      if (!reduce.matches) schedule();
    }
    const size = new ResizeObserver(() => {
      const ratio = Math.min(2, devicePixelRatio);
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
      last = 0;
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
