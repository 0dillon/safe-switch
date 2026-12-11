import { GrassHills } from "./GrassHills";

/** Blue backdrop for the app screens: content first, grass underneath so it never covers a control. */
export function Stage({ children }: { children: React.ReactNode }) {
  return (
    <section className="on-blue relative min-h-[calc(100vh-4.25rem)] overflow-hidden pb-[clamp(220px,28vw,420px)]">
      <div className="relative z-10 mx-auto max-w-5xl px-4 py-10">{children}</div>
      <GrassHills className="-bottom-12" />
    </section>
  );
}
