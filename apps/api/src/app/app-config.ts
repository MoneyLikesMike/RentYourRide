const IOS_STORE = 'https://apps.apple.com/us/app/rent-your-ride/id1495074000';

function build(value: string | undefined): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

/** Minimum store builds. 0 means this platform is not blocked. */
export function appConfig(env: NodeJS.ProcessEnv = process.env) {
  return {
    minIosBuild: build(env.MIN_IOS_BUILD),
    minAndroidBuild: build(env.MIN_ANDROID_BUILD),
    iosStoreUrl: IOS_STORE,
  };
}
