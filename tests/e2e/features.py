"""End-to-end checks for the final upgrade. Run against a fresh, seeded database.
Usage: python tests/e2e/features.py http://127.0.0.1:3123 <screenshot-dir>"""
import sys
from playwright.sync_api import sync_playwright, expect

BASE, OUT = sys.argv[1], sys.argv[2]
errors = []
results = []


def check(name, cond):
    results.append((name, bool(cond)))
    print(('PASS ' if cond else 'FAIL ') + name)


def cell(page, code):
    """Square by slot code, e.g. 'S-01-1'."""
    area, row, col = code.split('-')
    return page.locator(f'section.area-{area} .cell').filter(has=page.locator('.cell-tag', has_text=f'{int(row)}-{col}')).first


def drag(page, src, dst, steps=12):
    a, b = src.bounding_box(), dst.bounding_box()
    page.mouse.move(a['x'] + a['width'] / 2, a['y'] + a['height'] / 2)
    page.mouse.down()
    page.mouse.move(a['x'] + a['width'] / 2 + 10, a['y'] + a['height'] / 2 + 4, steps=3)
    page.mouse.move(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2, steps=steps)
    page.wait_for_timeout(80)
    page.mouse.up()
    page.wait_for_timeout(450)


def intake(page, slot_code, sku, serial, note=''):
    cell(page, slot_code).click()
    dlg = page.get_by_role('dialog')
    dlg.locator('input').nth(0).fill(sku)
    dlg.locator('input').nth(1).fill(serial)
    dlg.locator('textarea').nth(0).fill('תקלה בבדיקה')
    if note:
        dlg.locator('textarea').nth(1).fill(note)
    dlg.get_by_role('button', name='קליטה').click()
    expect(dlg).to_have_count(0)
    page.wait_for_timeout(500)


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={'width': 1400, 'height': 950})
    ctx.add_init_script("sessionStorage.setItem('intro-played','1')")
    page = ctx.new_page()
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE + '/')
    page.wait_for_load_state('networkidle')
    page.get_by_role('button', name='התאם למסך').click()
    page.wait_for_timeout(300)

    # --- 3. catalog auto-coloring + live resolve in the intake dialog
    cell(page, 'U-01-1').click()
    dlg = page.get_by_role('dialog')
    dlg.locator('input').nth(0).fill('639370535')
    check('intake dialog resolves 639370535 to SABRY 84', 'SABRY 84' in dlg.inner_text() and 'סגול' in dlg.inner_text())
    dlg.locator('input').nth(0).fill('123')
    check('unknown part number says it will be red', 'לא נמצא בקטלוג' in dlg.inner_text())
    page.screenshot(path=f'{OUT}/10-intake-resolve.png')
    page.keyboard.press('Escape')
    page.wait_for_timeout(300)

    intake(page, 'U-01-1', '639370535', 'SN-PURPLE', note='חסר מכסה')
    intake(page, 'U-01-2', '6393-70154', 'SN-ORANGE')
    intake(page, 'U-01-3', '999', 'SN-RED')
    purple = cell(page, 'U-01-1')
    check('purple group applied', purple.get_attribute('data-group') == 'SABRY' and 'SABRY 84' in purple.inner_text())
    check('orange group applied from dashed part number', cell(page, 'U-01-2').get_attribute('data-group') == 'FB')
    check('unknown part number stays red', cell(page, 'U-01-3').get_attribute('data-group') is None and 'bad' in cell(page, 'U-01-3').get_attribute('class'))
    face_bg = purple.locator('.cell-face').evaluate('e => getComputedStyle(e).backgroundImage')
    check('purple square is painted with the group color', '111, 69, 196' in face_bg)
    check('note dot shown', purple.locator('.cell-note-dot').count() == 1)

    # --- 4. note persists and is editable
    page.reload(); page.wait_for_load_state('networkidle')
    cell(page, 'U-01-1').click()
    dlg = page.get_by_role('dialog')
    check('note persisted after reload', 'חסר מכסה' in dlg.inner_text())
    dlg.get_by_role('button', name='עריכת הערה').click()
    dlg.locator('textarea').fill('חסר מכסה, הוזמן')
    dlg.get_by_role('button', name='שמירה').click()
    expect(page.get_by_role('dialog')).to_have_count(0)
    page.wait_for_timeout(400)
    cell(page, 'U-01-1').click()
    check('note edited', 'חסר מכסה, הוזמן' in page.get_by_role('dialog').inner_text())
    page.keyboard.press('Escape'); page.wait_for_timeout(250)

    # --- repair two kits into the serviceable area (with note field in the transfer dialog)
    for serial, code in [('SN-PURPLE', 'S-01-1'), ('SN-ORANGE', 'S-01-2')]:
        page.get_by_role('button', name='העברה לשמיש').first.click()
        dlg = page.get_by_role('dialog')
        dlg.locator('label.kit-item', has_text=serial).click()
        area, row, col = code.split('-')
        dlg.locator('select').select_option(label=f'שורה {int(row)} · עמדה {col} ({code})')
        check(f'transfer dialog has a note field ({serial})', dlg.locator('textarea').count() == 1)
        dlg.get_by_role('button', name='אישור והעברה').click()
        expect(page.get_by_role('dialog')).to_have_count(0)
        page.wait_for_timeout(400)
    check('repaired kit keeps its note', 'חסר מכסה, הוזמן' in (cell(page, 'S-01-1').get_attribute('title') or ''))

    # --- 3. color legend modal
    page.get_by_role('button', name='מקרא צבעים').click()
    legend = page.get_by_role('dialog')
    text = legend.inner_text()
    pns = ['639370154', '639370139', '639370105', '639370493', '639370634', '639370675', '639370691', '639371020',
           '639370212', '639370535', '639370816', '639370907', '639370717', '639370881', '639370741']
    check('legend lists all 15 part numbers', all(pn in text for pn in pns))
    check('legend explains purple = SABRY', 'סגול = SABRY / SBRY' in text)
    page.wait_for_timeout(300)
    page.screenshot(path=f'{OUT}/11-legend.png')
    page.keyboard.press('Escape'); page.wait_for_timeout(300)

    # --- 5. drag and drop
    src = cell(page, 'S-01-1')
    page.mouse.move(*[v for v in (src.bounding_box()['x'] + 20, src.bounding_box()['y'] + 20)])
    page.mouse.down(); page.mouse.move(src.bounding_box()['x'] + 22, src.bounding_box()['y'] + 22); page.mouse.up()
    check('a tiny move is still a click (opens the square)', page.get_by_role('dialog').count() == 1)
    page.keyboard.press('Escape'); page.wait_for_timeout(300)

    drag(page, cell(page, 'S-01-1'), cell(page, 'S-03-1'))
    check('drag to empty square moves the kit', 'SN-PURPLE' in cell(page, 'S-03-1').inner_text() and 'SN-PURPLE' not in cell(page, 'S-01-1').inner_text())
    page.reload(); page.wait_for_load_state('networkidle')
    check('move persisted after reload', 'SN-PURPLE' in cell(page, 'S-03-1').inner_text())

    drag(page, cell(page, 'S-03-1'), cell(page, 'S-01-2'))
    dlg = page.get_by_role('dialog')
    check('drop on occupied square asks to swap', dlg.count() == 1 and 'להחליף' in dlg.inner_text())
    dlg.get_by_role('button', name='ביטול').click(); page.wait_for_timeout(300)
    check('cancelled swap changes nothing', 'SN-PURPLE' in cell(page, 'S-03-1').inner_text() and 'SN-ORANGE' in cell(page, 'S-01-2').inner_text())
    drag(page, cell(page, 'S-03-1'), cell(page, 'S-01-2'))
    page.get_by_role('dialog').get_by_role('button', name='כן, החלף מקומות').click()
    page.wait_for_timeout(700)
    check('confirmed swap exchanges kits', 'SN-ORANGE' in cell(page, 'S-03-1').inner_text() and 'SN-PURPLE' in cell(page, 'S-01-2').inner_text())

    drag(page, cell(page, 'S-01-2'), cell(page, 'U-01-3'))
    check('drop on occupied square in the other zone is rejected', page.get_by_role('dialog').count() == 0 and 'SN-PURPLE' in cell(page, 'S-01-2').inner_text())
    check('reject explains why', 'אותו אזור' in page.locator('.toast').inner_text())

    drag(page, cell(page, 'S-01-2'), cell(page, 'U-02-1'))
    dlg = page.get_by_role('dialog')
    check('serviceable onto empty waiting square opens the fault dialog prefilled', dlg.count() == 1 and 'דיווח תקלה' in dlg.inner_text()
          and dlg.locator('select').input_value() != '')
    page.keyboard.press('Escape'); page.wait_for_timeout(300)

    # Esc cancels a drag in progress
    a = cell(page, 'S-01-2').bounding_box(); b = cell(page, 'S-05-1').bounding_box()
    page.mouse.move(a['x'] + 20, a['y'] + 20); page.mouse.down()
    page.mouse.move(b['x'] + 20, b['y'] + 20, steps=10)
    page.screenshot(path=f'{OUT}/12-dragging.png')
    page.keyboard.press('Escape'); page.mouse.up(); page.wait_for_timeout(400)
    check('Esc cancels the drag', 'SN-PURPLE' in cell(page, 'S-01-2').inner_text() and page.locator('.drag-ghost').count() == 0)

    # --- 2. zone focus view
    page.locator('.zone-chips').get_by_role('button', name='אזור הכניסה').click()
    page.wait_for_timeout(600)
    page.screenshot(path=f'{OUT}/13-zone-entrance.png')
    check('focus shows the back button', page.get_by_role('button', name='חזרה למפה המלאה').is_visible())
    check('other zones hidden in focus', page.locator('section.area-U3').evaluate('e => getComputedStyle(e).opacity') == '0')
    check('entrance zone visible in focus', page.locator('section.area-S').evaluate('e => getComputedStyle(e).opacity') == '1')
    box = page.locator('.room-scroll').bounding_box()
    s_box = page.locator('section.area-S').bounding_box()
    check('focused zone opens large: top in view, fills the view height', s_box['y'] >= box['y'] - 2 and s_box['height'] > box['height'] * 0.9)
    pct = lambda: page.locator('.plan-zoom').get_by_role('button', name='גודל מקורי').inner_text()
    check('focus view zoom starts at 100%', pct() == '100%')
    w0 = s_box['width']
    page.locator('.plan-zoom').get_by_role('button', name='הגדלה').click(); page.wait_for_timeout(600)
    check('+ zooms in the focus view', pct() == '110%' and page.locator('section.area-S').bounding_box()['width'] > w0 * 1.05)
    page.locator('.plan-zoom').get_by_role('button', name='הקטנה').click(); page.locator('.plan-zoom').get_by_role('button', name='הקטנה').click(); page.wait_for_timeout(600)
    check('- zooms out the focus view', pct() == '90%' and page.locator('section.area-S').bounding_box()['width'] < w0 * 0.95)
    page.get_by_role('button', name='התאם למסך').click(); page.wait_for_timeout(600)
    fit_u = page.locator('section.area-U').bounding_box(); fit_s = page.locator('section.area-S').bounding_box()
    check('"התאם למסך" fits the whole zone in the view', all(b['y'] >= box['y'] - 2 and b['y'] + b['height'] <= box['y'] + box['height'] + 2 for b in [fit_u, fit_s]))
    page.locator('.plan-zoom').get_by_role('button', name='גודל מקורי').click(); page.wait_for_timeout(600)
    check('percentage button returns to 100%', pct() == '100%' and abs(page.locator('section.area-S').bounding_box()['width'] - w0) < 2)
    y0 = page.locator('section.area-S').bounding_box()['y']
    page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    page.mouse.wheel(0, 300); page.wait_for_timeout(350)
    check('mouse wheel pans the zoomed zone', page.locator('section.area-S').bounding_box()['y'] < y0 - 100)
    page.mouse.wheel(0, -2000); page.wait_for_timeout(350)
    check('panning stops at the edge of the zone', abs(page.locator('section.area-S').bounding_box()['y'] - y0) < 2)
    page.keyboard.down('Control'); page.mouse.wheel(0, -300); page.keyboard.up('Control'); page.wait_for_timeout(350)
    check('Ctrl + wheel zooms the focus view', int(pct().rstrip('%')) > 100)
    page.locator('.plan-zoom').get_by_role('button', name='גודל מקורי').click(); page.wait_for_timeout(600)
    gap = page.locator('section.area-S').bounding_box()
    # drag the empty floor between the two areas upward
    fx = (page.locator('section.area-U').bounding_box()['x'] + page.locator('section.area-U').bounding_box()['width'] + gap['x']) / 2
    page.mouse.move(fx, box['y'] + box['height'] - 40); page.mouse.down()
    page.mouse.move(fx, box['y'] + box['height'] - 240, steps=8); page.mouse.up(); page.wait_for_timeout(300)
    check('dragging the floor pans the zoomed zone', page.locator('section.area-S').bounding_box()['y'] < y0 - 150)
    page.locator('.plan-zoom').get_by_role('button', name='גודל מקורי').click(); page.wait_for_timeout(600)
    drag(page, cell(page, 'S-01-2'), cell(page, 'S-02-2'))
    check('drag works inside the focus view', 'SN-PURPLE' in cell(page, 'S-02-2').inner_text())
    page.locator('.zone-chips').get_by_role('button', name='ממתין לתיקון ג׳').click()
    page.wait_for_timeout(600)
    check('switch zone directly', page.locator('section.area-U3').evaluate('e => getComputedStyle(e).opacity') == '1'
          and page.locator('section.area-S').evaluate('e => getComputedStyle(e).opacity') == '0')
    page.screenshot(path=f'{OUT}/14-zone-u3.png')
    page.get_by_role('button', name='חזרה למפה המלאה').click()
    page.wait_for_timeout(600)
    check('back to full map shows every area', all(page.locator(f'section.area-{a}').evaluate('e => getComputedStyle(e).opacity') == '1' for a in ['S', 'U', 'U2', 'U3']))
    page.locator('.plan-zone-hit[data-zone="south-east"]').click(position={'x': 5, 'y': 5})
    page.wait_for_timeout(600)
    check('clicking the floor of a zone focuses it', page.get_by_role('button', name='חזרה למפה המלאה').is_visible())
    page.keyboard.press('Escape'); page.wait_for_timeout(600)
    check('Esc leaves the focus view', page.get_by_role('button', name='חזרה למפה המלאה').count() == 0)

    # --- 7. packed for evacuation
    cell(page, 'S-02-2').click()
    dlg = page.get_by_role('dialog')
    buttons = dlg.locator('.action-row').first.locator('button').all_inner_texts()
    i_remove, i_pack = buttons.index('הסרה מהמערכת'), buttons.index('נארז לפינוי')
    check('"נארז לפינוי" sits right next to "הסרה מהמערכת"', abs(i_remove - i_pack) == 1)
    dlg.get_by_role('button', name='נארז לפינוי').click()
    check('packing asks for confirmation', 'לסמן את הקיט' in dlg.inner_text())
    dlg.get_by_role('button', name='כן, נארז').click()
    expect(page.get_by_role('dialog')).to_have_count(0)
    page.wait_for_timeout(500)
    check('packed kit removed from the map', 'SN-PURPLE' not in page.locator('.plan').inner_text())
    cell(page, 'U-01-3').click()
    check('waiting-for-repair square has no pack button', page.get_by_role('dialog').get_by_role('button', name='נארז לפינוי').count() == 0)
    page.keyboard.press('Escape'); page.wait_for_timeout(300)
    page.locator('.hamburger').click()
    page.get_by_role('link', name='נארז לפינוי').click()
    page.wait_for_url('**/kits/packed')
    page.wait_for_load_state('networkidle')
    row = page.locator('tbody tr').first.inner_text()
    check('packed list shows kit name, part number, note and slot', all(x in row for x in ['SABRY 84', '639370535', 'חסר מכסה, הוזמן', 'S-02-2', 'SN-PURPLE']))
    page.screenshot(path=f'{OUT}/15-packed.png')

    # --- delete a row from the packed list
    n_before = page.locator('tbody tr').count()
    page.locator('tbody tr').first.get_by_role('button', name='מחיקת הקיט SN-PURPLE מהרשימה').click()
    dlg = page.get_by_role('dialog')
    check('deleting a packed row asks for confirmation', 'למחוק לצמיתות' in dlg.inner_text())
    page.screenshot(path=f'{OUT}/16-packed-delete-confirm.png')
    dlg.get_by_role('button', name='ביטול').click(); expect(page.get_by_role('dialog')).to_have_count(0)
    check('cancel keeps the row', 'SN-PURPLE' in page.locator('tbody').inner_text())
    page.locator('tbody tr').first.get_by_role('button', name='מחיקת הקיט SN-PURPLE מהרשימה').click()
    page.get_by_role('dialog').get_by_role('button', name='כן, מחק').click()
    expect(page.get_by_role('dialog')).to_have_count(0)
    check('confirmed delete removes the row at once', 'SN-PURPLE' not in page.locator('tbody').inner_text() and (n_before == 1 or page.locator('tbody tr').count() == n_before - 1))
    page.reload(); page.wait_for_load_state('networkidle')
    check('deleted row is gone from the database', 'SN-PURPLE' not in page.locator('tbody').inner_text())
    r = page.request.delete(BASE + '/api/kits/does-not-exist', data='{}', headers={'Content-Type': 'application/json'})
    check('deleting an unknown kit answers 404', r.status == 404)

    # --- floor plan labels
    page.goto(BASE + '/'); page.wait_for_load_state('networkidle')
    plan_text = page.locator('.plan').inner_text()
    check('labels renamed: עמדת עבודת תחזוקה, ארון כלים', 'עמדת עבודת תחזוקה' in plan_text and 'ארון כלים' in plan_text
          and 'עמדת הדרכה' not in plan_text and 'סל״ס' not in plan_text)
    lbl = page.locator('.plan-fixture', has_text='עמדת עבודת תחזוקה')
    check('new label fits its table', lbl.evaluate('e => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1'))

    # kit list shows name and note
    page.goto(BASE + '/kits?status=all'); page.wait_for_load_state('networkidle')
    check('kit list shows the catalog kit name', 'MK-82 F/B' in page.locator('tbody').inner_text())
    browser.close()

failed = [n for n, ok in results if not ok]
print(f'\n{len(results) - len(failed)}/{len(results)} checks passed')
print('console errors:', errors or 'none')
sys.exit(1 if failed or errors else 0)
