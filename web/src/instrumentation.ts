/** The "keeper": checks the chain every few seconds so reminder emails fire with no browser open. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { sweep } = await import("./lib/server/notify");
    console.log("[keeper] watching the chain for due emails");
    setInterval(() => void sweep().catch(console.error), 3000);
  }
}
