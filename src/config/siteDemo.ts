/*
 * The Demo of the website (domusui.pages.dev/demo/). It is this same app, built
 * with `vite build --mode site-demo`: it opens straight on the example home and
 * "Connect your home" leads to the installation on the website. Inside Home
 * Assistant there is no Demo (setupJourney.ts).
 */

export const IS_SITE_DEMO = import.meta.env.MODE === 'site-demo';

/** Where the website serves the Demo; the router works under it. */
export const SITE_DEMO_BASENAME = '/demo';

/** The installation steps of the website, for "Connect your home" in the Demo. */
export function siteInstallUrl(locale: string) {
  return locale === 'en' ? '/en/#install' : '/#install';
}
