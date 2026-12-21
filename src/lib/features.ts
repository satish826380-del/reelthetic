/**
 * Feature flags the browser code needs. They are environment variables read on the server by each page
 * (src/app/.../page.tsx) and set here by Root before anything draws.
 *
 *   dashboard  NEW_DASHBOARD=true: signed-in users get the credits dashboard at /app; the old editor is hidden
 *              (still at /editor) and loses its Export and server-render buttons.
 */
export const features = { dashboard: false };
