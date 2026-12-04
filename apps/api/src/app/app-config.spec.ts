import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { appConfig } from './app-config';

describe('app config', () => {
  it('returns zero when the minimum builds are unset', () => {
    assert.deepEqual(appConfig({}), {
      minIosBuild: 0,
      minAndroidBuild: 0,
      iosStoreUrl: 'https://apps.apple.com/us/app/rent-your-ride/id1495074000',
    });
  });

  it('reads the minimum builds from the environment', () => {
    const config = appConfig({ MIN_IOS_BUILD: '99', MIN_ANDROID_BUILD: '12.4' });
    assert.equal(config.minIosBuild, 99);
    assert.equal(config.minAndroidBuild, 12);
  });
});
