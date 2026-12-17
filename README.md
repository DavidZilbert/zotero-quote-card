# Z·Card

将 Zotero 桌面版 PDF 阅读器里的摘录排成卡片，保存为 1080 像素宽的 PNG。适用于 Zotero 10 桌面版，已在 Windows 上的 Zotero 10.0.10 验证。

**Z·Card for Zotero** turns selections and highlights into shareable PNG quote cards. Card rendering and export run locally.

## 安装与使用

1. 下载 [zotero-quote-card.xpi](https://github.com/DavidZilbert/zotero-quote-card/releases/latest/download/zotero-quote-card.xpi)。在 Zotero 打开 **工具 → 插件**，点击齿轮 → **从文件安装插件**，选择下载的文件。
2. 打开 PDF，选中文字后点击 **生成 Z·Card**，也可以右键一条已有的高亮或下划线，再选择同名菜单。摘录过长时，预览右侧会显示可拖动滚动条；也可使用滚轮、方向键或 Page Up / Page Down。
3. 在预览里选择 **米白纸页** 或 **深色**，再从 **字体** 菜单选择英文、中文或中英混排预设，也可以让插件按正文语言自动选择。安装包内置 [Fraunces](https://fontsource.org/fonts/fraunces)、[Newsreader](https://fontsource.org/fonts/newsreader) 和 [Manrope](https://fontsource.org/fonts/manrope) 三款开源字体，可离线使用；授权文件随安装包提供。划线自带评注时，可勾选 **附上我的评注**。
4. 安装并启用 [Translate for Zotero](https://github.com/windingwind/zotero-pdf-translate) 后，点击 **翻译摘录** 调用当前翻译服务。译文显示在原文下方，勾选 **译文随卡片导出** 后会一起保存。
5. 点击 **导出 → 合并导出** 保存 PNG。卡片自动显示可用的书名、作者、章节名和页码/总页数，图像完全在本机生成。

## 多段摘录与批量导出

- 同一 PDF 中选中文字，点「＋」收集；点击阅读器工具栏的 Z·Card 计数打开清单。也可以在批注栏 Ctrl/Shift 多选高亮和下划线，右键生成或追加。
- 在预览中点「添加段落」，回到原 PDF 选择文字并点「追加并返回预览」。每次选区或每条批注算一段，内部换行保留。清单按附件分开，关闭预览后可重新打开。需要跨 Zotero 重启保留时，点击预览底部「保存到暂存区」；合并模式保存为一张多段卡片，逐张模式将每段分别保存为独立卡片。
- 合并预览时按住正文或右侧手柄上下拖动排序，靠近边缘自动滚动。左拖露出移除按钮，继续拖至「松开移除」后释放即可移除。右键可移动或移除，Esc 取消拖动，Ctrl+Z 撤销上一次排序或移除。点击段数打开清单，可勾选、移动、按页排序或清空。用「合并 / 逐张」切换预览。翻译时逐段调用当前服务，已成功的段落会保留译文；再次点击可重试。启用评注后各段分别显示自己的评注。
- 点击底部「导出」，选择「合并导出」将所有勾选段落保存为一张 PNG，逐张预览时也按此范围导出。「逐段导出」只需选择一次文件夹，按勾选顺序生成 `书名-001-P12.png` 等独立图片，同名自动编号。可中途取消，已写入的图片保留。单张失败后可重试失败项。
- 暂存区入口位于 Zotero 右侧栏的 Z·Card 图标。点击「>」可展开卡片预览；可重命名条目，勾选多条后合并，或删除单条。卡片快照和样式选项保存在当前 Zotero 配置目录的 `zcard-stash.json`，仅本机使用，不写入文库条目。
- 合并超过 4600px 时可以拉宽预览、减少勾选或逐段导出。分享前请留意图片右下角会显示可用的 Zotero 用户名。

## 从源码构建

在此目录运行 `python scripts/build.py`。打包脚本只用 Python 标准库，输出 `dist/zotero-quote-card.xpi`，插件源码位于 `plugin/`。
