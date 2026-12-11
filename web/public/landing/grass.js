// Grass hills whose wind follows the cursor: stored video frames, blue keyed out in a small shader.
(() => {
  const CDN = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/";
  const IMG = (file, w) => `https://images.higgs.ai/?default=1&output=webp&url=${encodeURIComponent(CDN + file)}&w=${w}&q=88`;
  const CLIP = CDN + "hf_20261204_012027_448324b2-f1f7-48a8-8981-0699adc017d7.mp4";
  const STILL = IMG("hf_20261204_011841_525d6bab-30c3-4351-8bc6-64494d1c6e19.png", 1600);
  const CARD = {
    hill: IMG("hf_20261204_011352_4b303e86-b02b-4b54-b032-b156a30b93df.png", 1600),
    close: IMG("hf_20261204_011418_dc4d707b-fbde-44d3-8e67-c8d60191cc44.png", 1800),
  };
  for (const img of document.querySelectorAll("img[data-grass]")) img.src = CARD[img.dataset.grass];

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const VERT = "attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x+1.,1.-p.y)/2.;gl_Position=vec4(p,0.,1.);}";
  const FRAG = `precision mediump float;varying vec2 uv;uniform sampler2D a,b;uniform float t;
void main(){vec3 c=mix(texture2D(a,uv).rgb,texture2D(b,uv).rgb,t);float m=max(c.r,c.g);
float al=1.-smoothstep(.05,.26,c.b-m);c.b=min(c.b,m+.02);gl_FragColor=vec4(c*al,al);}`;

  let still = null;
  let frames = []; // ImageBitmaps, shared by every hill

  function hill(canvas) {
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true });
    if (!gl) return canvas.classList.add("fallback");
    const program = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return canvas.classList.add("fallback");
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(gl.getUniformLocation(program, "a"), 0);
    gl.uniform1i(gl.getUniformLocation(program, "b"), 1);
    const mix = gl.getUniformLocation(program, "t");

    const cache = new Map(); // textures are per context, created on first use
    const texture = (source) => {
      if (cache.has(source)) return cache.get(source);
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      cache.set(source, tex);
      return tex;
    };

    let visible = false;
    new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);

    return (now, pointer) => {
      if (!visible || !still) return;
      let a = still, b = still, t = 0;
      if (frames.length > 1) {
        const s = now / 1000;
        const sway = 0.09 * (Math.sin(s * 0.9) * 0.65 + Math.sin(s * 2.1) * 0.35);
        const at = Math.min(1, Math.max(0, pointer.x + sway)) * (frames.length - 1);
        const i = Math.min(frames.length - 2, Math.floor(at));
        a = frames[i];
        b = frames[i + 1];
        t = at - i;
      }
      gl.activeTexture(gl.TEXTURE0);
      const ta = texture(a);
      gl.activeTexture(gl.TEXTURE1);
      const tb = texture(b);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, ta);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, tb);
      gl.uniform1f(mix, t);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!reduced) canvas.style.transform = `translate(${(0.5 - pointer.x) * 24}px, ${(0.5 - pointer.y) * 10}px)`;
    };
  }

  const draws = [...document.querySelectorAll("canvas[data-hills]")].map(hill).filter(Boolean);
  const target = { x: 0.5, y: 0.5 };
  const pointer = { x: 0.5, y: 0.5 };
  addEventListener("pointermove", (e) => {
    target.x = e.clientX / innerWidth;
    target.y = e.clientY / innerHeight;
  });
  requestAnimationFrame(function loop(now) {
    pointer.x += (target.x - pointer.x) * 0.06;
    pointer.y += (target.y - pointer.y) * 0.06;
    for (const draw of draws) draw(now, pointer);
    requestAnimationFrame(loop);
  });

  const image = new Image();
  image.crossOrigin = "anonymous";
  image.onload = () => {
    still = image;
    if (draws.length) document.documentElement.classList.add("grass-ready");
  };
  image.onerror = () => document.querySelectorAll("canvas[data-hills]").forEach((c) => c.classList.add("fallback"));
  image.src = STILL;

  async function cacheClip() {
    const video = document.createElement("video");
    Object.assign(video, { crossOrigin: "anonymous", muted: true, playsInline: true, preload: "auto" });
    const next = (event) =>
      new Promise((resolve, reject) => {
        video.addEventListener(event, resolve, { once: true });
        video.addEventListener("error", () => reject(new Error("Grass clip failed to load")), { once: true });
      });
    const loaded = next("loadeddata");
    video.src = CLIP;
    await loaded;
    const width = innerWidth < 900 ? 720 : 1080; // smaller frames keep scrolling smooth
    const size = { resizeWidth: width, resizeHeight: Math.round((width * 617) / 1440), resizeQuality: "high" };
    const out = [];
    for (let at = 0.01; at < video.duration; at += 0.18) {
      const seeked = next("seeked");
      video.currentTime = at;
      await seeked;
      out.push(await createImageBitmap(video, size));
    }
    frames = out;
  }
  // Wait until the page has settled so the entrance animations stay smooth.
  if (!reduced) addEventListener("load", () => setTimeout(() => cacheClip().catch((e) => console.warn(e.message)), 1800));
})();
