"""Offline Chromium regression for the isolated, opt-in reader preview."""
import json, os, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ["catalog.js", "events.js", "rpg.js", "direction.js", "interaction.js", "core.js", "reader.js", "reader-ui.js"]

def run():
    with tempfile.TemporaryDirectory(prefix="uge-reader-") as tmp, sync_playwright() as playwright:
        entry = Path(tmp) / "reader.html"
        scripts = "".join(f'<script src="{(ROOT/"src"/name).as_uri()}"></script>' for name in SCRIPTS)
        entry.write_text("""<!doctype html><meta charset="utf-8"><input id="outside" aria-label="外部輸入"><div id="host"></div><div id="second"></div>""" + scripts + """
<script>
const project=UGE.fresh(),s=project.scenes[0],left=UGE.scene('左路'),right=UGE.scene('右路');
project.scenes.push(left,right);s.pages[0].text='第一頁 🐱';left.pages[0].text='左側正文';right.pages[0].text='右側正文';
s.choices=[{id:'left',label:'向左',target:left.id,when:[],effects:[]},{id:'right',label:'向右',target:right.id,when:[],effects:[]}];
const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
window.events=[];document.addEventListener('keydown',e=>events.push({key:e.key,defaultPrevented:e.defaultPrevented}));
const session=UGEReader.create(project,{storage,preferences:{textSpeed:10,autoDelayMs:100}});
window.reader=UGEReaderUI.mount(document.getElementById('host'),session,{animate:false,onChange:s=>events.push({mode:s.mode}),onError:e=>events.push({error:e.message})});
</script>""", encoding="utf-8")
        exe = os.environ.get("CHROMIUM_PATH")
        browser = playwright.chromium.launch(executable_path=exe, args=["--no-sandbox"]) if exe else playwright.chromium.launch(args=["--no-sandbox"])
        context = browser.new_context(offline=True)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.goto(entry.as_uri())
        root = page.get_by_role("region", name="閱讀預覽")
        assert root.count() == 1
        assert root.locator('[data-reader="text"]').inner_text() == ""
        page.evaluate("reader.tick(200)")
        assert root.locator('[data-reader="text"]').inner_text() == "第一"
        # An external editable control must remain independent of this preview.
        page.locator("#outside").fill("typed")
        page.locator("#outside").press("Enter")
        assert page.evaluate("reader.session.route().length") == 0
        assert page.evaluate("events.at(-1).defaultPrevented") is False
        # Scoped keyboard reveals then advances; it does not choose automatically.
        root.focus()
        page.keyboard.press("ArrowRight")
        assert root.locator('[data-reader="text"]').inner_text() == "第一頁 🐱"
        page.keyboard.press("ArrowRight")
        assert root.get_by_role("button", name="向左").is_visible()
        page.evaluate("reader.tick(1000)")
        assert page.evaluate("reader.session.route().length") == 1
        root.get_by_role("button", name="向左").click()
        root.get_by_role("button", name="顯示全文", exact=True).first.click()
        root.get_by_text("閱讀紀錄", exact=True).click()
        page.wait_for_function("document.querySelector('.uge-reader-log').textContent.includes('左側正文')")
        root.get_by_role("button", name="回退").click()
        assert "左側正文" not in root.locator(".uge-reader-log").inner_text()
        root.get_by_role("button", name="向右").click()
        assert page.evaluate("reader.session.route().at(-1).action") == "right"
        root.get_by_text("閱讀設定", exact=True).click()
        root.locator('[data-reader-setting="reducedMotion"]').check()
        assert root.locator('[data-reader="text"]').inner_text() == "右側正文"
        root.locator('[data-reader-setting="highContrast"]').check()
        assert root.get_attribute("data-contrast") == "true"
        root.locator('[data-reader-setting="fontScale"]').fill("1.5")
        assert page.evaluate("reader.session.preferences().fontScale") == 1.5
        assert root.locator('[data-reader="text"]').evaluate("(n)=>n.style.fontSize") == "150%"
        root.locator('[data-reader-setting="masterVolume"]').fill("0.4")
        count = page.evaluate("reader.session.route().length")
        root.locator('[data-reader-setting="masterVolume"]').press("Enter")
        assert page.evaluate("reader.session.route().length") == count
        root.get_by_role("button", name="儲存閱讀偏好").click()
        assert page.evaluate("values.size") == 1
        # Destroy removes only preview subtree/handler; remount is independent.
        page.evaluate("reader.destroy()")
        assert root.count() == 0
        page.locator("#outside").focus()
        page.keyboard.press("ArrowRight")
        assert page.evaluate("events.at(-1).defaultPrevented") is False
        page.evaluate("window.reader=UGEReaderUI.mount(document.getElementById('second'),UGEReader.create(project,{preferences:{textSpeed:20}}),{animate:true})")
        page.wait_for_function("reader.session.view().visibleCount > 0")
        assert root.count() == 1
        page.evaluate("reader.destroy()")
        assert root.count() == 0
        page.evaluate('''() => {
            project.interaction=UGEInteraction.empty();
            project.interaction.tones=[{id:'warm',name:'Warm',initial:0}];
            project.interaction.dialogue=[{page:project.scenes[0].pages[0].id,variants:[{id:'warm_variant',tone:'warm',text:'實際顯示變體',when:[]}]}];
            window.reader=UGEReaderUI.mount(document.getElementById('host'),UGEReader.create(project,{preferences:{textSpeed:0}}),{animate:false});
        }''')
        assert root.locator('[data-reader="text"]').inner_text() == "實際顯示變體"
        assert page.evaluate("reader.session.view().variant") == "warm_variant"
        page.evaluate("reader.destroy()")
        assert not errors, errors
        browser.close()
        print("OK offline reader preview: real keyboard scope, choices, rollback backlog, settings, save, remount and animation")

if __name__ == "__main__":
    run()
