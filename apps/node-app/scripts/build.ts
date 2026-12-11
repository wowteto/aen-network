import { build } from 'esbuild'
import { cpSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, chmodSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const appRoot = fileURLToPath(new URL('..', import.meta.url))
const repoRoot = join(appRoot, '..', '..')
const releaseRoot = join(repoRoot, 'release')
const unpacked = join(releaseRoot, 'aen-node-app-win-x64')
const version = '5.1.0'

rmSync(unpacked, { recursive: true, force: true })
mkdirSync(unpacked, { recursive: true })

await build({
  entryPoints: [join(appRoot, 'src', 'main.ts')],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  outfile: join(unpacked, 'app.js'),
  sourcemap: false,
  minify: false,
  packages: 'bundle',
  external: ['node:*'],
  logLevel: 'info',
  define: { 'process.env.NODE_ENV': '"production"' },
})

cpSync(join(appRoot, 'web'), join(unpacked, 'web'), { recursive: true })
copyFileSync(join(repoRoot, 'LICENSE'), join(unpacked, 'LICENSE'))
writeFileSync(
  join(unpacked, 'README.txt'),
  `AEN Node App ${version}

A coinless AEN notary node with a local dashboard. No funds, no token, no custody.

1. Double-click launch.vbs (or the Start Menu shortcut after installing).
2. The dashboard opens at http://127.0.0.1:9310.
3. Chain RPC is http://127.0.0.1:9311/rpc (localhost only).
4. Data and keys live in the data/ folder next to this file. Back it up.

This app runs a local node profile by default. Joining a public/candidate network
requires an operator-provided genesis file, peer list and validator key; do not
reuse production keys. No public mainnet or production settlement is claimed.
`,
  'utf8',
)

mkdirSync(join(unpacked, 'runtime'), { recursive: true })
const runtime = process.execPath
copyFileSync(runtime, join(unpacked, 'runtime', basename(runtime)))
if (process.platform !== 'win32') chmodSync(join(unpacked, 'runtime', basename(runtime)), 0o755)

writeFileSync(
  join(unpacked, 'launch.vbs'),
  `Set fso = CreateObject("Scripting.FileSystemObject")
base = fso.GetParentFolderName(WScript.ScriptFullName)
Set shell = CreateObject("WScript.Shell")
shell.Run """" & base & "\\runtime\\node.exe"" """ & base & "\\app.js""", 0, False
`,
  'utf8',
)
writeFileSync(
  join(unpacked, 'aen-node.cmd'),
  `@echo off
cd /d "%~dp0"
"%~dp0runtime\\node.exe" "%~dp0app.js"
`,
  'utf8',
)

const zipPath = join(releaseRoot, `aen-node-app-${version}-win-x64.zip`)
rmSync(zipPath, { force: true })
if (process.platform === 'win32') {
  execFileSync('powershell', [
    '-NoProfile',
    '-Command',
    `Compress-Archive -Path '${join(unpacked, '*')}' -DestinationPath '${zipPath}' -Force`,
  ], { stdio: 'inherit' })
} else {
  execFileSync('tar', ['-czf', zipPath, '-C', unpacked, '.'], { stdio: 'inherit' })
}

const nsis = process.env.NSIS_MAKENSIS ?? (existsSync('C:/Program Files (x86)/NSIS/makensis.exe') ? 'C:/Program Files (x86)/NSIS/makensis.exe' : null)
if (nsis) {
  const nsiPath = join(releaseRoot, 'installer.nsi')
  const setupPath = join(releaseRoot, `AEN-Node-Setup-${version}.exe`)
  writeFileSync(
    nsiPath,
    `Unicode true
!include "MUI2.nsh"
!define APP_NAME "AEN Node"
!define APP_VERSION "${version}"
Name "\${APP_NAME} \${APP_VERSION}"
OutFile "${setupPath}"
InstallDir "$LOCALAPPDATA\\AEN Node"
InstallDirRegKey HKCU "Software\\AENNode" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
VIProductVersion "${version}.0"
VIAddVersionKey "ProductName" "\${APP_NAME}"
VIAddVersionKey "FileVersion" "\${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "Apache-2.0"

!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\\launch.vbs"
!define MUI_FINISHPAGE_RUN_TEXT "Launch AEN Node"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Section "AEN Node"
  SetOutPath "$INSTDIR"
  File /r "${unpacked}\\*"
  WriteRegStr HKCU "Software\\AENNode" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AENNode" "DisplayName" "\${APP_NAME}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AENNode" "DisplayVersion" "\${APP_VERSION}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AENNode" "Publisher" "AEN"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AENNode" "UninstallString" "$INSTDIR\\uninstall.exe"
  WriteUninstaller "$INSTDIR\\uninstall.exe"
  CreateShortcut "$SMPROGRAMS\\AEN Node.lnk" "$INSTDIR\\launch.vbs" "" "$INSTDIR\\runtime\\node.exe"
  CreateShortcut "$DESKTOP\\AEN Node.lnk" "$INSTDIR\\launch.vbs" "" "$INSTDIR\\runtime\\node.exe"
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\\AEN Node.lnk"
  Delete "$DESKTOP\\AEN Node.lnk"
  RMDir /r "$INSTDIR\\web"
  RMDir /r "$INSTDIR\\runtime"
  Delete "$INSTDIR\\app.js"
  Delete "$INSTDIR\\launch.vbs"
  Delete "$INSTDIR\\aen-node.cmd"
  Delete "$INSTDIR\\README.txt"
  Delete "$INSTDIR\\LICENSE"
  Delete "$INSTDIR\\uninstall.exe"
  DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AENNode"
  DeleteRegKey HKCU "Software\\AENNode"
  ; data/ is intentionally preserved (keys and chain history)
  RMDir "$INSTDIR"
SectionEnd
`,
    'utf8',
  )
  execFileSync(nsis, ['/V2', nsiPath], { stdio: 'inherit' })
  console.log(`installer: ${setupPath}`)
} else {
  console.log('NSIS not found — portable zip only. Set NSIS_MAKENSIS to build Setup.exe.')
}

console.log(`portable: ${zipPath}`)
