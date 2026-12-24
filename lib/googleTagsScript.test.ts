import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { buildGoogleTagsScript } from "./googleTagsScript.ts";

const config = {
  gaMeasurementId: "G-TEST12345",
  adsenseClient: "ca-pub-1234567890123456",
  consentRequiredRegions: ["GB", "DE"],
  adsenseStatusKey: "__testAdsenseStatus",
};

/** Runs the head script in a fake browser and returns what it did. */
function runScript(navigatorValues: Record<string, unknown>) {
  const appendedScripts: Array<{ src: string }> = [];
  const sandbox: Record<string, unknown> = {
    navigator: navigatorValues,
    document: {
      createElement: () => ({}),
      head: {
        appendChild: (element: { src: string }) =>
          appendedScripts.push(element),
      },
    },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(buildGoogleTagsScript(config), sandbox);
  const dataLayer = (sandbox.dataLayer as ArrayLike<unknown>[]).map((entry) =>
    Array.from(entry),
  );
  const consentDefaults = dataLayer
    .filter((entry) => entry[0] === "consent" && entry[1] === "default")
    .map((entry) => entry[2] as Record<string, unknown>);
  return { dataLayer, consentDefaults, appendedScripts };
}

test("without Global Privacy Control, consent is granted outside listed regions", () => {
  const { consentDefaults, dataLayer } = runScript({});
  assert.equal(consentDefaults.length, 2);
  // The array comes from the sandbox, so copy it before comparing.
  assert.deepEqual(Array.from(consentDefaults[0].region as string[]), [
    "GB",
    "DE",
  ]);
  assert.equal(consentDefaults[0].ad_storage, "denied");
  assert.equal(consentDefaults[1].region, undefined);
  assert.equal(consentDefaults[1].ad_storage, "granted");
  assert.equal(consentDefaults[1].analytics_storage, "granted");
  assert.ok(!dataLayer.some((entry) => entry[1] === "ads_data_redaction"));
});

test("Global Privacy Control denies consent everywhere", () => {
  const { consentDefaults, dataLayer } = runScript({
    globalPrivacyControl: true,
  });
  for (const defaults of consentDefaults) {
    assert.equal(defaults.ad_storage, "denied");
    assert.equal(defaults.ad_user_data, "denied");
    assert.equal(defaults.ad_personalization, "denied");
    assert.equal(defaults.analytics_storage, "denied");
  }
  assert.ok(
    dataLayer.some(
      (entry) =>
        entry[0] === "set" &&
        entry[1] === "ads_data_redaction" &&
        entry[2] === true,
    ),
  );
});

test("only a true signal counts as an opt-out", () => {
  const { consentDefaults } = runScript({ globalPrivacyControl: "true" });
  assert.equal(consentDefaults[1].ad_storage, "granted");
});

test("consent defaults are set before any Google script loads", () => {
  const { dataLayer, appendedScripts } = runScript({
    globalPrivacyControl: true,
  });
  assert.equal(dataLayer[0][0], "consent");
  assert.equal(appendedScripts.length, 2);
  assert.match(appendedScripts[0].src, /googletagmanager\.com/);
  assert.match(appendedScripts[1].src, /adsbygoogle\.js/);
});

test("nothing loads without IDs", () => {
  const sandbox: Record<string, unknown> = {
    navigator: {},
    document: { createElement: () => ({}), head: { appendChild: () => {} } },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(
    buildGoogleTagsScript({
      consentRequiredRegions: [],
      adsenseStatusKey: "status",
    }),
    sandbox,
  );
  const dataLayer = sandbox.dataLayer as ArrayLike<unknown>[];
  assert.ok(
    Array.from(dataLayer).every((entry) => Array.from(entry)[0] !== "config"),
  );
});
