// Shared by LogoIntro (client) and the root layout (server), so it must not live in a "use client" file.
export const INTRO_KEY = "edudops-intro";

/** Runs in <head> before the page paints, so the intro cover is up from the first frame (no flash of the page).
 *  Plays once per browser tab; ?intro in the address plays it again; never for reduced-motion users. */
export const INTRO_INIT_SCRIPT = `try{var h=document.documentElement,q=location.search.indexOf("intro")>-1;if((q||!sessionStorage.getItem("${INTRO_KEY}"))&&!matchMedia("(prefers-reduced-motion: reduce)").matches){h.dataset.intro="1";window.__introT=performance.now()}}catch(e){}`;
