export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { getAuthRepository } = await import("./lib/db/connection");
  getAuthRepository();
}
