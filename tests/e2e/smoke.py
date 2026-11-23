"""Smoke check: the app opens straight into the intro and then the map, with no login and no console errors.
Usage: python tests/e2e/smoke.py http://127.0.0.1:3123 <screenshot-dir>"""
import sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1]
OUT = sys.argv[2]
errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={'width': 1400, 'height': 900})
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.on('pageerror', lambda e: errors.append(str(e)))
    t0 = time.time()
    page.goto(BASE + '/')
    assert '/login' not in page.url, page.url
    page.wait_for_selector('.intro', timeout=15000)
    page.wait_for_timeout(2600)
    page.screenshot(path=f'{OUT}/01-intro-reveal.png')
    page.wait_for_selector('.intro', state='detached', timeout=8000)
    t_intro = time.time() - t0
    page.wait_for_timeout(250)
    page.screenshot(path=f'{OUT}/02-entering.png')
    page.wait_for_timeout(1400)
    page.screenshot(path=f'{OUT}/03-map.png')
    cells = page.locator('.cell').count()
    print('intro finished after %.1fs; cells=%d' % (t_intro, cells))
    for path in ['/kits', '/kits/packed', '/kits/report?status=all']:
        page.goto(BASE + path)
        page.wait_for_load_state('networkidle')
        assert 'password' not in page.content().lower()
        page.screenshot(path=f'{OUT}/page{path.replace("/", "_").replace("?", "_")}.png', full_page=False)
    for old in ['/login', '/settings/admin', '/api/auth/me', '/api/users']:
        r = page.request.get(BASE + old)
        print(old, r.status)
        assert r.status == 404, old
    browser.close()

print('console errors:', errors or 'none')
sys.exit(1 if errors else 0)
