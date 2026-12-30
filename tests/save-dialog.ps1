# Drive only the native PNG save dialog owned by our test process.
$AppProcess = [int]$env:ATLAS_TEST_PID
$Destination = $env:ATLAS_TEST_PATH
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$element = [System.Windows.Automation.AutomationElement]
$scope = [System.Windows.Automation.TreeScope]
$processCondition = [System.Windows.Automation.PropertyCondition]::new($element::ProcessIdProperty, $AppProcess)
$expected = [System.Windows.Automation.PropertyCondition]::new($element::NameProperty, 'Export player handout')
$filter = [System.Windows.Automation.AndCondition]::new($processCondition, $expected)
$until = [DateTime]::UtcNow.AddSeconds(20)
do {
  $dialog = $element::RootElement.FindFirst($scope::Children, $filter)
  if (!$dialog) {
    foreach ($window in $element::RootElement.FindAll($scope::Children, $processCondition)) {
      $dialog = $window.FindFirst($scope::Descendants, $filter)
      if ($dialog) { break }
    }
  }
  if ($dialog) { break }
  Start-Sleep -Milliseconds 150
} while ([DateTime]::UtcNow -lt $until)
if (!$dialog) { throw 'No save dialog on the Lantern Atlas test window' }
Start-Sleep -Milliseconds 750
function Find-DialogControl($controlId,$className) {
  $control = [System.Windows.Automation.PropertyCondition]::new($element::AutomationIdProperty,$controlId)
  $name = [System.Windows.Automation.PropertyCondition]::new($element::ClassNameProperty,$className)
  $dialog.FindFirst($scope::Descendants,[System.Windows.Automation.AndCondition]::new($control,$name))
}
$save = Find-DialogControl '1' 'Button'
if(!$save -or !$save.Current.NativeWindowHandle) { throw 'Missing native Save button' }
if (!$Destination.EndsWith('.png') -or !$Destination.StartsWith((Join-Path (Get-Location).Path '.cache\win-'))) { throw 'Wrong test output folder' }
if (Test-Path -LiteralPath $Destination) { throw 'The test must use a fresh destination' }
$output = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Bellwater.png'
if (Test-Path -LiteralPath $output) { throw 'An existing handout is in Documents. Leaving it untouched.' }
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class SaveDialogTest {
  [DllImport("user32.dll", CharSet=CharSet.Unicode)]
  public static extern bool PostMessage(IntPtr hWnd, int message, IntPtr wParam, IntPtr lParam);
}
"@
# Accept the suggested name. Never click a file replacement prompt.
[void][SaveDialogTest]::PostMessage([IntPtr]$save.Current.NativeWindowHandle, 0x00F5, [IntPtr]::Zero, [IntPtr]::Zero)
for ($i = 0; $i -lt 100; $i++) {
  if (Test-Path -LiteralPath $output) { break }
  Start-Sleep -Milliseconds 100
}
if (!(Test-Path -LiteralPath $output)) { throw 'No new Bellwater.png in the default Documents folder' }
if ((Get-FileHash -LiteralPath $output).Hash -ne (Get-FileHash -LiteralPath 'portfolio\Bellwater.png').Hash) { throw 'The generated image differs from the Windows reference. Leaving it in place.' }
Move-Item -LiteralPath $output -Destination $Destination
