# 资产许可（Assets License）

本仓库的**代码**以 [PolyForm Noncommercial 1.0.0](./LICENSE) 发布。**资产不适用该许可**——代码许可不等于素材许可。此前以 MIT 发布的版本继续适用 MIT，见 [LICENSE-HISTORY.md](./LICENSE-HISTORY.md)。

## 适用范围

| 目录 | 内容 |
| --- | --- |
| `assets/*.jpg` | 落地页同款 5 张插画（拍立得照片墙用） |
| `assets/live2d/` | 小叽 Live2D web 精简模型（`model3.json` / `moc3` / 贴图 / 动作 / 表情 / 物理）与运行时库 |
| `docs/preview-*.png` | README 预览截图 |

`assets/live2d/vendor/` 里的第三方组件另有许可，见 [NOTICE](./NOTICE)。

## 权利归属

- 角色形象（小叽 / Chii、《人形电脑天使心》）的著作权归 **CLAMP 及相关权利方**所有。Anime2Real 不主张、也无法授予这些权利。
- 本项目中的插画、Live2D 模型及其派生文件由 **Anime2Real** 组织制作与整理，© Anime2Real，保留所有权利（上述第三方权利除外）。

## 允许

- 作为本插件（`chobits-chii-dsh`）的一部分，**原样、非商业**地安装与个人使用
- 为个人使用而修改本地副本，且不对外分发

## 不允许

- 单独提取、再分发，或打包进其他产品／仓库
- 商业使用：付费产品、广告变现、作为服务对外提供
- 修改后对外分发，或用于训练模型／数据集／素材库

## 第三方组件

见 [NOTICE](./NOTICE)。`live2dcubismcore.min.js`（Live2D Cubism Core）依 Live2D Proprietary Software License 随包分发；`pixi.min.js` 与 `pixi-live2d-display.min.js` 为 MIT。

## 声明

本项目仅供学习与研究，不构成对原作品版权的任何主张。若权利方提出要求，相关素材将被移除。

---

## Assets License (English summary)

The **code** in this repository is released under the [PolyForm Noncommercial 1.0.0](./LICENSE). **The assets are not.**

Character artwork and the Chii Live2D model are © Anime2Real, all rights reserved; the character itself
(Chii / ちぃ, *Chobits*) belongs to CLAMP and its rights holders, and Anime2Real neither claims nor can grant
any rights over it. Assets may be used only as part of this plugin, unmodified and non-commercially. Extracting,
redistributing, bundling into other products, or any commercial use is not permitted. See [NOTICE](./NOTICE)
for third-party components.

## 模型来源

`assets/live2d/chii.model3.json` 等文件由 [Chobits-Chii-Live2D](https://github.com/Anime2Real/Chobits-Chii-Live2D) 的 `pipeline/export-web.mjs` 从现役运行时模型导出的 web 精简版（1024 贴图 WebP）；来源与体积记录在同目录 `SOURCE.md`。

## 角色清单

构建使用仓库内的 [src/chii.runtime.json](src/chii.runtime.json)。角色定义或模型更新后，请按 [Live2D 跨端清单同步说明](https://github.com/Anime2Real/Chobits-Chii-Live2D/blob/main/docs/character-runtime.md) 重新生成并核对 Web 模型指纹。
