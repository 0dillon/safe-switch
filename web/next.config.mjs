export default {
  turbopack: { root: import.meta.dirname },
  // The home page is the static page in public/landing. beforeFiles makes it win over app/page.tsx.
  rewrites: async () => ({ beforeFiles: [{ source: "/", destination: "/landing/index.html" }] }),
};
