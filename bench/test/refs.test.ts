import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { openPage } from '../../plugin/check/browser.ts';
import { Browser, findBrowser } from '../../plugin/check/cdp.ts';
import {
  captureRefs,
  guardRequests,
  privateAddress,
  publicUrl,
  writeRefsHtml,
} from '../../plugin/check/refs.ts';
import { serve } from '../../plugin/check/serve.ts';
import { doyenCommand } from '../../plugin/hooks/classify.ts';

describe('which pages doyen refs will fetch', () => {
  it('knows private, loopback and link-local addresses', () => {
    for (const a of [
      '127.0.0.1',
      '10.1.2.3',
      '192.168.0.1',
      '172.20.0.5',
      '169.254.169.254',
      '100.64.0.1',
      '::1',
      'fd00::1',
      'fe80::1',
      '::ffff:10.0.0.1',
    ]) {
      expect(privateAddress(a)).toBe(true);
    }
    for (const a of ['93.184.215.14', '172.32.0.1', '2606:4700::1111'])
      expect(privateAddress(a)).toBe(false);
  });

  it('also knows reserved, multicast and IPv6 forms that carry a private IPv4 address', () => {
    for (const a of [
      '198.18.0.1',
      '224.0.0.1',
      '240.0.0.1',
      '255.255.255.255',
      '::ffff:7f00:1',
      '64:ff9b::a00:1',
      '2002:c0a8:101::',
      'ff02::1',
      '::127.0.0.1',
    ]) {
      expect(privateAddress(a)).toBe(true);
    }
    for (const a of ['64:ff9b::808:808', '2002:808:808::']) expect(privateAddress(a)).toBe(false);
  });

  it('refuses anything but a public http(s) page', async () => {
    expect(await publicUrl('file:///etc/passwd')).toBe('only http and https pages');
    expect(await publicUrl('http://localhost:3000')).toBe('a local address');
    expect(await publicUrl('http://printer.local/')).toBe('a local address');
    expect(await publicUrl('http://169.254.169.254/latest/meta-data')).toBe('a private address');
    expect(await publicUrl('https://user:pw@example.com')).toBe('no credentials in the URL');
    expect(await publicUrl('http://[::1]:8080/')).toBe('a private address');
  });

  it('lets an agent capture plainly written public URLs, without choosing where files go', () => {
    expect(
      doyenCommand('doyen refs https://linea.example/ https://antara.example/work?x=1'),
    ).not.toBeNull();
    expect(doyenCommand('doyen refs https://a.example/ --out=/home/x')).toBeNull();
    expect(doyenCommand('doyen refs https://a.example/$(id)')).toBeNull();
    expect(doyenCommand('doyen refs https://a.example/;rm')).toBeNull();
  });
});

describe.skipIf(!findBrowser())('capturing a reference', () => {
  it('records fonts, colours, motion, actions and screenshots', async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'doyen-refs-'));
    writeFileSync(
      path.join(root, 'index.html'),
      `<!doctype html><html><head><title>Atelier</title><style>
        body { margin: 0; background: #f2eadf; color: #3e342b; font: 17px Georgia, serif; }
        h1 { font: 56px Georgia, serif; } section { height: 1400px; }
        a { display: inline-block; padding: 12px; background: #3e342b; color: #fff; }
      </style><script>window.gsap = {};</script></head>
      <body><section><h1>Quiet rooms</h1><p>Unhurried appointments.</p><a href="#book">Request a visit</a></section></body></html>`,
    );
    const served = await serve(root);
    try {
      const out = mkdtempSync(path.join(os.tmpdir(), 'doyen-refs-out-'));
      const [capture] = await captureRefs([served.origin + '/'], out, {
        allowPrivate: true,
        frames: 1,
      });
      expect(capture?.error).toBeUndefined();
      expect(capture?.facts?.title).toBe('Atelier');
      expect(capture?.facts?.fonts.find((f) => f.role === 'heading')).toMatchObject({
        family: 'Georgia',
        size: '56px',
      });
      expect(
        capture?.facts?.colours.some((c) => c.hex === '#f2eadf' && c.role === 'background'),
      ).toBe(true);
      expect(capture?.facts?.motion).toContain('GSAP');
      expect(capture?.facts?.actions).toContain('Request a visit');
      expect(capture?.shots.map((s) => s.label)).toEqual([
        'phone, first screen',
        'phone, scrolled 700px',
        'desktop, first screen',
      ]);
    } finally {
      await served.close();
    }
  }, 60_000);
});

describe.skipIf(!findBrowser())('the request guard inside the browser', () => {
  const listen = async (handler: http.RequestListener) => {
    const server = http.createServer(handler);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return { server, port: (server.address() as AddressInfo).port };
  };

  // A page on "localhost" (treated as public for the test) embeds an image and a frame from a
  // second server on 127.0.0.1: only the guard stands between the page and that server.
  const leakTest = async (guarded: boolean) => {
    const hits: string[] = [];
    const inside = await listen((req, res) => {
      hits.push(req.url ?? '');
      res.end('x');
    });
    const page = await listen((_req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end(
        `<img src="http://127.0.0.1:${inside.port}/leak.png"><iframe src="http://127.0.0.1:${inside.port}/frame"></iframe>`,
      );
    });
    const browser = new Browser(findBrowser()!);
    try {
      const session = await openPage(browser);
      if (guarded) await guardRequests(browser, session, async (host) => host === 'localhost');
      await browser.send('Page.navigate', { url: `http://localhost:${page.port}/` }, session);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    } finally {
      await browser.close();
      inside.server.close();
      page.server.close();
    }
    return hits;
  };

  it('a page cannot reach a private address through images or frames', async () => {
    expect((await leakTest(false)).sort()).toEqual(['/frame', '/leak.png']);
    expect(await leakTest(true)).toEqual([]);
  }, 60_000);
});

describe('the refs report', () => {
  it('lets only real hex colours into a style attribute', () => {
    const out = mkdtempSync(path.join(os.tmpdir(), 'doyen-refs-html-'));
    const file = writeRefsHtml(
      [
        {
          url: 'https://example.com/<b>',
          captured: '2026-11-24',
          weight: null,
          shots: [],
          facts: {
            title: 't',
            fonts: [{ role: 'body', family: '"><script>x</script>', size: '16px' }],
            colours: [
              { hex: '#be351c', share: 40, role: 'text' },
              {
                hex: 'red;background-image:url(https://evil.test/x)',
                share: 30,
                role: 'background',
              },
            ],
            motion: [],
            actions: [],
            height: 900,
          },
        },
      ],
      out,
    );
    const html = readFileSync(file, 'utf8');
    expect(html).toContain('style="background:#be351c"');
    expect(html).not.toContain('evil.test');
    expect(html).not.toMatch(/<script>x/);
    expect(html).toContain('https://example.com/&lt;b&gt;');
  });
});
