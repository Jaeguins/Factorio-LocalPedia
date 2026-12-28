# Third-party notices

LocalPedia is an unofficial community tool. It is not affiliated with or endorsed by Wube Software Ltd. Factorio belongs to Wube Software Ltd.

The MIT license in LICENSE covers original project code, documentation, the LocalPedia icon and the synthetic clay workshop demo. It grants no rights to Factorio, mods, or imported user data. See the [Factorio terms](https://factorio.com/terms-of-service) and each mod's license. Do not publish local packs, game-derived icons, generated HTML containing them or personal Drive backups with this source tree.

## Included in source and browser builds

- [javascript-lp-solver 1.2.0](https://www.npmjs.com/package/javascript-lp-solver/v/1.2.0) · The Unlicense. The upstream browser bundle is in package/dist/solver.global.js. Its full dedication is in package/LICENSE and embedded in generated apps.

## Optional local dependencies

- [Python](https://docs.python.org/3/license.html) · PSF license and bundled notices.
- [Pillow](https://github.com/python-pillow/Pillow/blob/main/LICENSE) · HPND license, used by the local extractor and verifier and bundled with the Windows exporter. Google Identity Services is loaded from Google only on a browser sign-in request.
- [Node.js](https://github.com/nodejs/node/blob/main/LICENSE) · MIT with additional notices. Used by desktop source-mode solver commands and development tests.
- [PyInstaller](https://pyinstaller.org/en/stable/license.html) · GPL with a bootloader exception, used to build Windows binaries.
- [quickjs-ng Python wrapper](https://github.com/genotrance/quickjs-ng) and [QuickJS-NG](https://github.com/quickjs-ng/quickjs) · MIT. Used in the Windows executable.
- [Playwright](https://github.com/microsoft/playwright) · Apache-2.0. Optional browser tests only.

Third-party binaries and their separate license obligations must be reviewed for each binary release. The source repository does not ship a Python, Node.js or browser runtime.
