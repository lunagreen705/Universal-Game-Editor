import os,tempfile,json
from pathlib import Path
import struct,zlib
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as td,sync_playwright() as p:
    temp=Path(td)
    for name,foot in [('base',7),('candidate',9)]:
        def chunk(tag,data):return struct.pack('!I',len(data))+tag+data+struct.pack('!I',zlib.crc32(tag+data)&0xffffffff)
        rows=bytearray()
        for y in range(10):
            rows.append(0)
            for x in range(10):rows.extend((15,20,25,255) if (x,y) in [(2,1),(8,foot)] else (0,0,0,0))
        (temp/(name+'.png')).write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',10,10,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(rows))+chunk(b'IEND',b''))
    browser=p.chromium.launch(**({'executable_path':os.environ['CHROMIUM_PATH']} if os.environ.get('CHROMIUM_PATH') else {}),args=['--no-sandbox']);page=browser.new_context(offline=True).new_page();requests=[];page.on('request',lambda r:requests.append(r.url));page.goto((root/'index.html').as_uri())
    page.locator('#spriteAudit').get_by_label('母圖 本機圖檔').set_input_files(str(temp/'base.png'));page.locator('#spriteAudit').get_by_label('候選 本機圖檔').set_input_files(str(temp/'candidate.png'))
    page.wait_for_function("document.querySelector('#spriteAudit pre').textContent.includes('baselineDeltaPixels')")
    data=json.loads(page.locator('#spriteAudit pre').inner_text());assert data['comparison']['baselineDeltaPixels']==2 and data['comparison']['sameCanvas'] and data['base']['transparent']==98
    page.locator('#spriteAudit').get_by_role('button',name='卸載對照圖').click();assert not page.locator('#spriteAudit img[src]').count();assert not any(x.startswith(('http:','https:')) for x in requests)
    browser.close()
print('OK real offline sprite audit: actual decoded RGBA pixels, footline/base comparison, unload, no requests.')
