import { describe, expect, it } from '@jest/globals';

import { canOpenOutside, insetsScript, isSite, RELOCK_AFTER_MS, shouldRelock, staysInApp } from '@/shell/policy';

describe('staysInApp', () => {
  it('keeps Horizon pages inside the app', () => {
    expect(staysInApp('https://finance.luizwitt.dev/overview')).toBe(true);
    expect(staysInApp('https://finance.luizwitt.dev/login?next=%2Fplan')).toBe(true);
    expect(staysInApp('about:blank')).toBe(true);
  });

  it('lets the Cloudflare Access login load inside the app, and only that team', () => {
    expect(staysInApp('https://polished-snow-8c85.cloudflareaccess.com/cdn-cgi/access/login/finance.luizwitt.dev?kid=x')).toBe(true);
    expect(staysInApp('https://finance.luizwitt.dev/cdn-cgi/access/authorized?token=x')).toBe(true);
    expect(staysInApp('https://other-team.cloudflareaccess.com/cdn-cgi/access/login')).toBe(false);
    expect(staysInApp('https://polished-snow-8c85.cloudflareaccess.com.evil.com/')).toBe(false);
  });

  it('refuses look-alike hosts, other ports, http and junk', () => {
    expect(staysInApp('https://finance.luizwitt.dev.evil.com/')).toBe(false);
    expect(staysInApp('https://evil.com/?https://finance.luizwitt.dev')).toBe(false);
    expect(staysInApp('https://finance.luizwitt.dev:8443/')).toBe(false);
    expect(staysInApp('https://finance.luizwitt.dev@evil.com/')).toBe(false);
    expect(staysInApp('http://finance.luizwitt.dev/')).toBe(false);
    expect(staysInApp('https://luizwitt.dev/')).toBe(false);
    expect(staysInApp('javascript:alert(1)')).toBe(false);
    expect(staysInApp('not a url')).toBe(false);
  });
});

describe('canOpenOutside', () => {
  it('hands web, mail and phone links to the system only', () => {
    expect(canOpenOutside('https://pluggy.ai')).toBe(true);
    expect(canOpenOutside('mailto:a@b.c')).toBe(true);
    expect(canOpenOutside('intent://scan#Intent;end')).toBe(false);
    expect(canOpenOutside('file:///sdcard/x')).toBe(false);
  });
});

describe('shouldRelock', () => {
  it('locks again only after five minutes in the background', () => {
    expect(shouldRelock(null, 10_000_000)).toBe(false);
    expect(shouldRelock(1_000, 1_000 + RELOCK_AFTER_MS - 1)).toBe(false);
    expect(shouldRelock(1_000, 1_000 + RELOCK_AFTER_MS)).toBe(true);
  });
});

describe('insets', () => {
  it('hands rounded, non-negative dp values to the page', () => {
    const js = insetsScript({ top: 31.6, bottom: -2 });
    expect(js).toContain("'--safe-top','32px'");
    expect(js).toContain("'--safe-bottom','0px'");
  });

  it('pads natively only off Horizon', () => {
    expect(isSite('https://finance.luizwitt.dev/plan')).toBe(true);
    expect(isSite('https://polished-snow-8c85.cloudflareaccess.com/cdn-cgi/access/login/x')).toBe(false);
  });
});
