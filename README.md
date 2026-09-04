# MiniMax 音乐生成（my-neuro 社区插件）

> [my-neuro(肥牛)](https://github.com/morettt/my-neuro) 社区插件发布仓库 · 需要 MiniMax API Key · 当前版本：2.0.1

**my-neuro** 生态下的 **live-2d 社区插件**，对接 [MiniMax 音乐生成 API](https://platform.minimaxi.com/docs/api-reference/music-generation)，在桌宠对话中通过工具调用完成 **原创歌曲**、**纯音乐 / BGM** 与 **参考音频翻唱** 等能力。

## 这是什么？（给完全没接触过的小白）

- **插件**：给肥牛加功能的"扩展包"，放进插件文件夹、重启一次就生效
- 装上它，你对肥牛说「给我写一首关于熬夜的歌」，它就会调用 MiniMax 的 AI 音乐模型，**真的生成一首带人声的原创歌曲**（自动写词 + 作曲 + 演唱），存成 mp3 放在你指定的文件夹里
- **API Key**：在 MiniMax 开放平台注册账号后获得的一串密钥，生成音乐按量计费；也有免费限流版模型可用（`music-2.6-free`）
- 三种玩法：原创歌曲（可自动写词）、纯音乐 BGM（无人声）、翻唱（给一段参考音频，换个风格唱）

## 功能概览

| 能力 | 说明 |
| --- | --- |
| **原创音乐** | `music-2.6` / `music-2.6-free`，支持歌词 + 风格描述，可选自动歌词优化 |
| **纯音乐 / BGM** | 原生 `is_instrumental` 模式，无人声 |
| **翻唱** | `music-cover` / `music-cover-free`，基于参考音频 URL 或 Base64 |
| **输出控制** | 可配置格式（mp3/wav/pcm）、采样率、比特率、可选 AIGC 水印 |
| **容灾回退** | 可选在未订阅 Token Plan 时自动使用 free 版模型 |

---

## 环境要求

* **Node.js**：与 my-neuro live-2d 主程序一致（插件使用全局 `fetch` 调用 HTTP API）。
* **MiniMax 账号与 API Key**：在 [MiniMax 开放平台](https://platform.minimaxi.com) 申请，并确保账号具备对应音乐接口权限与额度。

---

## 安装教程

**方式一（推荐）：WebUI 插件广场一键安装**

1. 打开 my-neuro 的 WebUI 控制面板 → 「广场」→ 插件广场
2. 找到本插件，点击安装（已装过则点更新）
3. 重启 Live2D 桌宠

**方式二：手动安装**

将整个插件目录放到 my-neuro 的社区插件路径下，例如：

```
live-2d/plugins/community/minimax-music/
```

目录内应包含 `index.js`、`metadata.json`、`plugin_config.json`。

在 my-neuro 中启用插件后，于 **插件设置** 中填写 **MiniMax API Key**（或使用工具 `minimax_music_config` 运行时写入，仍会落盘到 `plugin_config.json`）。

**API Key 申请步骤**：

1. 打开 [MiniMax 开放平台](https://platform.minimaxi.com) 注册账号
2. 在控制台的 API Key 管理页创建一把 Key 并复制
3. 确认账户有音乐接口权限与额度（未订阅 Token Plan 可开 `useFreeModelFallback` 自动走免费版）
4. 粘贴到插件配置的 `apiKey` 并保存

---

## 配置说明（`plugin_config.json`）

本仓库中的 `plugin_config.json` 为 **公开模板**：`apiKey` 等敏感项为空，**请勿**将填好真实密钥的文件提交到 Git。

| 配置项 | 说明 |
| --- | --- |
| `apiKey` | MiniMax API Key |
| `baseUrl` | 默认 `https://api.minimaxi.com` |
| `model` | `music-2.6`、`music-2.6-free`、`music-cover`、`music-cover-free` |
| `useFreeModelFallback` | 是否在受限时优先走 free 模型 |
| `outputDir` | 留空则写入插件目录下 `generated_music/` |
| `audioFormat` / `sampleRate` / `bitrate` | 输出音频参数 |
| `aigcWatermark` | 是否添加 AIGC 水印 |
| `lyricsOptimizer` | 无歌词时是否默认允许按 prompt 自动生成歌词 |

### 编辑 JSON 时的编码

若使用记事本等保存为 **UTF-8 带 BOM**，可能导致主程序解析异常。建议使用 VS Code 等保存为 **UTF-8（无 BOM）**。

---

## 工具说明

| 工具名 | 用途 |
| --- | --- |
| `minimax_music_generate` | 根据歌词与风格描述生成原创音乐 |
| `minimax_music_generate_instrumental` | 生成纯音乐 / BGM |
| `minimax_music_cover` | 基于参考音频生成翻唱 |
| `minimax_music_config` | 运行时调整配置并写回 `plugin_config.json` |
| `minimax_music_status` | 查看当前配置与输出目录内音频数量 |

歌词可使用结构标签，例如：`[Intro]`、`[Verse]`、`[Chorus]`、`[Bridge]`、`[Outro]` 等（详见插件状态输出中的完整列表）。

---

## 使用教程（照着说就行）

配置好 Key 并重启后，直接开口：

- 「给我写一首关于熬夜修仙的原创歌曲，风格轻快」→ 生成带人声的原创歌（没给歌词时可开 `lyricsOptimizer` 自动写词）
- 「来一段适合写作业时听的纯音乐 BGM」→ 无人声纯音乐
- 「把这段音频翻唱成慢节奏版本 + 音频链接/本地音频」→ 翻唱模式
- 「你的音乐配置是什么？」→ 肥牛用 `minimax_music_status` 汇报当前配置和已生成的曲目数

生成完成后肥牛会告诉你文件存在哪个文件夹。

## 常见问题（FAQ）

- **提示额度/权限不足？** 未订阅 Token Plan 时开 `useFreeModelFallback` 自动切免费版（限流较高，请求别太频繁）；或去开放平台订阅/充值。
- **生成存在哪了？** 默认插件目录下 `generated_music/`；建议在配置 `outputDir` 里改成你自己的音乐文件夹（绝对路径）。
- **翻唱怎么用？** 需要提供参考音频（URL 或 Base64），插件会自动切换到 `music-cover` 系模型。
- **生成的歌有 AIGC 水印吗？** 默认不加，`aigcWatermark` 开启后在音频末尾追加水印标识。
- **Key 是隐私吗？** 是，只存本机 `plugin_config.json`，别提交到 Git 或发给别人。

## 故障排查

1. 日志搜 `minimax` 或 `music`，可看到每次调用的请求与报错
2. 报 401/403 检查 Key；报限流就等一会儿或换免费版模型
3. 还有问题请到 [本仓库 Issues](https://github.com/A-night-owl-Rabbit/my-neuro-plugin-minimax-music/issues) 提问

## 更新与卸载

- **更新**：插件广场点更新，或手动覆盖 `community/minimax-music/` 后重启；已生成的音乐不受影响
- **卸载**：WebUI「插件管理」停用并删除 `live-2d/plugins/community/minimax-music/` 文件夹；想留着生成的歌就先把 `generated_music/` 里的文件拷走

## 版本

- **2.0.1**：music-2.6 系模型、纯音乐、翻唱、自动歌词、免费版回退（详见功能概览）。
- 本教程最后更新：2026-09

---

## 仓库结构

| 文件 | 说明 |
| --- | --- |
| `index.js` | 插件入口、工具注册与 MiniMax API 调用 |
| `metadata.json` | 插件元数据 |
| `plugin_config.json` | 配置模板（无真实密钥） |
| `generated_music/` | 默认输出目录（运行期生成，已加入 `.gitignore`） |

---

## 想邀请你，做这只小牛的“云饲养员”

做这个桌宠的初衷，其实是因为自己一个人工作学习的时候，总觉得屏幕里空落落的。看到大家都在使用，我就觉得熬夜写代码、调教AI的日子都亮闪闪的。🌟

不过，肥牛现在还在长身体（其实是我想给它做更多有趣的插件），养一只数字小牛其实也挺“费草”的哈哈。🌱

如果你在这只小肥牛这里获得过哪怕一秒钟的治愈，或者觉得它算个合格的桌面搭子，要不要考虑成为它的“云饲养员”呀？

你的每一次充电，都不是在打赏我，而是在给这只肥牛注入一点点魔法值。让它能变得更聪明、更通人性、能听懂你更多的碎碎念。

不用有压力哦！你愿意打开它，就是对我最大的鼓励啦。如果刚好有余力，就请肥牛喝瓶快乐水叭，它会记住你的味道的！🥤❤️

爱发电 https://ifdian.net/a/0923A

---

## 许可证

本项目采用 **CC BY-NC-SA 4.0** 许可证。
