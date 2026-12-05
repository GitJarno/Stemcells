/**
 * The app's name, wherever a person reads it; the web, the phone and its build config take it
 * from here. The desktop app names itself the same in `DesktopEnvironment.ts`, and the web's
 * `appName.contract.test.ts` keeps the two equal. Upstream's name lives in `upstreamName.ts`,
 * which no app bundles.
 */
export const APP_NAME = "Stemcells";

/**
 * The phone's development build's Xcode workspace, scheme and app, which Expo's prebuild names
 * from its name ("Stemcells Dev"); `vp run mobile:install` builds it.
 */
export const PHONE_DEV_PROJECT = "StemcellsDev";
