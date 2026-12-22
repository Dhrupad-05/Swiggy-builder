"""Simulate external HTTP boundaries in Chromium only. No real accounts or orders."""
import os, json, time, base64
from playwright.sync_api import sync_playwright, expect

USER = {'id': 'test-user', 'email': 'student@example.invalid', 'aud': 'authenticated', 'app_metadata': {}, 'user_metadata': {}}
SESSION = {'access_token': 'test-access', 'token_type': 'bearer', 'expires_in': 3600, 'expires_at': int(time.time()) + 3600, 'refresh_token': 'mock', 'user': USER}

def auth_routes(page):
    page.route('**/auth/v1/**', lambda route: route.fulfill(json=SESSION if 'token?' in route.request.url else USER))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None, args=['--no-sandbox'])
    for width in [390, 1280]:
        page = browser.new_page(viewport={'width': width, 'height': 844})
        page.set_default_timeout(6000)
        auth_routes(page)
        room = dict(id='r', host=True, invite='a' * 20, kitchen='Test kitchen', label='Test wing', phase='open', revision=1, closes='2099-01-01T00:00:00Z', people={'test-user': 'Host'}, menu=[dict(id='d', name='Test dish', available=True, price=2000, veg=True)], lines=[], limit=0, address='Test gate')

        menus = []
        def handle(route):
            data = route.request.post_data_json
            op = data['op']
            assert op != 'scan', 'Device OCR must never upload the photo'
            if op == 'campus':
                action = data['action']
                if action == 'menu':
                    menus.append(dict(key='menu', menu=data['menu'], mine=True, shared=False))
                route.fulfill(json={'menu':{},'meals':dict(menus=menus,reviewer=False),'density':[], 'slots':dict(slots=[],reviewer=False),'visits':[],'events':[]}[action])
                return
            if op == 'create':
                assert data['mode'] == ('solo' if width == 1280 else 'hostel')
                room.update(mode=data['mode'], pin=data.get('pin'),reviewOnly=width==390)
            if op == 'change':
                room['lines'] = [dict(id='d', user='test-user', qty=1)]
            if op == 'verify':
                route.fulfill(json={'verified':True,'total':2500})
                return
            if op == 'track':
                room.update(tracking=dict(status='On the way',eta='12 min',updated=int(time.time()*1000),next=int(time.time()*1000)+60000,done=False))
            if op == 'review' and width == 390 and not data.get('replace'):
                route.fulfill(status=409, json={'error': 'Unknown cart', 'cartConflict': 'test', 'preview': {'address': 'Old gate', 'items': ['2 × Previous dish']}})
                return
            if op == 'review':
                if width == 390:
                    assert data.get('fingerprint') == 'test'
                room.update(phase='review', bill=dict(total=2500, delivery=500, base=2000, other=0, cash=True, methods=['Cash'], shares={'test-user': 2500}))
            assert op != 'place'
            result = {'orders': [], 'nearby': {'results': [{'name': 'Nearby kitchen', 'id': 'n', 'distanceKm': 1.3}], 'next': None}, 'board': [], 'status': {'connected': True}, 'list': [], 'addresses': [{'address': 'Test gate', 'id': 'a'}], 'search': {'results': [{'name': 'Test kitchen', 'id': 'k'}], 'next': None}}.get(op, room)
            route.fulfill(json=result)

        page.route('**/api/campus', handle)
        page.goto(os.getenv("BASE_URL", "http://localhost:3000"))
        page.get_by_label('Email address').fill(USER['email'])
        page.locator('input[type=password]').fill('test-password')
        page.get_by_role('button', name='Sign in', exact=True).click()
        expect(page.get_by_text('Nearby kitchen')).to_be_visible()
        page.get_by_label('Dark mode').click()
        expect(page.locator('html')).to_have_attribute('data-theme', 'dark')
        page.wait_for_timeout(350)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if os.getenv('CAPTURE'):
            page.screenshot(path=f'/tmp/home{width}.png')
        tools=page.get_by_role('navigation',name='Campus tools')
        tools.get_by_text('Mess+',exact=True).click()
        page.locator('.tool-body').get_by_label('Hostel block',exact=True).fill('QC 1')
        page.get_by_text('Use block',exact=True).click()
        page.get_by_text('Add or scan a menu').click()
        image = page.evaluate("""() => {
            const canvas = document.createElement("canvas")
            canvas.width = 1050
            canvas.height = 180
            const ctx = canvas.getContext("2d")
            ctx.fillStyle = "white"
            ctx.fillRect(0, 0, 1050, 180)
            ctx.font = "bold 54px sans-serif"
            ctx.fillStyle = "black"
            ctx.fillText("Monday Lunch Rice and Dal", 24, 74)
            ctx.fillText("Sunday Snacks Samosa", 24, 150)
            return canvas.toDataURL().split(",")[1]
        }""")
        page.get_by_label("Menu photo",exact=True).set_input_files(dict(name="notice.png",mimeType="image/png",buffer=base64.b64decode(image)))
        expect(page.get_by_text('OCR confidence',exact=False)).to_be_visible(timeout=30000)
        assert not menus
        page.get_by_text("Sun · Snacks ·",exact=False).click()
        expect(page.get_by_label("Review dishes")).to_have_value("Samosa")
        page.get_by_text("Mon · Lunch ·",exact=False).click()
        expect(page.get_by_label("Review dishes")).to_have_value("Rice and Dal")
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.get_by_label('Review dishes').fill('Rice and dal')
        page.get_by_text('Save meal',exact=True).click()
        expect(page.locator('.tool-body p',has_text='Rice and dal')).to_be_visible()
        page.get_by_text('Map participation',exact=True).click()
        expect(page.get_by_text('No mapped areas',exact=False)).to_be_visible()
        for title in ['GateSync','BudgetLock','Catering','Dineout']:
            tools.get_by_text(title,exact=True).click()
            expect(page.locator('.tool-body h2')).to_have_text(title)
            if title=='GateSync':
                expect(page.get_by_text('No reviewed slots',exact=False)).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),title
        page.get_by_label('Close campus tools').click()
        page.get_by_label('My orders').click()
        expect(page.get_by_text('No Swiggy orders returned.')).to_be_visible()
        page.keyboard.press('Escape')
        page.get_by_text('Choose on map').click()
        expect(page.locator('.leaflet-container')).to_be_visible()
        page.get_by_label('Search KIIT hostels').fill('KP-25D')
        page.locator('.map-list button').first.click()
        expect(page.get_by_text('KP 25 · directory pin')).to_be_visible()
        page.wait_for_timeout(550)
        if os.getenv('CAPTURE'):
            page.screenshot(path=f'/tmp/hostels{width}.png')
        page.get_by_text('Pin map centre').click()
        page.get_by_text('Use this pin').click()
        expect(page.get_by_text('Change pickup pin')).to_be_visible()
        page.get_by_label('Search restaurants').fill('meal')
        page.get_by_role('button', name='Search', exact=True).click()
        page.get_by_text('Test kitchen').click()
        expect(page.get_by_text('Just me')).to_have_attribute('aria-pressed', 'true')
        if width == 390:
            page.get_by_text('Hostel', exact=True).click()
            page.get_by_label('Hostel or pickup point').fill('KP-25D')
        page.get_by_role('checkbox').check()
        page.get_by_text('Open cart', exact=True).click()
        page.get_by_text('ADD', exact=True).click()
        page.get_by_text('Review on Swiggy').click()
        page.get_by_role('dialog').get_by_text('Change delivery address').click()
        page.get_by_role('dialog').get_by_text('Test gate', exact=True).click()
        page.get_by_text('Confirm delivery address').click()
        page.get_by_text('Sync and review').click()
        if width == 390:
            expect(page.get_by_text('Old gate')).to_be_visible()
            expect(page.get_by_text('2 × Previous dish')).to_be_visible()
            expect(page.get_by_role('dialog').get_by_text('Test gate', exact=True)).to_be_visible()
            page.get_by_text('Replace existing items…').click()
            page.get_by_text('Clear and sync').click()
        page.get_by_text('Review payment · ₹25' if width == 390 else 'Place order · ₹25').click()
        expect(page.get_by_text('Confirm COD · ₹25')).to_have_count(0 if width==390 else 1)
        page.get_by_text('Verify COD without ordering').click()
        expect(page.get_by_text('No order was submitted',exact=False)).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.keyboard.press('Escape')
        expect(page.get_by_role('dialog')).to_have_count(0)
        if width==390:
            room.update(phase='placed',order='test-only',revision=3)
            page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            expect(page.get_by_text('Meetup map',exact=True)).to_be_visible(timeout=11000)
            expect(page.get_by_text('12 min',exact=True)).to_be_visible()
            expect(page.get_by_label('Pickup map')).to_be_visible()
        print(width, 'student flow passed')
        page.close()

    # Matching selections and a separate unreadable cart behind a cooldown.
    for width in [390, 1280, 412]:
        page = browser.new_page(viewport={'width': width, 'height': 844})
        page.set_default_timeout(6000)
        auth_routes(page)
        room = dict(id='r2', host=True, invite='b' * 20, kitchen='Test kitchen', label='Test wing', phase='open', revision=1, closes='2099-01-01T00:00:00Z', people={'test-user': 'Host'}, menu=[dict(id='d', name='Test dish', available=True, price=2000, veg=True)], lines=[], limit=0, address='Test gate', mode='solo')
        fixed = {'value': False, 'reviews': 0}

        def handle2(route):
            data = route.request.post_data_json
            op = data['op']
            if op == 'change':
                room['lines'] = [dict(id='d', user='test-user', qty=1)]
            if op == 'review' and not fixed['value']:
                fixed['reviews'] += 1
                if width == 412 and fixed['reviews'] == 1:
                    route.fulfill(status=429, json={'code':'PROVIDER_RATE_LIMITED','retryAfterMs':1800})
                    return
                if width == 412 and not data.get('checkedEmpty'):
                    route.fulfill(status=409,json={'error':'Unknown cart','kind':'unknown','cartConflict':'checked','preview':{'canCheckEmpty':True,'addressUnmapped':True,'items':[]}})
                    return
                if width == 412:
                    assert data['fingerprint']=='checked' and not data.get('replace')
                    fixed['value']=True
                elif data.get('addressSync'):
                    assert data.get('fingerprint') == 'addr-fp'
                    fixed['value'] = True
                else:
                    route.fulfill(status=409, json={
                        'error': 'Your items match this cart, but Swiggy returned another delivery address. Nothing has been cleared.',
                        'code': 'CART_CONFLICT', 'kind': 'address', 'canSyncAddress': True,
                        'cartConflict': 'addr-fp',
                        'preview': {'addressUnmapped': True, 'restaurant': 'Test kitchen', 'items': ['1 × Test dish']},
                    })
                    return
            if op == 'review':
                room.update(phase='review', bill=dict(total=2500, delivery=500, base=2000, other=0, cash=True, methods=['Cash'], shares={'test-user': 2500}))
            assert op != 'place'
            result = {'orders': [], 'nearby': {'results': [{'name': 'Nearby kitchen', 'id': 'n', 'distanceKm': 1.3}], 'next': None}, 'board': [], 'status': {'connected': True}, 'list': [], 'addresses': [{'address': 'Test gate', 'id': 'a'}], 'search': {'results': [{'name': 'Test kitchen', 'id': 'k'}], 'next': None}}.get(op, room)
            route.fulfill(json=result)

        page.route('**/api/campus', handle2)
        page.goto(os.getenv("BASE_URL", "http://localhost:3000"))
        page.get_by_label('Email address').fill(USER['email'])
        page.locator('input[type=password]').fill('test-password')
        page.get_by_role('button', name='Sign in', exact=True).click()
        expect(page.get_by_text('Nearby kitchen')).to_be_visible()
        page.get_by_label('Search restaurants').fill('meal')
        page.get_by_role('button', name='Search', exact=True).click()
        page.get_by_text('Test kitchen').click()
        page.get_by_text('Open cart', exact=True).click()
        page.get_by_text('ADD', exact=True).click()
        page.get_by_text('Review on Swiggy').click()
        page.get_by_text('Sync and review').click()
        dialog = page.get_by_role('dialog')
        if width == 412:
            sync=dialog.get_by_text('Sync and review')
            expect(sync).to_be_disabled()
            expect(dialog.get_by_text('Swiggy paused requests.', exact=False)).to_be_visible()
            expect(sync).to_be_enabled()
            assert fixed['reviews']==1
            sync.click()
            dialog.get_by_text('I checked Swiggy, it’s empty').click()
            dialog.get_by_text('Accept and sync').click()
            expect(page.get_by_text('Place order · ₹25')).to_be_visible()
            assert fixed['reviews']==3
            print(width,'cooldown and checked cart flow passed')
            page.close()
            continue
        expect(dialog.get_by_text('A Swiggy address that is not in your saved list')).to_be_visible()
        expect(dialog.get_by_text('Your food selections match.')).to_be_visible()
        expect(dialog.get_by_role('button', name='Move cart to this address')).to_be_visible()
        assert dialog.get_by_role('button', name='Replace existing items…').count() == 0
        expect(dialog.get_by_text('Address unavailable')).to_have_count(0)
        dialog.get_by_role('button', name='Move cart to this address').click()
        expect(page.get_by_text('Place order · ₹25')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print(width, 'address conflict recovery passed')
        page.close()
    browser.close()
