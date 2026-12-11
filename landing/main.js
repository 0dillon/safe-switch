// Where the web app lives. Change this one line when deploying.
const APP_URL = "http://localhost:3000";

(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
  // Calls back with true/false as the element enters and leaves the screen.
  const watch = (el, cb, threshold = 0) => new IntersectionObserver(([e]) => cb(e.isIntersecting), { threshold }).observe(el);

  $$("[data-app]").forEach((a) => (a.href = APP_URL + a.dataset.app));

  /* ── Reveal on scroll ── */
  const reveal = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("in");
        reveal.unobserve(e.target);
      }),
    { threshold: 0.08 },
  );
  $$(".reveal").forEach((el) => reveal.observe(el));

  /* ── Marquee: duplicate so the loop is seamless ── */
  const track = $("#track");
  track.innerHTML += track.innerHTML;

  /* ── Menu ── */
  const menu = $("#menu"), links = $("#links");
  const setMenu = (open) => {
    links.classList.toggle("open", open);
    menu.setAttribute("aria-expanded", open);
  };
  menu.addEventListener("click", () => setMenu(!links.classList.contains("open")));
  links.addEventListener("click", () => setMenu(false));
  addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));
  addEventListener("pointerdown", (e) => !e.target.closest("#nav") && setMenu(false));

  /* ── Scroll-linked effects, at most once per frame ── */
  const progress = $("#progress"), story = $("#how"), pin = $("#pin"), heroCopy = $("#heroCopy");
  const sections = $$('a[href^="#"]', links).map((a) => ({ a, el: $(a.getAttribute("href")) }));
  let queued = false;

  function onScroll() {
    queued = false;
    const y = scrollY, vh = innerHeight;
    progress.style.transform = `scaleX(${clamp(y / (document.documentElement.scrollHeight - vh))})`;

    // The headline sinks gently into the field as you leave it.
    if (!reduced && y < vh) {
      heroCopy.style.transform = `translateY(${y * 0.1}px)`;
      heroCopy.style.opacity = clamp(1 - (y - vh * 0.15) / (vh * 0.65));
    }

    const s = story.getBoundingClientRect();
    const p = clamp(-s.top / (s.height - vh));
    const stage = p < 0.36 ? 0 : p < 0.72 ? 1 : 2;
    pin.dataset.stage = stage;
    // Days 1-30 while checking in, a 7-day grace period (31-37), released on day 38.
    const day = stage === 0 ? 1 + Math.round((p / 0.36) * 29) : stage === 1 ? Math.min(37, 31 + Math.floor(((p - 0.36) / 0.36) * 7)) : 38;
    $("#day").textContent = day;
    $("#dayState").textContent = stage === 0 ? "All is well" : stage === 1 ? `Grace: day ${day - 30} of 7` : "Envelopes open";
    $("#ring").style.strokeDashoffset = stage === 0 ? 100 - (day / 30) * 100 : stage === 1 ? 100 - ((day - 30) / 7) * 100 : 0;

    for (const { a, el } of sections) {
      const r = el.getBoundingClientRect();
      a.classList.toggle("on", r.top < vh / 2 && r.bottom > vh / 2);
    }
  }
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(onScroll);
  };
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", schedule);
  onScroll();

  /* ── Dashboard illustration ── */
  const mock = $("#mock"), timeline = $(".timeline"), checkIn = $("#checkIn");
  const WHEN = [
    { note: "Next check-in in 30 days", badge: "● Active", active: "1" },
    { note: "You missed a check-in. 6 days left to say you're okay.", badge: "● Grace period", active: "1" },
    { note: "The grace period has passed. Envelopes can be opened.", badge: "● Unlocked", active: "0" },
  ];
  const MAIL = {
    warn: { cls: "warn", subject: "Are you okay? Please check in", to: "chidi@example.com", body: "You missed your check-in. Your envelopes stay sealed for 7 more days." },
    release: [
      ["Amaka", "amaka@example.com"],
      ["Mum", "mum@example.com"],
      ["Femi", "femi@example.com"],
    ].map(([name, to]) => ({ cls: "release", subject: `${name}, an envelope is waiting for you`, to, body: "Open your claim link and connect your wallet." })),
  };

  function setWhen(when) {
    mock.dataset.when = when;
    timeline.dataset.when = when;
    $$("button", timeline).forEach((b) => b.setAttribute("aria-pressed", +b.dataset.when === when));
    $("#welcomeNote").textContent = WHEN[when].note;
    $("#badge").textContent = WHEN[when].badge;
    $("#statActive").textContent = WHEN[when].active;
    checkIn.disabled = when === 2;

    const mails = when === 0 ? [] : when === 1 ? [MAIL.warn] : [...MAIL.release, MAIL.warn];
    $("#mailCount").textContent = mails.length;
    $("#mailCount").hidden = !mails.length;
    $("#mails").innerHTML = mails.length
      ? mails.map((m, i) => `<li class="${m.cls}" style="animation-delay:${i * 0.08}s"><b>${m.subject}</b><span>To ${m.to}</span><p>${m.body}</p></li>`).join("")
      : '<li class="empty">Nothing to send. You\'re checking in.</li>';
  }

  function setTab(tab) {
    mock.dataset.view = tab;
    $$("[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === tab));
    $("#appTitle").textContent = { home: "Account Overview", deeds: "Tokenized Valuables", mail: "Live Email Outbox" }[tab];
  }

  // Plays by itself until someone touches it.
  let touched = false, mockVisible = false;
  watch(mock, (v) => (mockVisible = v), 0.35);
  const demo = reduced ? 0 : setInterval(() => mockVisible && !touched && setWhen((+mock.dataset.when + 1) % 3), 4200);
  const takeOver = () => {
    touched = true;
    clearInterval(demo);
  };
  for (const el of [mock, timeline]) el.addEventListener("pointerdown", takeOver);
  for (const el of [mock, timeline]) el.addEventListener("keydown", takeOver);
  $$("button", timeline).forEach((b) => b.addEventListener("click", () => (takeOver(), setWhen(+b.dataset.when))));
  $$("[data-tab]").forEach((b) => b.addEventListener("click", () => (takeOver(), setTab(b.dataset.tab))));
  let toastTimer;
  checkIn.addEventListener("click", () => {
    takeOver();
    const late = mock.dataset.when === "1";
    setWhen(0);
    $("#toast").textContent = late ? "✓ Welcome back. Still sealed." : "✓ Checked in. 30 more days.";
    $("#toast").classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 2400);
  });
  setWhen(0);

  /* ── Envelope picker ── */
  const PEOPLE = [
    { name: "Amaka", letter: "“The little plot in Lekki is yours. Build the house we drew.”", items: ["40% of the funds", "Land deed", "A video"] },
    { name: "Mum", letter: "“You gave me everything first. This one is for your rest.”", items: ["35% of the funds", "A voice note"] },
    { name: "Femi", letter: "“The guitar is yours. You always played it better anyway.”", items: ["25% of the funds", "A letter"] },
  ];
  const envelope = $("#envelope"), tabs = $$("[data-person]");
  let swap;
  function show(i) {
    const p = PEOPLE[i];
    $("#envFor").textContent = `For ${p.name}`;
    $("#envLetter").textContent = p.letter;
    $("#envItems").replaceChildren(...p.items.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
  }
  tabs.forEach((tab) =>
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.setAttribute("aria-selected", t === tab));
      const wait = envelope.classList.contains("open") && !reduced ? 1050 : 0;
      envelope.classList.remove("open");
      clearTimeout(swap);
      swap = setTimeout(() => {
        show(+tab.dataset.person);
        envelope.classList.add("open");
      }, wait);
    }),
  );
  show(0);
  let opened = false;
  watch(envelope, (v) => {
    if (!v || opened) return;
    opened = true;
    swap = setTimeout(() => envelope.classList.add("open"), 350);
  }, 0.7);

  /* ── Cards: grass parallax ── */
  $$("[data-tile]").forEach((tile) => {
    const img = $("img", tile);
    tile.addEventListener("pointermove", (e) => {
      const r = tile.getBoundingClientRect();
      img.style.transform = `translate(${-((e.clientX - r.left) / r.width - 0.5) * 3}rem, ${-((e.clientY - r.top) / r.height - 0.5)}rem)`;
    });
    tile.addEventListener("pointerleave", () => (img.style.transform = ""));
  });

  /* ── Discs: two sprung discs joined by a rigid rod ── */
  const scene = $("#discs"), els = $$(".d", scene), rod = $(".rod", scene);
  const home = [{ x: -5, y: -3.4 }, { x: 5, y: 3.4 }]; // rem from centre
  const discs = home.map((h) => ({ ...h, vx: 0, vy: 0 }));
  const length = Math.hypot(home[1].x - home[0].x, home[1].y - home[0].y);
  const mouse = { x: 0, y: 0, near: false, held: -1 };
  const at = (e) => {
    const r = scene.getBoundingClientRect(), u = rem();
    mouse.x = (e.clientX - r.left - r.width / 2) / u;
    mouse.y = (e.clientY - r.top - r.height / 2) / u;
    mouse.near = Math.hypot(mouse.x, mouse.y) < 20;
  };
  scene.addEventListener("pointermove", at);
  scene.addEventListener("pointerleave", () => (mouse.near = false));
  els.forEach((el, i) => {
    el.addEventListener("pointerdown", (e) => {
      el.setPointerCapture(e.pointerId);
      at(e);
      mouse.held = i;
    });
    el.addEventListener("pointerup", () => (mouse.held = -1));
    el.addEventListener("pointercancel", () => (mouse.held = -1));
  });
  let discsVisible = false;
  watch(scene, (v) => (discsVisible = v));
  requestAnimationFrame(function physics() {
    requestAnimationFrame(physics);
    if (!discsVisible) return;
    discs.forEach((d, i) => {
      if (mouse.held === i) {
        d.vx = mouse.x - d.x;
        d.vy = mouse.y - d.y;
      } else {
        d.vx = (d.vx + (home[i].x - d.x) * 0.02 + (mouse.near ? (mouse.x - d.x) * 0.006 : 0)) * 0.9;
        d.vy = (d.vy + (home[i].y - d.y) * 0.02 + (mouse.near ? (mouse.y - d.y) * 0.006 : 0)) * 0.9;
      }
      d.x += d.vx;
      d.y += d.vy;
    });
    const [a, b] = discs;
    const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1;
    const off = (dist - length) / dist;
    const share = mouse.held === 0 ? 0 : mouse.held === 1 ? 1 : 0.5;
    a.x += dx * off * share;
    a.y += dy * off * share;
    b.x -= dx * off * (1 - share);
    b.y -= dy * off * (1 - share);
    els.forEach((el, i) => (el.style.transform = `translate(${discs[i].x}rem, ${discs[i].y}rem)`));
    rod.style.transform = `translate(${a.x}rem, ${a.y}rem) rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad)`;
  });

  /* ── Voice note ── */
  const wave = $("#wave"), play = $("#play");
  const bars = Array.from({ length: 48 }, (_, i) => {
    const bar = document.createElement("i");
    bar.style.setProperty("--h", 14 + Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.21)) * 62);
    return wave.appendChild(bar);
  });
  let at01 = 0.3, playing = false;
  const scrub = (x) => {
    at01 = x;
    const head = Math.round(x * (bars.length - 1));
    bars.forEach((bar, i) => {
      bar.classList.toggle("on", i <= head);
      bar.classList.toggle("peak", playing && Math.abs(i - head) < 3);
    });
    $("#voiceTime").textContent = `0:${String(Math.round(x * 48)).padStart(2, "0")}`;
  };
  const setPlaying = (on) => {
    playing = on;
    play.textContent = on ? "❚❚" : "▶";
    play.setAttribute("aria-label", on ? "Pause the example" : "Play the example");
    scrub(at01);
  };
  play.addEventListener("click", () => setPlaying(!playing));
  const seek = (e) => {
    const r = wave.getBoundingClientRect();
    scrub(clamp((e.clientX - r.left) / r.width));
  };
  wave.addEventListener("pointermove", seek);
  wave.addEventListener("pointerdown", seek);
  scrub(at01);
  setInterval(() => {
    if (!playing) return;
    if (at01 >= 1) return setPlaying(false), scrub(0);
    scrub(Math.min(1, at01 + 0.008));
  }, 80);

  /* ── Message fingerprint ── */
  const input = $("#hashIn"), output = $("#hashOut");
  let shown = "";
  async function fingerprint() {
    if (!crypto.subtle) return (output.textContent = "Open over https or localhost to compute fingerprints.");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input.value));
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    output.innerHTML = [...hex].map((c, i) => `<b${shown && shown[i] !== c ? ' class="changed"' : ""}>${c}</b>`).join("");
    shown = hex;
  }
  input.addEventListener("input", fingerprint);
  fingerprint();

  /* ── FAQ: one open at a time ── */
  const items = $$(".item");
  items.forEach((item) =>
    $("button", item).addEventListener("click", () => {
      const open = !item.classList.contains("open");
      items.forEach((other) => {
        other.classList.toggle("open", other === item && open);
        $("button", other).setAttribute("aria-expanded", other === item && open);
      });
    }),
  );
})();
