# Changelog

## [2.6.2](https://github.com/zirkelc/tin.so/compare/web-v2.6.1...web-v2.6.2) (2026-12-22)


### Bug Fixes

* **web:** load Cloudflare Web Analytics on the language, theme, legal and privacy pages ([54835f5](https://github.com/zirkelc/tin.so/commit/54835f56e56cadddd8df015ab37b7d94f4798fc0))

## [2.6.1](https://github.com/zirkelc/tin.so/compare/web-v2.6.0...web-v2.6.1) (2026-12-22)


### Bug Fixes

* **web:** drop the margin of a layer at a free place, and name the font, weight and align controls ([6939818](https://github.com/zirkelc/tin.so/commit/6939818d7723be9c910ffd7b558d7d76187b0130))

## [2.6.0](https://github.com/zirkelc/tin.so/compare/web-v2.5.0...web-v2.6.0) (2026-12-22)


### Features

* place texts and images with a position and a margin, and give presets a JSON Schema ([cccc03c](https://github.com/zirkelc/tin.so/commit/cccc03c9d5df1cf467657d625ec58359ad79c0cf))

## [2.5.0](https://github.com/zirkelc/tin.so/compare/web-v2.4.0...web-v2.5.0) (2026-12-21)


### Features

* keep every layer in a preset of the web editor ([f84c717](https://github.com/zirkelc/tin.so/commit/f84c71768efcf7dd4ed6fa05fc205dbc70df3952))


### Bug Fixes

* **web:** keep a solid title bar and a background opacity in a preset ([1284bf0](https://github.com/zirkelc/tin.so/commit/1284bf08a7ea40b3563601d55a75311e71ba71c2))
* **web:** keep the workers.dev URLs out of search engines ([7b25807](https://github.com/zirkelc/tin.so/commit/7b25807611cfefc2329bc0ba88f6acfc717e9dad))

## [2.4.0](https://github.com/zirkelc/tin.so/compare/web-v2.3.0...web-v2.4.0) (2026-12-17)


### Features

* presets in the CLI and the web editor ([4cc4069](https://github.com/zirkelc/tin.so/commit/4cc40690e066e0db37d6a5bca59633569d3a3c4f))

## [2.3.0](https://github.com/zirkelc/tin.so/compare/web-v2.2.0...web-v2.3.0) (2026-12-15)


### Features

* **web:** image URLs, uploads at full size, and placeholders for images that a link does not hold ([b23abf8](https://github.com/zirkelc/tin.so/commit/b23abf8d50a753ac6bdd9480125701aab08a6c89))

## [2.2.0](https://github.com/zirkelc/tin.so/compare/web-v2.1.0...web-v2.2.0) (2026-12-15)


### Features

* **web:** background image upload, Open With for code files, a layer menu and a drop anywhere ([8e2a732](https://github.com/zirkelc/tin.so/commit/8e2a732ecf48597b555408e3b4430cec02df836f)), refs [#30](https://github.com/zirkelc/tin.so/issues/30)


### Tests

* **web:** wait for the launch consumer before a launched file arrives ([722fa73](https://github.com/zirkelc/tin.so/commit/722fa73998d3ec2b742490fe65be966f107e41ba))

## [2.1.0](https://github.com/zirkelc/tin.so/compare/web-v2.0.0...web-v2.1.0) (2026-12-11)


### Features

* **web:** install the editor as an app that works offline, with a share target for code ([227e91e](https://github.com/zirkelc/tin.so/commit/227e91e8f1d6ca59bd5512eaf99c5e02e7513e64)), closes [#30](https://github.com/zirkelc/tin.so/issues/30)


### Tests

* **web:** wait for the zoom before a right-click in the browser tests ([c741809](https://github.com/zirkelc/tin.so/commit/c741809c0fd5de7b65ebd2f59b3813a5249a37e6))

## [2.0.0](https://github.com/zirkelc/tin.so/compare/web-v1.13.1...web-v2.0.0) (2026-12-11)


### ⚠ BREAKING CHANGES

* parseSpec and the Spec and SpecInput types of @tin.so/core use `layers` in place of `windows`, `texts` and `images`, and `z` is gone. Links and images from this version have a spec of version 2, which older versions of the CLI and the editor cannot read. The CLI reads a .json file without the tin `$schema` as code.

### Features

* spec version 2 with one list of layers ([97a3faf](https://github.com/zirkelc/tin.so/commit/97a3faf15f8dbae5bef4ce33573aa0d1fa68dc5e))

## [1.13.1](https://github.com/zirkelc/tin.so/compare/web-v1.13.0...web-v1.13.1) (2026-12-11)


### Bug Fixes

* **web:** snap resized windows to texts and images, and copy groups ([121287c](https://github.com/zirkelc/tin.so/commit/121287c70c23c1b40860c9c8b61f0192cf667bfd))


### Documentation

* reorder the README features and add images for arrange, texts and images ([efecb71](https://github.com/zirkelc/tin.so/commit/efecb7172110a6960f882567b57d2b021f191330))

## [1.13.0](https://github.com/zirkelc/tin.so/compare/web-v1.12.0...web-v1.13.0) (2026-12-10)


### Features

* images without windows, and texts that keep their center while typed ([884512b](https://github.com/zirkelc/tin.so/commit/884512baaa24f8e66c8da8c7201cd9a25da89fc1))
* text and image layers, a layer list and near-black backgrounds ([7f2745c](https://github.com/zirkelc/tin.so/commit/7f2745c4153573a139357946fa6cc31aebb8de6d))


### Tests

* **web:** wait for the zoom before a layer drag in the browser tests ([0e885ec](https://github.com/zirkelc/tin.so/commit/0e885ec0498fea8d46f64e313e42f492ce56a0d2))
* **web:** wait for the zoom before a resize in the browser tests ([0bfe111](https://github.com/zirkelc/tin.so/commit/0bfe1114c3091a4935e07596dcb94ebe1ba2179d))

## [1.12.0](https://github.com/zirkelc/tin.so/compare/web-v1.11.3...web-v1.12.0) (2026-12-02)


### Features

* **web:** a page with a code image for each language and each theme ([187916e](https://github.com/zirkelc/tin.so/commit/187916eae82c9b07fff7697409de71294846ee5b))

## [1.11.3](https://github.com/zirkelc/tin.so/compare/web-v1.11.2...web-v1.11.3) (2026-12-02)


### Bug Fixes

* **web:** return 404 for paths that have no file ([07b9462](https://github.com/zirkelc/tin.so/commit/07b94623fd6fbf901f6217721202ee7ff6f92739))

## [1.11.2](https://github.com/zirkelc/tin.so/compare/web-v1.11.1...web-v1.11.2) (2026-12-01)


### Bug Fixes

* **web:** let a code selection reach the edge where the image cuts off the code ([805d02b](https://github.com/zirkelc/tin.so/commit/805d02b0f65f091c6a672f183b3df8a96cd2aff0))

## [1.11.1](https://github.com/zirkelc/tin.so/compare/web-v1.11.0...web-v1.11.1) (2026-11-30)


### Bug Fixes

* **web:** let the stage scroll to the left edge of a zoomed image ([27a3bcb](https://github.com/zirkelc/tin.so/commit/27a3bcb01ab117f1daff600a64be036dd38360b4))

## [1.11.0](https://github.com/zirkelc/tin.so/compare/web-v1.10.0...web-v1.11.0) (2026-11-30)


### Features

* **web:** tell why an export takes longer ([0467267](https://github.com/zirkelc/tin.so/commit/0467267c0cd4e3f17ae8a0d7722d6a00ca6b05b9))


### Performance Improvements

* **web:** load the PNG renderer before the first export ([09fbd5f](https://github.com/zirkelc/tin.so/commit/09fbd5f78a2033f303d95e81fe6aa73828cb1240))

## [1.10.0](https://github.com/zirkelc/tin.so/compare/web-v1.9.0...web-v1.10.0) (2026-11-30)


### Features

* **web:** show the progress of an export over the image ([056ef6f](https://github.com/zirkelc/tin.so/commit/056ef6fdfdcddecac5fd7fdc3c3adeb99158270a))


### Bug Fixes

* **web:** keep highlights on format and undo a format as one step ([7d18ba3](https://github.com/zirkelc/tin.so/commit/7d18ba34d32e83f21e46915adc8f23d2ea4a7c1f))

## [1.9.0](https://github.com/zirkelc/tin.so/compare/web-v1.8.2...web-v1.9.0) (2026-11-27)


### Features

* add a Vercel theme with a grid frame ([00a821b](https://github.com/zirkelc/tin.so/commit/00a821b9f00f989ee0a2a3eb698f6133e05f0308))

## [1.8.2](https://github.com/zirkelc/tin.so/compare/web-v1.8.1...web-v1.8.2) (2026-11-25)


### Bug Fixes

* **web:** place a new window next to the last window in the free layout ([3f9dd27](https://github.com/zirkelc/tin.so/commit/3f9dd27460c6efdb5375abcec5f246fbe5788774))
* **web:** shrink and grow the image of the free layout with a window near its edge ([9adb468](https://github.com/zirkelc/tin.so/commit/9adb468df31f0058ac0c6e752c8f6f79e3a348c7))

## [1.8.1](https://github.com/zirkelc/tin.so/compare/web-v1.8.0...web-v1.8.1) (2026-11-24)


### Bug Fixes

* fit a window to the width of its code ([96b2a09](https://github.com/zirkelc/tin.so/commit/96b2a0911ade5c532664c5e37fa049ee31164427))

## [1.8.0](https://github.com/zirkelc/tin.so/compare/web-v1.7.0...web-v1.8.0) (2026-11-23)


### Features

* **web:** add Cloudflare Web Analytics ([93ecbd8](https://github.com/zirkelc/tin.so/commit/93ecbd8fb458a3a6c5ed11b9f0f6374080dd506b))

## [1.7.0](https://github.com/zirkelc/tin.so/compare/web-v1.6.0...web-v1.7.0) (2026-11-19)


### Features

* new backgrounds, ambient halos, Nord Light and popover padding ([349a45b](https://github.com/zirkelc/tin.so/commit/349a45bac3cc952b60bf6e6b6dbf62b29e35e840))
* **web:** show the themes as a grid of tiles, as the ambient backgrounds ([0515f45](https://github.com/zirkelc/tin.so/commit/0515f452d50adc8659bd3e8378443e0ff1364186))

## [1.6.0](https://github.com/zirkelc/tin.so/compare/web-v1.5.0...web-v1.6.0) (2026-11-17)


### Features

* **web:** undo and redo ([f2e8bc9](https://github.com/zirkelc/tin.so/commit/f2e8bc9ae49b7effd2f6c162132d5ef416f9f719))

## [1.5.0](https://github.com/zirkelc/tin.so/compare/web-v1.4.0...web-v1.5.0) (2026-11-17)


### Features

* let the theme decide if a window can be without its frame ([b2bd66d](https://github.com/zirkelc/tin.so/commit/b2bd66d50a98029cb3bf7ac0e97172f01343a9fa))
* **web:** keep the window of a window on ([4cfa048](https://github.com/zirkelc/tin.so/commit/4cfa048ddb45f25f803a5faf51875818ce91ba34))
* **web:** popovers without a selection, and help texts for settings ([b70b919](https://github.com/zirkelc/tin.so/commit/b70b919fade0b9e2584f767454c546879fb6d583))


### Tests

* **web:** wait for the first zoom fit before the zoom test reads the zoom ([c5ccd2a](https://github.com/zirkelc/tin.so/commit/c5ccd2ac156c9fa0e5261a20e2c21161ad5403c3))

## [1.4.0](https://github.com/zirkelc/tin.so/compare/web-v1.3.0...web-v1.4.0) (2026-11-17)


### Features

* **web:** keep the zoom when an edit changes the size of the image ([7376f8a](https://github.com/zirkelc/tin.so/commit/7376f8a2e22c7ebd407840b2f9a6f6077bda2c7a))

## [1.3.0](https://github.com/zirkelc/tin.so/compare/web-v1.2.0...web-v1.3.0) (2026-11-17)


### Features

* **web:** keep formatted code within the width of the pane ([728683e](https://github.com/zirkelc/tin.so/commit/728683eb6a62182d380f85b4b63e6c48abc022b0))
* **web:** show pane sizes while resizing and a button for the same size ([2dbf6ae](https://github.com/zirkelc/tin.so/commit/2dbf6ae3c031162079f68d9e21e55c1539f5aac2))


### Bug Fixes

* **web:** indent selected lines with Tab and keep undo ([cbf57d5](https://github.com/zirkelc/tin.so/commit/cbf57d599fdb85b66a91cef3abf9bf9791c184cd))


### Tests

* **web:** move the pointer before it points to a pane divider ([6ac3908](https://github.com/zirkelc/tin.so/commit/6ac3908ae83dc7fbcf63e705d508e55e27f6fd6d))

## [1.2.0](https://github.com/zirkelc/tin.so/compare/web-v1.1.0...web-v1.2.0) (2026-11-13)


### Features

* hand tool, fit button and popover underline as a text style ([42dcf74](https://github.com/zirkelc/tin.so/commit/42dcf746b050c38a8263366c3f702de0c802b1fa))

## [1.1.0](https://github.com/zirkelc/tin.so/compare/web-v1.0.0...web-v1.1.0) (2026-11-12)


### Features

* colored highlights, wavy marks, terminal colors and a solid title bar ([8f22745](https://github.com/zirkelc/tin.so/commit/8f22745bbe96a9274438bc06af84f23e5ac19620))
* **web:** preview text styles and highlight colors on hover ([eb6912a](https://github.com/zirkelc/tin.so/commit/eb6912a4b84dcf02f06dc51d2997b194d65ba1d2))
* **web:** show a toast after copy and export ([fab996e](https://github.com/zirkelc/tin.so/commit/fab996ed367b8f242e960df2cea4ba8d8a376251))

## 1.0.0 (2026-11-10)


### Features

* tin.so 1.0.0 ([55e1e01](https://github.com/zirkelc/tin.so/commit/55e1e014f385111c6e7aafb442839ad8e44f0a15))
