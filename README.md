# kika-API

## Rebuilding the public site

The public site (kika-app) is pre-rendered at build time. After an admin saves or deletes something the site shows, the API calls a Vercel Deploy Hook so the site is built again.

1. In the **kika-app** Vercel project: Settings > Git > Deploy Hooks, create a hook for the `main` branch.
2. In the **kika-API** Vercel project: add the environment variable `DEPLOY_HOOK_URL` (Production) with that URL. It is a secret: anyone who has it can start a build.
3. Redeploy the API so it picks the variable up.

Without `DEPLOY_HOOK_URL` nothing is called (local, previews, tests). A failed call is only logged; the admin's save is never refused because of it. Each save starts one build, so a burst of saves queues several builds; the last one has the final content.
