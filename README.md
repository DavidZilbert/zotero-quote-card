# Z·Card

将 Zotero 桌面版 PDF 阅读器里的摘录排成卡片，保存为 1080 像素宽的 PNG。适用于 Zotero 10 桌面版，已在 Windows 上的 Zotero 10.0.10 验证。

**Z·Card for Zotero** turns selections and highlights into shareable PNG quote cards. Card rendering and export run locally.

## 安装与使用

1. 下载 [zotero-quote-card.xpi](https://github.com/DavidZilbert/zotero-quote-card/releases/latest/download/zotero-quote-card.xpi)。在 Zotero 打开 **工具 → 插件**，点击齿轮 → **从文件安装插件**，选择下载的文件。
2. 打开 PDF，选中文字后点击 **生成 Z·Card**，也可以右键一条已有的高亮或下划线，再选择同名菜单。摘录过长时，预览右侧会显示可拖动滚动条；也可使用滚轮、方向键或 Page Up / Page Down。
3. 在预览里选择 **米白纸页** 或 **深色**，再从 **字体** 菜单选择英文、中文或中英混排预设，也可以让插件按正文语言自动选择。安装包内置 [Fraunces](https://fontsource.org/fonts/fraunces)、[Newsreader](https://fontsource.org/fonts/newsreader) 和 [Manrope](https://fontsource.org/fonts/manrope) 三款开源字体，可离线使用；授权文件随安装包提供。划线自带评注时，可勾选 **附上我的评注**。
4. 安装并启用 [Translate for Zotero](https://github.com/windingwind/zotero-pdf-translate) 后，点击 **翻译摘录** 调用当前翻译服务。译文显示在原文下方，勾选 **译文随卡片导出** 后会一起保存。
5. 点击 **保存 PNG**。卡片自动显示可用的书名、作者、章节名和页码/总页数，图像完全在本机生成。

## 从源码构建

在此目录运行 `python scripts/build.py`。打包脚本只用 Python 标准库，输出 `dist/zotero-quote-card.xpi`，插件源码位于 `plugin/`。
