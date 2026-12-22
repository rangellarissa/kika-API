const { PublicTables } = require("./constants");

// The public site (kika-app) is pre-rendered at build time, so after a change to
// what it shows, Vercel has to build it again. DEPLOY_HOOK_URL is the "Deploy Hook"
// of the kika-app project (Vercel > Settings > Git > Deploy Hooks). It is a secret:
// anyone with the URL can start a build. Without it nothing happens (local, previews, tests).

// Tables the site shows, plus the one that links images to a show.
const SiteTables = [...PublicTables, "exposicao_imagens"];

// A new image only appears on the site once something uses it, and that is saved
// (and triggers a build) afterwards; changing or deleting one can change the site at once.
const changesSite = (table, method) =>
  SiteTables.includes(table) && !(table === "imagem" && method === "POST");

// Never throws: a failed build trigger must not fail the admin's save, which already happened.
// It is awaited because Vercel may freeze the function as soon as the answer is sent.
async function rebuildSite(table, method) {
  const url = process.env.DEPLOY_HOOK_URL;
  if (!url || !changesSite(table, method)) return;

  try {
    const response = await fetch(url, { method: "POST", signal: AbortSignal.timeout(3000) });
    if (!response.ok) {
      console.error(`Deploy hook answered ${response.status} after ${method} ${table}`);
    }
  } catch (error) {
    console.error(`Deploy hook failed after ${method} ${table}:`, error.message);
  }
}

module.exports = { rebuildSite, changesSite, SiteTables };
