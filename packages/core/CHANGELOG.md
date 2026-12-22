# Changelog

## [2.5.1](https://github.com/zirkelc/tin.so/compare/core-v2.5.0...core-v2.5.1) (2026-12-22)


### Bug Fixes

* **core:** start the error of an invalid preset with "Invalid preset" ([aa349aa](https://github.com/zirkelc/tin.so/commit/aa349aafbf5d18170c8a3faea6cd764f133434c8))

## [2.5.0](https://github.com/zirkelc/tin.so/compare/core-v2.4.0...core-v2.5.0) (2026-12-22)


### Features

* place texts and images with a position and a margin, and give presets a JSON Schema ([cccc03c](https://github.com/zirkelc/tin.so/commit/cccc03c9d5df1cf467657d625ec58359ad79c0cf))

## [2.4.0](https://github.com/zirkelc/tin.so/compare/core-v2.3.0...core-v2.4.0) (2026-12-21)


### Features

* keep every layer in a preset of the web editor ([f84c717](https://github.com/zirkelc/tin.so/commit/f84c71768efcf7dd4ed6fa05fc205dbc70df3952))

## [2.3.0](https://github.com/zirkelc/tin.so/compare/core-v2.2.1...core-v2.3.0) (2026-12-17)


### Features

* presets in the CLI and the web editor ([4cc4069](https://github.com/zirkelc/tin.so/commit/4cc40690e066e0db37d6a5bca59633569d3a3c4f))

## [2.2.1](https://github.com/zirkelc/tin.so/compare/core-v2.2.0...core-v2.2.1) (2026-12-16)


### Bug Fixes

* **core:** soft blur ambient around the middle of the code ([ae4ab0e](https://github.com/zirkelc/tin.so/commit/ae4ab0e006ca7bc633b7d563b849feeac218d201))

## [2.2.0](https://github.com/zirkelc/tin.so/compare/core-v2.1.0...core-v2.2.0) (2026-12-15)


### Features

* image URLs and placeholders, and links without image data ([96caaae](https://github.com/zirkelc/tin.so/commit/96caaae366cacc698f56106fb61cf53bbad5de06))

## [2.1.0](https://github.com/zirkelc/tin.so/compare/core-v2.0.0...core-v2.1.0) (2026-12-15)


### Features

* a background image in the spec ([90ee933](https://github.com/zirkelc/tin.so/commit/90ee933c1475c34d63a34cb11c010c204566ec2e))

## [2.0.0](https://github.com/zirkelc/tin.so/compare/core-v1.7.1...core-v2.0.0) (2026-12-11)


### ⚠ BREAKING CHANGES

* parseSpec and the Spec and SpecInput types of @tin.so/core use `layers` in place of `windows`, `texts` and `images`, and `z` is gone. Links and images from this version have a spec of version 2, which older versions of the CLI and the editor cannot read. The CLI reads a .json file without the tin `$schema` as code.

### Features

* spec version 2 with one list of layers ([97a3faf](https://github.com/zirkelc/tin.so/commit/97a3faf15f8dbae5bef4ce33573aa0d1fa68dc5e))

## [1.7.1](https://github.com/zirkelc/tin.so/compare/core-v1.7.0...core-v1.7.1) (2026-12-11)


### Miscellaneous Chores

* **core:** Synchronize tin.so versions

## [1.7.0](https://github.com/zirkelc/tin.so/compare/core-v1.6.1...core-v1.7.0) (2026-12-10)


### Features

* images without windows, and texts that keep their center while typed ([884512b](https://github.com/zirkelc/tin.so/commit/884512baaa24f8e66c8da8c7201cd9a25da89fc1))
* text and image layers, a layer list and near-black backgrounds ([7f2745c](https://github.com/zirkelc/tin.so/commit/7f2745c4153573a139357946fa6cc31aebb8de6d))

## [1.6.1](https://github.com/zirkelc/tin.so/compare/core-v1.6.0...core-v1.6.1) (2026-11-30)


### Performance Improvements

* **core:** draw the thick glyphs of the blurred background with a stroke ([1de2086](https://github.com/zirkelc/tin.so/commit/1de2086f8c9421feaa5241406e533b18421463d1))

## [1.6.0](https://github.com/zirkelc/tin.so/compare/core-v1.5.2...core-v1.6.0) (2026-11-27)


### Features

* add a Vercel theme with a grid frame ([00a821b](https://github.com/zirkelc/tin.so/commit/00a821b9f00f989ee0a2a3eb698f6133e05f0308))

## [1.5.2](https://github.com/zirkelc/tin.so/compare/core-v1.5.1...core-v1.5.2) (2026-11-24)


### Bug Fixes

* fit a window to the width of its code ([96b2a09](https://github.com/zirkelc/tin.so/commit/96b2a0911ade5c532664c5e37fa049ee31164427))

## [1.5.1](https://github.com/zirkelc/tin.so/compare/core-v1.5.0...core-v1.5.1) (2026-11-23)


### Bug Fixes

* **core:** draw the separator lines of test runners as box lines ([77354c9](https://github.com/zirkelc/tin.so/commit/77354c92707384c755e6c2271872227016ab36fb))

## [1.5.0](https://github.com/zirkelc/tin.so/compare/core-v1.4.0...core-v1.5.0) (2026-11-19)


### Features

* new backgrounds, ambient halos, Nord Light and popover padding ([349a45b](https://github.com/zirkelc/tin.so/commit/349a45bac3cc952b60bf6e6b6dbf62b29e35e840))

## [1.4.0](https://github.com/zirkelc/tin.so/compare/core-v1.3.1...core-v1.4.0) (2026-11-17)


### Features

* **core:** popovers that refer to a line or have a fixed place ([5704e7b](https://github.com/zirkelc/tin.so/commit/5704e7bb2eafac6ca115d7fa85455631cfa7c0ed))
* let the theme decide if a window can be without its frame ([b2bd66d](https://github.com/zirkelc/tin.so/commit/b2bd66d50a98029cb3bf7ac0e97172f01343a9fa))

## [1.3.1](https://github.com/zirkelc/tin.so/compare/core-v1.3.0...core-v1.3.1) (2026-11-17)


### Bug Fixes

* **core:** keep a window in place when its popover moves ([724bd2b](https://github.com/zirkelc/tin.so/commit/724bd2b228049675d86c038e1b579784d99d006b))

## [1.3.0](https://github.com/zirkelc/tin.so/compare/core-v1.2.0...core-v1.3.0) (2026-11-16)


### Features

* **core:** Copilot background for GitHub dark and a Canvas preset ([37cc252](https://github.com/zirkelc/tin.so/commit/37cc25293ecc19e7030e7f4854ba7b78ba21c8ba))

## [1.2.0](https://github.com/zirkelc/tin.so/compare/core-v1.1.0...core-v1.2.0) (2026-11-13)


### Features

* hand tool, fit button and popover underline as a text style ([42dcf74](https://github.com/zirkelc/tin.so/commit/42dcf746b050c38a8263366c3f702de0c802b1fa))

## [1.1.0](https://github.com/zirkelc/tin.so/compare/core-v1.0.1...core-v1.1.0) (2026-11-12)


### Features

* colored highlights, wavy marks, terminal colors and a solid title bar ([8f22745](https://github.com/zirkelc/tin.so/commit/8f22745bbe96a9274438bc06af84f23e5ac19620))

## [1.0.1](https://github.com/zirkelc/tin.so/compare/core-v1.0.0...core-v1.0.1) (2026-11-10)


### Miscellaneous Chores

* **core:** Synchronize tin.so versions

## 1.0.0 (2026-11-10)


### Features

* tin.so 1.0.0 ([55e1e01](https://github.com/zirkelc/tin.so/commit/55e1e014f385111c6e7aafb442839ad8e44f0a15))
