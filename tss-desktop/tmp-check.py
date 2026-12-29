import ctypes, glob, json, os, shutil, subprocess, time, traceback, urllib.request, winreg
import websocket
from PIL import ImageGrab
from pywinauto import Desktop, mouse
os.makedirs("shots", exist_ok=True)
u = ctypes.windll.user32
n = [0]
def shot(name):
    n[0] += 1
    ImageGrab.grab(all_screens=True).save(f"shots/{n[0]:02d}-{name}.png")
def step(f):
    print("==", f.__name__, flush=True)
    try: f()
    except Exception: print(traceback.format_exc()[-700:]); shot("ERR-" + f.__name__)
setup = glob.glob("tss-desktop/src-tauri/target/debug/bundle/nsis/*.exe")[0]
subprocess.run([setup, "/S"], check=True)
root = os.path.join(os.environ["LOCALAPPDATA"], "Two Steps Studio")
print(os.listdir(root))
exe = os.path.join(root, "tss-desktop.exe")
game = r"C:\Gry\Pixel & Courier"
os.makedirs(game, exist_ok=True)
shutil.copy(r"C:\Windows\System32\timeout.exe", game + r"\Game.exe")
data = os.path.join(os.environ["APPDATA"], "gg.twostepsstudio.desktop")
os.makedirs(data, exist_ok=True)
entry = dict(gameId="7", releaseId="r", version="1.0", platform="windows", installDir=game, executablePath="Game.exe", manifest=[], installedAt="2026", updatedAt="2026")
json.dump({"7": entry}, open(data + r"\game-library.json", "w"))
env = dict(os.environ, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS="--remote-debugging-port=9222 --remote-allow-origins=*")
def start(*args):
    p = subprocess.Popen([exe, *args], env=env, creationflags=subprocess.CREATE_NO_WINDOW)
    for _ in range(60):
        time.sleep(1)
        try:
            t = [t for t in json.load(urllib.request.urlopen("http://127.0.0.1:9222/json")) if "twostepsstudio.gg" in t["url"]]
            if t: time.sleep(4); return p
        except Exception: pass
    raise Exception("site did not open")
def js(code):
    t = [t for t in json.load(urllib.request.urlopen("http://127.0.0.1:9222/json")) if t["type"] == "page"][0]
    ws = websocket.create_connection(t["webSocketDebuggerUrl"], timeout=40)
    ws.send(json.dumps(dict(id=1, method="Runtime.evaluate", params=dict(expression=f"(async()=>{{{code}}})()", awaitPromise=True, returnByValue=True))))
    r = json.loads(ws.recv()); ws.close()
    r = r["result"]
    return r["result"].get("value") if "exceptionDetails" not in r else r
inv = "const inv=window.__TAURI__.core.invoke;"
def win(): return u.FindWindowW(None, "Two Steps Studio")
def visible(): return bool(u.IsWindowVisible(win()))
P = [None]
def open_and_settings():
    P[0] = start(); shot("open")
    print(js(inv + "return await inv('app_settings_get')"))
    print("set", js(inv + "await inv('app_settings_set',{setting:'autostart',on:true}); return await inv('app_settings_get')"))
    k = winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run")
    print("RUN", winreg.QueryValueEx(k, "Two Steps Studio"))
def disk_space():
    print(js(inv + """return await new Promise(async done => {
      for (const e of ['error','complete','cancelled']) window.__TAURI__.event.listen('game-sync-'+e, x => done([e, x.payload]));
      const r = await inv('game_sync_start', {payload:{gameId:'7',releaseId:'r',version:'1',platform:'windows',mode:'repair',installDir:'C:\\\\Gry\\\\Pixel & Courier',executablePath:'Game.exe',files:[{path:'big.pak',size:5e14,sha256:'a'.repeat(64),signedUrl:'https://x.supabase.co/f'}]}});
      if (!r.success) done(r); setTimeout(()=>done('timeout'), 30000)})"""))
def folder():
    print(js(inv + "return [await inv('game_open_folder',{gameId:'7'}), await inv('game_open_folder',{gameId:'9'})]")); time.sleep(4); shot("folder")
