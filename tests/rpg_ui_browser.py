"""Offline Chromium regression for fully visual RPG authoring, preview and seed settings."""
import os,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as temp,sync_playwright() as p:
    exe=os.environ.get('CHROMIUM_PATH')
    browser=p.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
    page=browser.new_context(offline=True,accept_downloads=True).new_page()
    errors=[];dialogs=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:(dialogs.append(d.message),d.accept()))
    page.goto((root/'index.html').as_uri())
    rpg=page.locator('#rpg')
    def add_char(name):
        page.locator('#addChar').click()
        field=page.locator('#characters input').last
        field.fill(name);field.press('Tab')
    add_char('Hero');add_char('Merchant')
    rpg.get_by_role('button',name='啟用 RPG 模組',exact=True).click()
    def sec(k,opn=True):
        section=rpg.locator(f'[data-rpg-section="{k}"]')
        if opn and not section.evaluate('(d)=>d.open'):section.locator('summary').click()
        return section
    def rows(k):return sec(k).locator('[data-rpg-row]')
    def add(k,label):
        sec(k).get_by_role('button',name=label,exact=True).click()
        return rows(k).last
    def setf(scope,label,val):
        field=scope.get_by_label(label,exact=True);field.fill(str(val));field.press('Tab')
    def choose(scope,label,val):scope.get_by_label(label,exact=True).select_option(val)
    def rowid(row):return row.get_attribute('data-rpg-row')
    setf(rpg,'正式專案 RPG 隨機種子',98765)
    hp=add('stats','＋能力值');hp_id=rowid(hp);setf(hp,'能力值名稱','HP');setf(hp,'能力值初始值',30)
    atk=add('stats','＋能力值');atk_id=rowid(atk);setf(atk,'能力值名稱','Attack')
    defense=add('stats','＋能力值');def_id=rowid(defense);setf(defense,'能力值名稱','Defense');setf(defense,'能力值初始值',0)
    choose(rpg,'HP 能力值',hp_id)
    setf(sec('slots'),'新增裝備部位 ID','hand');sec('slots').get_by_role('button',name='＋裝備部位',exact=True).click()
    loc=add('locations','＋地區');town=rowid(loc);setf(loc,'地區名稱','Town')
    loc2=add('locations','＋地區');forest=rowid(loc2);setf(loc2,'地區名稱','Forest')
    route=add('routes','＋路線');setf(route,'旅行耗時（分鐘）',45)
    sword=add('items','＋物品');sword_id=rowid(sword);setf(sword,'物品名稱','Sword');choose(sword,'物品種類','equipment')
    bonus=sword.locator('[data-rpg-map="bonuses"]');choose(bonus,'新增目標',atk_id);bonus.get_by_role('button',name='＋能力加成',exact=True).click();setf(bonus,'加成數值',8)
    potion=add('items','＋物品');potion_id=rowid(potion);setf(potion,'物品名稱','Potion');choose(potion,'物品種類','consumable')
    effects=potion.locator('[data-rpg-map="effects"]');choose(effects,'新增目標',hp_id);effects.get_by_role('button',name='＋消耗效果',exact=True).click();setf(effects,'效果數值',15)
    skill=add('skills','＋技能');skill_id=rowid(skill);setf(skill,'技能名稱','Strike');choose(skill,'攻擊能力',atk_id);choose(skill,'防禦能力',def_id);setf(skill,'固定傷害',40)
    hero=add('actors','＋角色設定');hero_id=rowid(hero);setf(hero,'初始金幣',100)
    m=hero.locator('[data-rpg-map="items"]');choose(m,'新增目標',sword_id);m.get_by_role('button',name='＋庫存物品',exact=True).click()
    hero.locator('[data-rpg-map="equipment"]').get_by_role('button',name='＋初始裝備',exact=True).click()
    hero.locator('[data-rpg-map="skills"]').get_by_role('button',name='＋已學技能',exact=True).click()
    merchant=add('actors','＋角色設定');merchant_id=rowid(merchant);setf(merchant,'初始金幣',50)
    m=merchant.locator('[data-rpg-map="items"]');choose(m,'新增目標',potion_id);m.get_by_role('button',name='＋庫存物品',exact=True).click();setf(m,'物品數量',5)
    shop=add('shops','＋商店');shop_id=rowid(shop);choose(shop,'商店角色',merchant_id)
    shop.get_by_role('button',name='＋商店商品',exact=True).click();choose(shop,'交易物品',potion_id);setf(shop,'玩家購入價格',7);setf(shop,'玩家售出價格',3)
    assert '✓ RPG 設定有效' in rpg.locator('[data-rpg-report]').inner_text()
    sandbox=rpg.locator('[data-rpg-sandbox]')
    def runtime(type):rpg.get_by_label('RPG 動作樣板').select_option(type)
    def execute():rpg.get_by_role('button',name='執行 RPG 動作',exact=True).click()
    def snapshot():return json.loads(rpg.locator('[data-rpg-state]').inner_text())
    assert rpg.get_by_label('RPG 隨機種子',exact=True).input_value()=='98765'
    rpg.get_by_role('button',name='重置試玩',exact=True).click()
    assert 'Town' in rpg.locator('[data-rpg-visual]').inner_text()
    assert 'Sword × 1' in rpg.locator('[data-rpg-visual]').inner_text()
    assert 'Attack：18' in rpg.locator('[data-rpg-visual]').inner_text()
    runtime('trade');choose(sandbox,'行動角色',hero_id);choose(sandbox,'交易商店',shop_id);choose(sandbox,'交易物品',potion_id);setf(sandbox,'交易數量',2);execute()
    assert snapshot()['actors'][hero_id]['coins']==86
    assert snapshot()['actors'][hero_id]['items'][potion_id]==2
    assert 'Potion × 2' in rpg.locator('[data-rpg-visual]').inner_text()
    rpg.get_by_role('button',name='撤回 RPG 動作',exact=True).click();assert snapshot()['actors'][hero_id]['coins']==100
    runtime('combat_start');execute()
    assert snapshot()['combat']['winner'] is None
    runtime('attack');choose(sandbox,'攻擊目標',merchant_id);execute()
    assert snapshot()['combat']['winner']==0
    assert '勝利隊伍：1' in rpg.locator('[data-rpg-visual]').inner_text()
    runtime('travel');choose(sandbox,'旅行目的地',forest);execute()
    assert snapshot()['time']==45 and '00:45' in rpg.locator('[data-rpg-visual]').inner_text()
    # Invalid runtime action must not mutate state.
    before=snapshot();runtime('trade');choose(sandbox,'交易物品',potion_id);execute()
    assert snapshot()==before and 'different location' in rpg.locator('[data-rpg-result]').inner_text()
    # Advanced action JSON retains arbitrary validated-action syntax for authors.
    sec('action-json');rpg.get_by_label('RPG 動作 JSON').fill('{"type":"wait","minutes":5}');rpg.get_by_label('RPG 動作 JSON').press('Tab');execute()
    assert snapshot()['time']==50
    # Authoring data are unchanged by runtime transactions.
    with page.expect_download() as x:page.locator('#save').click()
    out=Path(temp)/'rpg.json';x.value.save_as(out);proj=json.loads(out.read_text(encoding='utf8'))
    assert proj['rpgSeed']==98765
    ah=next(a for a in proj['rpg']['actors'] if a['id']==hero_id)
    assert ah['coins']==100 and ah['items']=={sword_id:1} and ah['equipment']['hand']==sword_id
    assert len(proj['rpg']['shops'])==1 and len(proj['rpg']['skills'])==1
    # Disabling must preserve project settings while event actions refer to RPG.
    page.locator('#addEvent').click()
    event_action=page.locator('#events label').filter(has_text='RPG 事件動作 JSON').locator('textarea')
    if event_action.count(): # newer event-integrated workbench
        event_action.fill('[{"type":"wait","minutes":5}]');event_action.press('Tab')
        rpg.get_by_role('button',name='停用 RPG 模組',exact=True).click()
        assert any('事件仍含 RPG 動作' in msg for msg in dialogs)
        assert rpg.get_by_role('button',name='重置試玩',exact=True).count()==1
        page.locator('#events').get_by_role('button',name='移除事件',exact=True).click()
    # Explicit disable without dependencies removes both configuration and authored seed.
    rpg.get_by_role('button',name='停用 RPG 模組',exact=True).click()
    with page.expect_download() as x:page.locator('#save').click()
    out=Path(temp)/'disabled.json';x.value.save_as(out);disabled=json.loads(out.read_text(encoding='utf8'))
    assert 'rpg' not in disabled and 'rpgSeed' not in disabled
    assert not errors,errors
    browser.close()
print('OK real offline RPG UI: typed stats, locations, routes, equipment/effects, skills, actors, shops, runtime actions, preview, replay, errors and export preservation.')
