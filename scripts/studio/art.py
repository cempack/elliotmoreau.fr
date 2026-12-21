"""Run with Playwright for Python from the repository root."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import base64
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
 p=b.new_page()
 p.add_script_tag(content=Path("scripts/studio/landscapes.js").read_text())
 def bake(name,cmd):
  Path("public/studio/"+name+".png").write_bytes(base64.b64decode(p.evaluate(cmd).split(",")[1]))
 for i in [0,1,2,3,5,7,8]:
  for season in range(3):bake(f"scene-{i}-{season}",f"landscape({i},{season})")
 bake("cat","windowLedge(true,false)")
 bake("awake","windowLedge(true,true)")
 bake("ledge","windowLedge()")
 b.close()