def tray_menu():
    for w in Desktop(backend="uia").windows():
        if w.class_name() == "CabinetWClass": w.close()
    bar = Desktop(backend="uia").window(class_name="Shell_TrayWnd")
    names = [(b.window_text(), b) for b in bar.descendants(control_type="Button")]
    print([a for a, _ in names])
    icon = next((b for a, b in names if a.startswith("Two Steps Studio")and "running" not in a), None)
    if icon is None:
        next(b for a, b in names if "idden" in a or "Chevron" in a).click_input(); time.sleep(2)
        for w in Desktop(backend="uia").windows():
            if "verflow" in w.class_name() or "verflow" in w.window_text():
                bs = [(b.window_text(), b) for b in w.descendants(control_type="Button")]; print([a for a, _ in bs])
                icon = icon or next((b for a, b in bs if "Two Steps" in a), None)
    icon.click_input(button="right"); time.sleep(2); shot("tray-menu")
    u.keybd_event(0x26, 0, 0, 0)
    items = Desktop(backend="uia").window(class_name="#32768").descendants(control_type="MenuItem")
    print([i.window_text() for i in items])
    items[0].click_input(); time.sleep(1)
    print("status after tray start", js(inv + "return await inv('game_get_status',{gameId:'7'})"))
def notify_visible():
    u.SetForegroundWindow(win()); time.sleep(1)
    js(inv + "await inv('app_notify',{title:'WIDOCZNE',text:'nie powinno sie pokazac',path:'/pl'})"); time.sleep(3); shot("no-toast")
def hide_and_notify():
    js(inv + "window.ticks=0; setInterval(()=>window.ticks++, 60000); await inv('window_button',{button:'close'})"); time.sleep(2)
    print("visible after X", visible(), "alive", P[0].poll() is None, "hidden", js("return document.hidden"))
    js(inv + "await inv('app_notify',{title:'Two Steps Studio',text:'mira skomentował(a) Twój wpis',path:'/pl/community'})")
    time.sleep(2); shot("toast")
    for w in Desktop(backend="uia").windows():
        if "otification" in w.window_text():
            print("toast window", w.window_text(), w.rectangle())
            r = w.rectangle(); mouse.click(coords=((r.left + r.right)//2, (r.top + r.bottom)//2)); break
    time.sleep(6); shot("after-click"); print("visible", visible(), js("return location.href"))
def hidden_timers():
    js(inv + "window.ticks=0; setInterval(()=>window.ticks++, 60000); await inv('window_button',{button:'close'})"); time.sleep(200)
    print("minute timer ticks in 200 s hidden", js("return [window.ticks, document.hidden]"))
def x_quits():
    subprocess.Popen([exe]).wait(20); time.sleep(3); print("second launch shows", visible())
    js(inv + "await inv('app_settings_set',{setting:'closeToTray',on:false}); inv('window_button',{button:'close'})"); time.sleep(4)
    print("exited", P[0].poll())
def starts_hidden():
    P[0] = start("--hidden"); print("visible", visible(), js("return [location.href, document.hidden]")); shot("started-hidden")
    subprocess.Popen([exe]).wait(20); time.sleep(3); print("then shown", visible(), js("return document.hidden")); shot("shown")
def dnd_off():
    u.keybd_event(0x5B,0,0,0); u.keybd_event(0x4E,0,0,0); u.keybd_event(0x4E,0,2,0); u.keybd_event(0x5B,0,2,0); time.sleep(3); shot("center")
    for w in Desktop(backend="uia").windows():
        for b in w.descendants(control_type="Button"):
            if "isturb" in b.window_text(): print("dnd", b.window_text()); b.click_input(); time.sleep(1); shot("dnd"); u.keybd_event(0x1B,0,0,0); return
    u.keybd_event(0x1B,0,0,0)
for f in (open_and_settings, dnd_off, disk_space, folder, tray_menu, notify_visible, hide_and_notify, hidden_timers, x_quits, starts_hidden): step(f)
for p in glob.glob(os.path.join(os.environ["LOCALAPPDATA"], "gg.twostepsstudio.desktop", "logs", "*")): print(p, open(p, encoding="utf-8").read())
print(open(data + r"\settings.json").read() if os.path.exists(data + r"\settings.json") else "no settings")
