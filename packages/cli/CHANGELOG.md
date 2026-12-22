# Changelog

## [2.5.1](https://github.com/zirkelc/tin.so/compare/cli-v2.5.0...cli-v2.5.1) (2026-12-22)


### Bug Fixes

* **cli:** leave out the trailing empty lines of code, so that the editor link opens at the size of the image ([66cd43e](https://github.com/zirkelc/tin.so/commit/66cd43ea07d7b7fa455bce7646c02f0fe89bc8a7))

## [2.5.0](https://github.com/zirkelc/tin.so/compare/cli-v2.4.0...cli-v2.5.0) (2026-12-22)


### Features

* place texts and images with a position and a margin, and give presets a JSON Schema ([cccc03c](https://github.com/zirkelc/tin.so/commit/cccc03c9d5df1cf467657d625ec58359ad79c0cf))

## [2.4.0](https://github.com/zirkelc/tin.so/compare/cli-v2.3.0...cli-v2.4.0) (2026-12-21)


### Features

* keep every layer in a preset of the web editor ([f84c717](https://github.com/zirkelc/tin.so/commit/f84c71768efcf7dd4ed6fa05fc205dbc70df3952))

## [2.3.0](https://github.com/zirkelc/tin.so/compare/cli-v2.2.1...cli-v2.3.0) (2026-12-17)


### Features

* presets in the CLI and the web editor ([4cc4069](https://github.com/zirkelc/tin.so/commit/4cc40690e066e0db37d6a5bca59633569d3a3c4f))

## [2.2.1](https://github.com/zirkelc/tin.so/compare/cli-v2.2.0...cli-v2.2.1) (2026-12-16)


### Miscellaneous Chores

* **cli:** Synchronize tin.so versions

## [2.2.0](https://github.com/zirkelc/tin.so/compare/cli-v2.1.0...cli-v2.2.0) (2026-12-15)


### Features

* image URLs and placeholders, and links without image data ([96caaae](https://github.com/zirkelc/tin.so/commit/96caaae366cacc698f56106fb61cf53bbad5de06))

## [2.1.0](https://github.com/zirkelc/tin.so/compare/cli-v2.0.0...cli-v2.1.0) (2026-12-15)


### Features

* a background image in the spec ([90ee933](https://github.com/zirkelc/tin.so/commit/90ee933c1475c34d63a34cb11c010c204566ec2e))

## [2.0.0](https://github.com/zirkelc/tin.so/compare/cli-v1.7.1...cli-v2.0.0) (2026-12-11)


### ⚠ BREAKING CHANGES

* parseSpec and the Spec and SpecInput types of @tin.so/core use `layers` in place of `windows`, `texts` and `images`, and `z` is gone. Links and images from this version have a spec of version 2, which older versions of the CLI and the editor cannot read. The CLI reads a .json file without the tin `$schema` as code.

### Features

* spec version 2 with one list of layers ([97a3faf](https://github.com/zirkelc/tin.so/commit/97a3faf15f8dbae5bef4ce33573aa0d1fa68dc5e))

## [1.7.1](https://github.com/zirkelc/tin.so/compare/cli-v1.7.0...cli-v1.7.1) (2026-12-11)


### Documentation

* reorder the README features and add images for arrange, texts and images ([efecb71](https://github.com/zirkelc/tin.so/commit/efecb7172110a6960f882567b57d2b021f191330))

## [1.7.0](https://github.com/zirkelc/tin.so/compare/cli-v1.6.1...cli-v1.7.0) (2026-12-10)


### Features

* text and image layers, a layer list and near-black backgrounds ([7f2745c](https://github.com/zirkelc/tin.so/commit/7f2745c4153573a139357946fa6cc31aebb8de6d))

## [1.6.1](https://github.com/zirkelc/tin.so/compare/cli-v1.6.0...cli-v1.6.1) (2026-11-30)


### Miscellaneous Chores

* **cli:** Synchronize tin.so versions

## [1.6.0](https://github.com/zirkelc/tin.so/compare/cli-v1.5.2...cli-v1.6.0) (2026-11-27)


### Features

* add a Vercel theme with a grid frame ([00a821b](https://github.com/zirkelc/tin.so/commit/00a821b9f00f989ee0a2a3eb698f6133e05f0308))

## [1.5.2](https://github.com/zirkelc/tin.so/compare/cli-v1.5.1...cli-v1.5.2) (2026-11-24)


### Miscellaneous Chores

* **cli:** Synchronize tin.so versions

## [1.5.1](https://github.com/zirkelc/tin.so/compare/cli-v1.5.0...cli-v1.5.1) (2026-11-23)


### Bug Fixes

* **cli:** remove the empty lines at the start of code from stdin ([07d0d4d](https://github.com/zirkelc/tin.so/commit/07d0d4d01d8ad20b25eb65f8502492b924ff9aa2))

## [1.5.0](https://github.com/zirkelc/tin.so/compare/cli-v1.4.0...cli-v1.5.0) (2026-11-19)


### Features

* new backgrounds, ambient halos, Nord Light and popover padding ([349a45b](https://github.com/zirkelc/tin.so/commit/349a45bac3cc952b60bf6e6b6dbf62b29e35e840))

## [1.4.0](https://github.com/zirkelc/tin.so/compare/cli-v1.3.1...cli-v1.4.0) (2026-11-17)


### Features

* let the theme decide if a window can be without its frame ([b2bd66d](https://github.com/zirkelc/tin.so/commit/b2bd66d50a98029cb3bf7ac0e97172f01343a9fa))

## [1.3.1](https://github.com/zirkelc/tin.so/compare/cli-v1.3.0...cli-v1.3.1) (2026-11-17)


### Miscellaneous Chores

* **cli:** Synchronize tin.so versions

## [1.3.0](https://github.com/zirkelc/tin.so/compare/cli-v1.2.0...cli-v1.3.0) (2026-11-16)


### Miscellaneous Chores

* **cli:** Synchronize tin.so versions

## [1.2.0](https://github.com/zirkelc/tin.so/compare/cli-v1.1.0...cli-v1.2.0) (2026-11-13)


### Features

* hand tool, fit button and popover underline as a text style ([42dcf74](https://github.com/zirkelc/tin.so/commit/42dcf746b050c38a8263366c3f702de0c802b1fa))

## [1.1.0](https://github.com/zirkelc/tin.so/compare/cli-v1.0.1...cli-v1.1.0) (2026-11-12)


### Miscellaneous Chores

* **cli:** Synchronize tin.so versions

## [1.0.1](https://github.com/zirkelc/tin.so/compare/cli-v1.0.0...cli-v1.0.1) (2026-11-10)


### Bug Fixes

* **cli:** print the version with --version or -v ([70a960a](https://github.com/zirkelc/tin.so/commit/70a960a7eb81b4ce772f94ad518002a856153e78))

## 1.0.0 (2026-11-10)


### Features

* tin.so 1.0.0 ([55e1e01](https://github.com/zirkelc/tin.so/commit/55e1e014f385111c6e7aafb442839ad8e44f0a15))
