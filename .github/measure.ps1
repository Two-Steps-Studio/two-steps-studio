$ErrorActionPreference = "Stop"
$js = @'
const page = `<!doctype html><title>m</title><canvas id=c width=1200 height=700></canvas><script>
window.keep=[];for(let i=0;i<200;i++)keep.push(new Array(50000).fill(i));
const x=c.getContext('2d');let n=0,k=0;(function d(){n++;x.clearRect(0,0,1200,700);for(let i=0;i<800;i++){x.fillStyle='hsl('+((i+n)%360)+' 60% 50%)';x.fillRect((i*37+n)%1200,(i*53)%700,30,30)}requestAnimationFrame(d)})();
setInterval(()=>{fetch('/ping?frames='+n+'&state='+document.visibilityState);n=0},1000)</script>`;
require('http').createServer((q,r)=>{ if(q.url.startsWith('/ping')) console.log(new Date().toISOString()+q.url); r.setHeader('content-type','text/html'); r.end(q.url.startsWith('/api')?'{}':page)}).listen(5899);
'@
Set-Content $env:RUNNER_TEMP\s.js $js
$srv = Start-Process node -ArgumentList "$env:RUNNER_TEMP\s.js" -RedirectStandardOutput $env:RUNNER_TEMP\log.txt -PassThru -NoNewWindow
$env:TSS_SITE_URL = "http://localhost:5899/"
$app = Start-Process src-tauri\target\debug\tss-desktop.exe -PassThru
Add-Type 'using System;using System.Runtime.InteropServices;public class W{[DllImport("user32.dll")]public static extern bool ShowWindow(IntPtr h,int c);}'
function Measure-It($name) {
  Start-Sleep 5
  $a = (Get-Process msedgewebview2 | Measure-Object CPU -Sum).Sum
  $l = (Get-Content $env:RUNNER_TEMP\log.txt).Count
  Start-Sleep 10
  $p = Get-Process msedgewebview2
  $b = ($p | Measure-Object CPU -Sum).Sum
  $ws = ($p | Measure-Object WorkingSet64 -Sum).Sum / 1MB
  $pr = ($p | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB
  Get-Date -Format o; if (Test-Path diag.txt) { Get-Content diag.txt; Clear-Content diag.txt }
  "RESULT {0}: cpu {1:n1}% of a core, working set {2:n0} MB, private {3:n0} MB" -f $name, (($b-$a)*10), $ws, $pr
  Get-Content $env:RUNNER_TEMP\log.txt | Select-Object -Skip $l
}
Start-Sleep 12
$app.Refresh(); $h = $app.MainWindowHandle
"window $h"
Measure-It "visible"
[W]::ShowWindow($h, 0) | Out-Null
Measure-It "hidden, before this change"
[W]::ShowWindow($h, 5) | Out-Null
Start-Sleep 2
$app.Refresh(); $app.CloseMainWindow()
Measure-It "hidden, with this change"
Start-Process src-tauri\target\debug\tss-desktop.exe
Measure-It "shown again"
[W]::ShowWindow($h, 6) | Out-Null
Measure-It "minimized, with this change"
Stop-Process $app -Force; Stop-Process $srv -Force
