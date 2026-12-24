import {
  adsenseClient,
  CONSENT_REQUIRED_REGIONS,
  gaMeasurementId,
} from "@/lib/googleConfig";
import { ADSENSE_STATUS_KEY } from "@/lib/adBlock";
import { buildGoogleTagsScript } from "@/lib/googleTagsScript";
import { PageViewTracker } from "./PageViewTracker";

/**
 * One inline script in <head> sets consent defaults (honouring Global
 * Privacy Control), configures GA4 and loads Google's scripts. See
 * lib/googleTagsScript.ts for the order and the reasons behind it.
 */
export function GoogleTags() {
  if (!gaMeasurementId && !adsenseClient) return null;
  const script = buildGoogleTagsScript({
    gaMeasurementId,
    adsenseClient,
    consentRequiredRegions: CONSENT_REQUIRED_REGIONS,
    adsenseStatusKey: ADSENSE_STATUS_KEY,
  });
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}

/** Sends page views; lives in <body> because it is a client component. */
export function GoogleAnalyticsPageViews() {
  return gaMeasurementId ? <PageViewTracker /> : null;
}
