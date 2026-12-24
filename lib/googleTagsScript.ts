// Builds the inline <head> script that sets up Google Consent Mode, GA4 and
// AdSense. It has no imports so the tests can run it in a sandbox.

export interface GoogleTagsConfig {
  gaMeasurementId?: string;
  adsenseClient?: string;
  /** Regions where consent starts denied until the visitor answers. */
  consentRequiredRegions: string[];
  /** Key on window where the AdSense loader records its status. */
  adsenseStatusKey: string;
}

const consentDenied = {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  analytics_storage: "denied",
};
const consentGranted = {
  ad_storage: "granted",
  ad_user_data: "granted",
  ad_personalization: "granted",
  analytics_storage: "granted",
};

/**
 * The script runs, in this order:
 * 1. Sets Google Consent Mode defaults. EEA, UK and Switzerland start with
 *    cookies denied until the visitor answers Google's consent message
 *    (configured in AdSense). Everywhere else starts granted, unless the
 *    browser sends Global Privacy Control, which counts as an opt-out.
 *    The check has to happen here: by the time a React effect runs, Google's
 *    scripts could already have read the defaults.
 * 2. Configures GA4 without automatic page views. PageViewTracker sends them
 *    without the query string, so numbers in shareable links stay private.
 * 3. Loads Google's scripts. Adding them from here, rather than as <script>
 *    tags, guarantees they never run before the consent defaults exist.
 */
export function buildGoogleTagsScript(config: GoogleTagsConfig): string {
  const lines = [
    "window.dataLayer=window.dataLayer||[];",
    "function gtag(){dataLayer.push(arguments);}",
    "var privacySignal=!!(window.navigator&&window.navigator.globalPrivacyControl===true);",
    `gtag("consent","default",${JSON.stringify({
      ...consentDenied,
      region: config.consentRequiredRegions,
      wait_for_update: 500,
    })});`,
    `gtag("consent","default",privacySignal?${JSON.stringify(consentDenied)}:${JSON.stringify(consentGranted)});`,
    // With ad storage denied, this also strips ad click identifiers.
    'if(privacySignal){gtag("set","ads_data_redaction",true);}',
    // statusKey records "loaded" or "failed" on window, so the ad blocker
    // notice can tell whether the AdSense script was blocked.
    'function loadScript(source,anonymous,statusKey){var element=document.createElement("script");element.async=true;element.src=source;if(anonymous)element.crossOrigin="anonymous";if(statusKey){window[statusKey]="loading";element.onload=function(){window[statusKey]="loaded"};element.onerror=function(){window[statusKey]="failed"}}document.head.appendChild(element);}',
  ];
  if (config.gaMeasurementId) {
    const gtagSource = `https://www.googletagmanager.com/gtag/js?id=${config.gaMeasurementId}`;
    lines.push(
      'gtag("js",new Date());',
      `gtag("config",${JSON.stringify(config.gaMeasurementId)},{send_page_view:false});`,
      `loadScript(${JSON.stringify(gtagSource)},false);`,
    );
  }
  if (config.adsenseClient) {
    const adsenseSource = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${config.adsenseClient}`;
    lines.push(
      `loadScript(${JSON.stringify(adsenseSource)},true,${JSON.stringify(config.adsenseStatusKey)});`,
    );
  }
  return lines.join("");
}
