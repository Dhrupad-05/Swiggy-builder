"""Simulate external HTTP boundaries in Chromium only. No real accounts or orders."""
import os,json,time
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None,args=['--no-sandbox'])
    for width in [390,1280]:
        page=browser.new_page(viewport={'width':width,'height':844})
        page.set_default_timeout(6000)
        user={'id':'test-user','email':'student@example.invalid','aud':'authenticated','app_metadata':{},'user_metadata':{}}
        session={'access_token':'test-access','token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'refresh_token':'mock','user':user}
        page.route('**/auth/v1/**',lambda route:route.fulfill(json=session if 'token?' in route.request.url else user))
        room=dict(id='r',host=True,invite='a'*20,kitchen='Test kitchen',label='Test wing',phase='open',revision=1,closes='2099-01-01T00:00:00Z',people={'test-user':'Host'},menu=[dict(id='d',name='Test dish',available=True,price=2000,veg=True)],lines=[],limit=0,address='Test gate')
        def handle(route):
            data=route.request.post_data_json
            op=data['op']
            if op=='create':
                assert data['mode']==('solo' if width==1280 else 'hostel')
                room.update(mode=data['mode'],pin=data.get('pin'))
            if op=='change': room['lines']=[dict(id='d',user='test-user',qty=1)]
            if op=='review' and width==390 and not data.get('replace'):
                route.fulfill(status=409,json={'error':'Unknown cart','cartConflict':'test','preview':{'address':'Old gate','items':['2 × Previous dish']}})
                return
            if op=='review':
                if width==390:assert data.get('fingerprint')=='test'
                room.update(phase='review',bill=dict(total=2500,delivery=500,base=2000,other=0,cash=True,methods=['Cash'],shares={'test-user':2500}))
            assert op!='place'
            result={'orders':[],'nearby':{'results':[{'name':'Nearby kitchen','id':'n','distanceKm':1.3}],'next':None},'board':[],'status':{'connected':True},'list':[],'addresses':[{'address':'Test gate','id':'a'}],'search':{'results':[{'name':'Test kitchen','id':'k'}],'next':None}}.get(op,room)
            route.fulfill(json=result)
        page.route('**/api/campus',handle)
        page.goto(os.getenv("BASE_URL","http://localhost:3000"))
        page.get_by_label('Email address').fill(user['email'])
        page.locator('input[type=password]').fill('test-password')
        page.get_by_role('button',name='Sign in',exact=True).click()
        expect(page.get_by_text('Nearby kitchen')).to_be_visible()
        page.get_by_label('Dark mode').click()
        expect(page.locator('html')).to_have_attribute('data-theme','dark')
        page.wait_for_timeout(350)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if os.getenv('CAPTURE'): page.screenshot(path=f'/tmp/home{width}.png')
        page.get_by_label('My orders').click()
        expect(page.get_by_text('No Swiggy orders returned.')).to_be_visible()
        page.keyboard.press('Escape')
        page.get_by_text('Choose on map').click()
        expect(page.locator('.leaflet-container')).to_be_visible()
        page.get_by_label('Search KIIT hostels').fill('KP-25D')
        page.locator('.map-list button').first.click()
        expect(page.get_by_text('KP 25 · directory pin')).to_be_visible()
        page.wait_for_timeout(550)
        if os.getenv('CAPTURE'):page.screenshot(path=f'/tmp/hostels{width}.png')
        page.get_by_text('Pin map centre').click()
        page.get_by_text('Use this pin').click()
        expect(page.get_by_text('Change pickup pin')).to_be_visible()
        page.get_by_label('Search restaurants').fill('meal')
        page.get_by_role('button',name='Search',exact=True).click()
        page.get_by_text('Test kitchen').click()
        expect(page.get_by_text('Just me')).to_have_attribute('aria-pressed','true')
        if width==390:
            page.get_by_text('Hostel',exact=True).click()
            page.get_by_label('Hostel or pickup point').fill('KP-25D')
        page.get_by_role('checkbox').check()
        page.get_by_text('Open cart',exact=True).click()
        page.get_by_text('ADD',exact=True).click()
        page.get_by_text('Review on Swiggy').click()
        page.get_by_role('dialog').get_by_text('Change delivery address').click()
        page.get_by_role('dialog').get_by_text('Test gate',exact=True).click()
        page.get_by_text('Confirm delivery address').click()
        page.get_by_text('Sync and review').click()
        if width==390:
            expect(page.get_by_text('Old gate')).to_be_visible()
            expect(page.get_by_text('2 × Previous dish')).to_be_visible()
            expect(page.get_by_role('dialog').get_by_text('Test gate',exact=True)).to_be_visible()
            page.get_by_text('Replace existing items…').click()
            page.get_by_text('Clear and sync').click()
        page.get_by_text('Place order · ₹25').click()
        expect(page.get_by_text('Confirm COD · ₹25')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.keyboard.press('Escape')
        expect(page.get_by_role('dialog')).to_have_count(0)
        print(width,'student flow passed')
        page.close()
    browser.close()
