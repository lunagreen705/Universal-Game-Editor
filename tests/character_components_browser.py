"""Real offline browser regression for the explicit author component panel."""
import os, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parent.parent
SCRIPTS=["catalog.js","events.js","rpg.js","direction.js","interaction.js","character-components.js","core.js","character-components-ui.js"]

def run():
    with tempfile.TemporaryDirectory(prefix='uge-char-components-') as tmp,sync_playwright() as playwright:
        html=Path(tmp)/'fixture.html'
        scripts="".join(f'<script src="{(ROOT/"src"/name).as_uri()}"></script>' for name in SCRIPTS)
        html.write_text("<!doctype html><meta charset='utf-8'><div id='host'></div>"+scripts+"""
<script>
window.project=UGE.fresh();window.before=JSON.stringify(project);
project.characters=[{id:'hero',name:'Hero'}];
project.assets=[{id:'body',name:'Body',kind:'image',status:'approved',path:'sprites/body.png',notes:''},{id:'face',name:'Face',kind:'image',status:'approved',path:'sprites/face.png',notes:''},{id:'draft',name:'Draft',kind:'image',status:'draft',path:'sprites/draft.png',notes:''}];
window.original=JSON.stringify(project);window.originalObject=project;window.commits=0;
window.mountPanel=()=>UGECharacterComponentsUI.mount(document.getElementById('host'),{project,page:project.scenes[0].pages[0],onChange:next=>{window.project=next;commits++;}});
window.panel=mountPanel();
</script>""",encoding='utf-8')
        exe=os.environ.get('CHROMIUM_PATH')
        browser=playwright.chromium.launch(**({'executable_path':exe} if exe else {}),args=['--no-sandbox'])
        page=browser.new_context(offline=True).new_page()
        errors,requests=[],[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda r:requests.append(r.url))
        page.goto(html.as_uri())
        root=page.locator('[data-character-components=panel]')
        field=lambda key:root.locator(f'[data-component-field="{key}"]')
        click=lambda key:root.locator(f'[data-component-action="{key}"]').click()
        status=root.locator('[data-component-status]')
        click('add-profile')
        assert page.evaluate('commits')==1
        field('slot').fill('hero_body')
        field('layer').fill('10')
        click('add-component')
        assert page.evaluate('commits')==2
        assert field('asset').locator('option').count()==3 # blank + 2 approved
        field('variant-id').fill('idle')
        field('variant-name').fill('Idle')
        field('asset').select_option('body')
        click('add-variant')
        assert '幾何' in status.inner_text()
        assert page.evaluate('commits')==2
        for k,v in [('x','0.5'),('y','1'),('scale','1'),('opacity','1')]:
            field(k).fill(v)
        click('add-variant')
        assert page.evaluate('commits')==3
        field('slot').fill('hero_face')
        field('kind').select_option('expression')
        field('role').select_option('expression')
        field('layer').fill('20')
        click('add-component')
        assert page.evaluate('commits')==4
        assert field('variant-slot').input_value()=='hero_face'
        field('variant-id').fill('smile')
        field('variant-name').fill('Smile')
        field('asset').select_option('face')
        for k,v in [('x','0.55'),('y','0.7'),('scale','0.4'),('opacity','0.9')]:
            field(k).fill(v)
        click('add-variant')
        assert page.evaluate('commits')==5
        field('look-id').fill('happy')
        field('look-name').fill('Happy')
        field('look-part-hero_body').select_option('idle')
        click('add-look')
        assert '明確選擇' in status.inner_text()
        assert page.evaluate('commits')==5
        field('look-part-hero_face').select_option('smile')
        click('add-look')
        assert page.evaluate('commits')==6
        assert page.evaluate('project.scenes[0].pages[0].cues.length')==0
        field('batch').fill('shot_one')
        click('preview')
        assert 'hero_body' in root.locator('[data-component-preview]').inner_text()
        assert page.evaluate('project.scenes[0].pages[0].cues.length')==0
        click('insert')
        assert page.evaluate('commits')==7
        assert page.evaluate('project.scenes[0].pages[0].cues.map(c=>[c.slot,c.layer,c.asset])')==[['hero_body',10,'body'],['hero_face',20,'face']]
        assert page.evaluate('UGEDirection.sample(UGEDirection.compilePage(project,project.scenes[0].pages[0]),0).sprites.map(s=>s.slot)')==['hero_body','hero_face']
        # Same-time insertion rejects and does not mutate existing page cues.
        field('batch').fill('conflict')
        click('insert')
        assert '相同 slot' in status.inner_text()
        assert page.evaluate('commits')==7
        field('look-id').fill('hide')
        field('look-name').fill('Hide')
        field('look-part-hero_body').select_option('__remove__')
        field('look-part-hero_face').select_option('__remove__')
        click('add-look')
        assert page.evaluate('commits')==8
        field('render-look').select_option('hide')
        field('at').fill('100')
        field('batch').fill('shot_hide')
        click('insert')
        assert page.evaluate('commits')==9
        assert page.evaluate('UGEDirection.sample(UGEDirection.compilePage(project,project.scenes[0].pages[0]),100).sprites.length')==0
        assert page.evaluate('JSON.stringify(originalObject)===original')
        # Explicit runtime copy retains ordinary cues but not author registry.
        assert page.evaluate('!Object.hasOwn(UGECharacterComponents.runtimeProjection(project,{acknowledgeAuthoringOnly:true}).project,"characterComponents")')
        # Repair remains explicit on invalid imported registry, not a hidden reset.
        page.evaluate('panel.destroy();project.characterComponents.extra=true;window.panel=mountPanel()')
        assert '清冊目前無效' in root.inner_text()
        fixed=page.evaluate('JSON.stringify({...project.characterComponents,extra:undefined})')
        field('registry-json').fill(fixed)
        click('apply-json')
        assert page.evaluate('!Object.hasOwn(project.characterComponents,"extra")')
        assert page.evaluate('commits')==10
        page.evaluate('panel.destroy()')
        assert root.count()==0
        assert not errors,errors
        assert not [u for u in requests if u.startswith(('http://','https://'))],requests
        browser.close()
        print('OK offline component author UI: explicit slots/assets/geometry/look, preview, cue insertion/removal, conflict refusal, immutable runtime copy and repair')

if __name__=='__main__':run()
