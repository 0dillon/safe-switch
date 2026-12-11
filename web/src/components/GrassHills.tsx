"use client";

import { useEffect, useRef, useState } from "react";

const CLIP =
  "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261204_012027_448324b2-f1f7-48a8-8981-0699adc017d7.mp4";
const STILL =
  "https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261204_011841_525d6bab-30c3-4351-8bc6-64494d1c6e19.png&w=1600&q=88";

const VERTEX = `attribute vec2 p; varying vec2 uv;
void main() { uv = vec2(p.x + 1.0, 1.0 - p.y) / 2.0; gl_Position = vec4(p, 0.0, 1.0); }`;

// Keys out the flat blue and clamps leftover blue so no fringe remains. Output is premultiplied.
const FRAGMENT = `precision mediump float; varying vec2 uv; uniform sampler2D a; uniform sampler2D b; uniform float t;
void main() {
  vec3 c = mix(texture2D(a, uv).rgb, texture2D(b, uv).rgb, t);
  float m = max(c.r, c.g);
  float alpha = 1.0 - smoothstep(0.05, 0.26, c.b - m);
  c.b = min(c.b, m + 0.02);
  gl_FragColor = vec4(c * alpha, alpha);
}`;

/** Rolling grass whose wind follows the cursor, drawn from stored video frames. */
export function GrassHills({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true });
    if (!gl) return setUnsupported(true);

    let stopped = false;
    let raf = 0;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return setUnsupported(true);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(gl.getUniformLocation(program, "a"), 0);
    gl.uniform1i(gl.getUniformLocation(program, "b"), 1);
    const mixAt = gl.getUniformLocation(program, "t");

    const texture = (source: TexImageSource) => {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      for (const [k, v] of [
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      ]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return tex;
    };

    let still: WebGLTexture | null = null;
    let frames: WebGLTexture[] = [];
    const target = { x: 0.5, y: 0.5 };
    const eased = { x: 0.5, y: 0.5 };
    const onMove = (e: PointerEvent) => {
      target.x = e.clientX / window.innerWidth;
      target.y = e.clientY / window.innerHeight;
    };
    window.addEventListener("pointermove", onMove);

    function draw(now: number) {
      eased.x += (target.x - eased.x) * 0.06;
      eased.y += (target.y - eased.y) * 0.06;
      let a = still;
      let b = still;
      let t = 0;
      if (frames.length > 1) {
        const s = now / 1000;
        const sway = 0.09 * (Math.sin(s * 0.9) * 0.65 + Math.sin(s * 2.1) * 0.35);
        const at = Math.min(1, Math.max(0, eased.x + sway)) * (frames.length - 1);
        const i = Math.min(frames.length - 2, Math.floor(at));
        a = frames[i];
        b = frames[i + 1];
        t = at - i;
      }
      if (a && b) {
        gl!.activeTexture(gl!.TEXTURE0);
        gl!.bindTexture(gl!.TEXTURE_2D, a);
        gl!.activeTexture(gl!.TEXTURE1);
        gl!.bindTexture(gl!.TEXTURE_2D, b);
        gl!.uniform1f(mixAt, t);
        gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
      }
      if (!reduced) canvas.style.transform = `translate(${(0.5 - eased.x) * 24}px, ${(0.5 - eased.y) * 10}px)`;
      if (!reduced || !a) raf = requestAnimationFrame(draw);
    }

    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      if (stopped) return;
      gl.activeTexture(gl.TEXTURE0);
      still = texture(image);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    };
    image.src = STILL;

    async function cacheClip() {
      const video = document.createElement("video");
      video.crossOrigin = "anonymous";
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      const next = (event: string) =>
        new Promise<void>((resolve, reject) => {
          video.addEventListener(event, () => resolve(), { once: true });
          video.addEventListener("error", () => reject(new Error("Grass clip failed to load")), { once: true });
        });
      const loaded = next("loadeddata");
      video.src = CLIP;
      await loaded;
      const scale = window.innerWidth < 900 ? 960 : 1440;
      const buffer = document.createElement("canvas");
      buffer.width = scale;
      buffer.height = Math.round((scale * 617) / 1440);
      const ctx = buffer.getContext("2d")!;
      const out: WebGLTexture[] = [];
      for (let at = 0.01; at < video.duration && !stopped; at += 0.12) {
        const seeked = next("seeked");
        video.currentTime = at;
        await seeked;
        ctx.drawImage(video, 0, 0, buffer.width, buffer.height);
        gl!.activeTexture(gl!.TEXTURE0);
        out.push(texture(buffer));
      }
      if (!stopped) frames = out;
    }
    if (!reduced) cacheClip().catch((e) => console.warn(e.message));

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      for (const tex of frames) gl.deleteTexture(tex);
    };
  }, []);

  const box = `pointer-events-none absolute left-1/2 w-[max(calc(100%+40px),760px)] -translate-x-1/2 ${className}`;
  return (
    <div className={box} aria-hidden="true">
      {unsupported ? (
        <div className="h-40 bg-gradient-to-t from-emerald-800 via-emerald-600 to-transparent" />
      ) : (
        <canvas ref={ref} width={1440} height={617} className="block aspect-[1440/617] w-full" />
      )}
    </div>
  );
}
