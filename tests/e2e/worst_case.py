"""break-ui pass: feed worst-case (but schema-valid) data through the real API, then look for overflow on every screen.
Run against a fresh, seeded database. Usage: python tests/e2e/worst_case.py http://127.0.0.1:3123 <screenshot-dir>"""
import json, sys
from playwright.sync_api import sync_playwright

BASE, OUT = sys.argv[1], sys.argv[2]
problems, errors = [], []

LONG_SERIAL = 'SN-2026-11-23-ATR-000000000000000000000000000000000000000000000'[:64]   # schema max 64, no spaces
LONG_SKU = '6393705350000000000000000000000000000000000000000000000000000000'[:64]       # not in catalog
def js_cut(text, n):
    """First n UTF-16 code units (how the browser and the server count length)."""
    out = ''
    for ch in text:
        if len((out + ch).encode('utf-16-le')) // 2 > n:
            break
        out += ch
    return out


NOTE = js_cut('🔧 ' + 'הקיט נבדק חלקית — חסר מכסה עליון, הוזמן חלק חלופי (הזמנה 2026/11/4471). ' * 8, 500)  # schema max 500
FAULT = ('תקלה במערכת ההנחיה, קצר בכבל J4; נדרשת בדיקת רציפות מלאה ואישור טכנאי בכיר. ' * 20)[:1000]


def api(page, path, body):
    r = page.request.post(BASE + path, data=json.dumps(body), headers={'Content-Type': 'application/json'})
    if not r.ok:
        raise SystemExit(f'{path} -> {r.status} {r.text()}')
    return r.json()


def overflow_report(page, label):
    """Elements inside dialogs/tables/cards whose content is wider than their box (horizontal overflow) + page-level scroll."""
    found = page.evaluate("""() => {
      const out = [];
      if (document.documentElement.scrollWidth > window.innerWidth + 1) out.push('page scrolls horizontally: ' + document.documentElement.scrollWidth);
      for (const el of document.querySelectorAll('.modal, .modal *:not(input):not(textarea):not(select), .toast, .kit-item, .details dd, .confirm-box p, .swap-text, .resolve-card, .legend-group')) {
        const cs = getComputedStyle(el);
        if (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.textOverflow === 'ellipsis') continue;
        if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) out.push((el.className || el.tagName) + ' ' + el.scrollWidth + '>' + el.clientWidth);
      }
      return [...new Set(out)].slice(0, 8);
    }""")
    for f in found:
        problems.append(f'{label}: {f}')


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for width in (1400, 400):
        ctx = browser.new_context(viewport={'width': width, 'height': 900})
        ctx.add_init_script("sessionStorage.setItem('intro-played','1')")
        page = ctx.new_page()
        page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(BASE + '/')
        page.wait_for_load_state('networkidle')
        slots = page.request.get(BASE + '/api/slots').json()['slots']
        by_code = {s['code']: s for s in slots}

        if width == 1400:
            # Fill U3 completely (70 kits, one per catalog group in turn) + one worst-case kit per text field.
            pns = ['639370154', '639370493', '639370212', '639370816', '999']
            for s in [s for s in slots if s['area'] == 'U3']:
                api(page, '/api/kits', {'sku': pns[(s['row'] + s['col']) % 5], 'serial': f"U3-{s['row']:02d}-{s['col']}", 'slotId': s['id'], 'faultDescription': 'תקלה'})
            k = api(page, '/api/kits', {'sku': LONG_SKU, 'serial': LONG_SERIAL, 'slotId': by_code['U-01-1']['id'], 'faultDescription': FAULT, 'note': NOTE})
            k2 = api(page, '/api/kits', {'sku': '639370535', 'serial': 'א', 'slotId': by_code['U-01-2']['id'], 'faultDescription': 'x', 'note': '🔧'})
            api(page, f"/api/kits/{k['id']}", {'action': 'repair', 'slotId': by_code['S-01-1']['id']})
            k3 = api(page, '/api/kits', {'sku': '639370881', 'serial': LONG_SERIAL[:-1] + '9', 'slotId': by_code['U-01-3']['id'], 'faultDescription': FAULT})
            api(page, f"/api/kits/{k3['id']}", {'action': 'repair', 'slotId': by_code['S-01-2']['id']})
            k4 = api(page, '/api/kits', {'sku': '639370741', 'serial': 'PACK-' + LONG_SERIAL[5:], 'slotId': by_code['U-02-1']['id'], 'faultDescription': 'x', 'note': NOTE})
            api(page, f"/api/kits/{k4['id']}", {'action': 'repair', 'slotId': by_code['S-02-1']['id']})
            api(page, f"/api/kits/{k4['id']}", {'action': 'pack'})
            page.reload(); page.wait_for_load_state('networkidle')

        page.screenshot(path=f'{OUT}/wc-{width}-map.png')
        overflow_report(page, f'{width} map')

        # Square dialog with the 64-char serial, 1000-char fault and 500-char note
        page.locator('section.area-S .cell').filter(has_text='SN-2026').first.click()
        page.wait_for_timeout(300)
        page.screenshot(path=f'{OUT}/wc-{width}-slot-dialog.png')
        overflow_report(page, f'{width} slot dialog')
        page.get_by_role('dialog').get_by_role('button', name='נארז לפינוי').click()
        page.wait_for_timeout(250)
        overflow_report(page, f'{width} pack confirm')
        page.keyboard.press('Escape'); page.wait_for_timeout(300)

        # Swap dialog with two 64-char serials
        page.evaluate("""() => {}""")
        page.get_by_role('button', name='העברה לשמיש').first.click()
        page.wait_for_timeout(300)
        page.screenshot(path=f'{OUT}/wc-{width}-transfer.png')
        overflow_report(page, f'{width} transfer dialog')
        page.keyboard.press('Escape'); page.wait_for_timeout(300)

        page.get_by_role('button', name='קליטת קיט לא שמיש').click()
        dlg = page.get_by_role('dialog')
        dlg.locator('input').nth(0).fill(LONG_SKU)
        page.wait_for_timeout(250)
        overflow_report(page, f'{width} intake (unknown 64-digit part number)')
        page.keyboard.press('Escape'); page.wait_for_timeout(300)

        page.get_by_role('button', name='מקרא צבעים').click(); page.wait_for_timeout(300)
        page.screenshot(path=f'{OUT}/wc-{width}-legend.png')
        overflow_report(page, f'{width} legend')
        page.keyboard.press('Escape'); page.wait_for_timeout(300)

        for path in ['/kits?status=all', '/kits/packed']:
            page.goto(BASE + path); page.wait_for_load_state('networkidle')
            page.screenshot(path=f'{OUT}/wc-{width}{path.replace("/", "_").replace("?", "_")}.png')
            overflow_report(page, f'{width} {path}')
        ctx.close()
    browser.close()

print('\n'.join(problems) or 'no overflow found')
print('console errors:', errors or 'none')
sys.exit(1 if problems or errors else 0)
