// MiniMax 音乐生成插件 (music-2.6 / music-cover)
// 对接文档: https://platform.minimaxi.com/docs/api-reference/music-generation

const { Plugin } = require('../../../js/core/plugin-base.js');
const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG = {
    apiKey: '',
    baseUrl: 'https://api.minimaxi.com',
    model: 'music-2.6',
    useFreeModelFallback: false,
    outputDir: '',
    audioFormat: 'mp3',
    sampleRate: 44100,
    bitrate: 256000,
    aigcWatermark: false,
    lyricsOptimizer: false
};

const SUPPORTED_MODELS = ['music-2.6', 'music-cover', 'music-2.6-free', 'music-cover-free'];
const GENERATION_MODELS = ['music-2.6', 'music-2.6-free'];
const COVER_MODELS = ['music-cover', 'music-cover-free'];

const TOOL_DEFS = [
    {
        name: 'minimax_music_generate',
        description:
            '使用 MiniMax music-2.6 根据歌词和描述生成原创音乐。当用户想要创作歌曲、生成音乐、作曲时使用。支持多种音乐风格和情绪。',
        parameters: {
            type: 'object',
            properties: {
                lyrics: {
                    type: 'string',
                    description:
                        '歌曲歌词，使用 \\n 分隔每行。可使用结构标签如 [Intro], [Verse], [Pre Chorus], [Chorus], [Bridge], [Outro], [Hook], [Inst], [Solo] 等。长度 1-3500 字符。若开启 lyrics_optimizer 可不传。'
                },
                prompt: {
                    type: 'string',
                    description:
                        "音乐风格/情绪/场景描述，如：'流行音乐, 欢快, 适合跳舞'。最长 2000 字符。"
                },
                lyrics_optimizer: {
                    type: 'boolean',
                    description: '是否让系统根据 prompt 自动生成歌词（仅当 lyrics 为空时生效）。'
                },
                filename: {
                    type: 'string',
                    description: '保存的文件名（不含扩展名），默认使用时间戳'
                }
            },
            required: []
        }
    },
    {
        name: 'minimax_music_generate_instrumental',
        description:
            '生成纯音乐/器乐曲（无人声，原生 is_instrumental 模式）。当用户想要背景音乐、纯音乐、BGM、白噪声替代、学习音乐时使用。',
        parameters: {
            type: 'object',
            properties: {
                prompt: {
                    type: 'string',
                    description:
                        "风格/情绪/场景描述（必填），例如：'轻松的爵士乐, 咖啡厅氛围, 钢琴与萨克斯'。长度 1-2000 字符。"
                },
                filename: {
                    type: 'string',
                    description: '保存的文件名（不含扩展名）'
                }
            },
            required: ['prompt']
        }
    },
    {
        name: 'minimax_music_cover',
        description:
            '使用 music-cover 基于参考音频生成翻唱版本。用户提供参考音频 URL（6 秒 - 6 分钟，≤50MB）与目标风格描述后调用。可选择传入新歌词，不传则 ASR 自动提取。',
        parameters: {
            type: 'object',
            properties: {
                audio_url: {
                    type: 'string',
                    description: '参考音频的 URL 地址（必填，与 audio_base64 二选一）。支持 mp3/wav/flac 等常见格式。'
                },
                audio_base64: {
                    type: 'string',
                    description: 'Base64 编码的参考音频（与 audio_url 二选一）。'
                },
                prompt: {
                    type: 'string',
                    description: "目标翻唱风格描述（必填，10-300 字符）。例如：'温柔民谣版, 木吉他伴奏, 女声'。"
                },
                lyrics: {
                    type: 'string',
                    description: '自定义翻唱歌词（可选，10-1000 字符）。留空则由 ASR 从参考音频中自动提取。'
                },
                filename: {
                    type: 'string',
                    description: '保存的文件名（不含扩展名）'
                }
            },
            required: ['prompt']
        }
    },
    {
        name: 'minimax_music_config',
        description:
            '运行时调整 MiniMax 音乐相关设置（会写回 plugin_config.json）。也可在肥牛插件设置页中直接修改。',
        parameters: {
            type: 'object',
            properties: {
                api_key: { type: 'string', description: 'MiniMax API Key' },
                model: {
                    type: 'string',
                    description: '默认生成模型，可选：music-2.6、music-2.6-free'
                },
                output_dir: { type: 'string', description: '音乐保存目录绝对路径，留空则使用插件默认目录' },
                audio_format: { type: 'string', description: '音频格式：mp3, wav, pcm' },
                sample_rate: { type: 'number', description: '采样率：16000, 24000, 32000, 44100' },
                bitrate: { type: 'number', description: '比特率：32000, 64000, 128000, 256000' },
                aigc_watermark: { type: 'boolean', description: '是否添加 AIGC 水印' },
                lyrics_optimizer: { type: 'boolean', description: '是否默认开启自动歌词生成' },
                use_free_model_fallback: {
                    type: 'boolean',
                    description: '遇到 Token Plan 限制时是否自动改用 free 版模型'
                }
            },
            required: []
        }
    },
    {
        name: 'minimax_music_status',
        description: '查看 MiniMax 音乐生成插件的配置与已生成文件数量。',
        parameters: { type: 'object', properties: {}, required: [] }
    }
];

function wrapOpenAITools(defs) {
    return defs.map((t) => ({
        type: 'function',
        function: {
            name: t.name,
            description: t.description,
            parameters: t.parameters
        }
    }));
}

class MinimaxMusicPlugin extends Plugin {
    constructor(metadata, context) {
        super(metadata, context);
        this._config = { ...DEFAULT_CONFIG };
        this._pluginDir = path.join(__dirname);
        this._configPath = path.join(this._pluginDir, 'plugin_config.json');
    }

    async onInit() {
        this._loadConfig();
    }

    async onStart() {
        const ok = this._config.apiKey ? '已配置 API Key' : '未配置 API Key（请在插件设置中填写）';
        this.context.log('info', `MiniMax 音乐插件已启动 [${this._config.model}]：${ok}`);
    }

    getTools() {
        return wrapOpenAITools(TOOL_DEFS);
    }

    async executeTool(name, params) {
        switch (name) {
            case 'minimax_music_generate':
                return await this._generateMusic({
                    lyrics: params.lyrics,
                    prompt: params.prompt,
                    lyricsOptimizer: params.lyrics_optimizer,
                    filename: params.filename
                });
            case 'minimax_music_generate_instrumental':
                return await this._generateInstrumental(params.prompt, params.filename);
            case 'minimax_music_cover':
                return await this._generateCover({
                    audioUrl: params.audio_url,
                    audioBase64: params.audio_base64,
                    prompt: params.prompt,
                    lyrics: params.lyrics,
                    filename: params.filename
                });
            case 'minimax_music_config':
                return this._applyRuntimeConfig(params);
            case 'minimax_music_status':
                return this._getStatus();
            default:
                return `未知的工具: ${name}`;
        }
    }

    _loadConfig() {
        try {
            const cfg = this.context.getPluginConfig();
            Object.assign(this._config, cfg);
            this._normalizeConfig();
        } catch (e) {
            this.context.log('warn', `加载 MiniMax 音乐配置失败: ${e.message}`);
        }
    }

    _normalizeConfig() {
        const rawSR = parseInt(this._config.sampleRate, 10);
        this._config.sampleRate = (Number.isFinite(rawSR) && rawSR > 0) ? rawSR : DEFAULT_CONFIG.sampleRate;
        const rawBR = parseInt(this._config.bitrate, 10);
        this._config.bitrate = (Number.isFinite(rawBR) && rawBR > 0) ? rawBR : DEFAULT_CONFIG.bitrate;
        if (!this._config.baseUrl) this._config.baseUrl = DEFAULT_CONFIG.baseUrl;
        if (!this._config.model || !SUPPORTED_MODELS.includes(this._config.model)) {
            this._config.model = DEFAULT_CONFIG.model;
        }
        if (!this._config.audioFormat) this._config.audioFormat = DEFAULT_CONFIG.audioFormat;
        this._config.aigcWatermark = Boolean(this._config.aigcWatermark);
        this._config.lyricsOptimizer = Boolean(this._config.lyricsOptimizer);
        this._config.useFreeModelFallback = Boolean(this._config.useFreeModelFallback);
    }

    _audioSetting() {
        return {
            sample_rate: this._config.sampleRate,
            bitrate: this._config.bitrate,
            format: this._config.audioFormat
        };
    }

    _resolveOutputDir() {
        if (this._config.outputDir && String(this._config.outputDir).trim()) {
            return String(this._config.outputDir).trim();
        }
        return path.join(this._pluginDir, 'generated_music');
    }

    _resolveGenerationModel() {
        const m = this._config.model;
        if (GENERATION_MODELS.includes(m)) return m;
        return this._config.useFreeModelFallback ? 'music-2.6-free' : 'music-2.6';
    }

    _resolveCoverModel() {
        return this._config.useFreeModelFallback || this._config.model === 'music-2.6-free'
            ? 'music-cover-free'
            : 'music-cover';
    }

    _saveConfig() {
        try {
            const raw = fs.existsSync(this._configPath)
                ? JSON.parse(fs.readFileSync(this._configPath, 'utf-8'))
                : {};

            for (const [key, val] of Object.entries(this._config)) {
                if (raw[key] && typeof raw[key] === 'object' && 'type' in raw[key]) {
                    raw[key].value = val;
                } else {
                    raw[key] = val;
                }
            }

            fs.writeFileSync(this._configPath, JSON.stringify(raw, null, 2), 'utf-8');
        } catch (error) {
            this.context.log('warn', `保存 plugin_config.json 失败: ${error.message}`);
        }
    }

    async _apiRequest(endpoint, body) {
        if (!this._config.apiKey) {
            throw new Error('未配置 API Key，请在插件「MiniMax 音乐生成」设置中填写，或使用 minimax_music_config');
        }

        const url = `${this._config.baseUrl.replace(/\/$/, '')}${endpoint}`;
        const headers = {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this._config.apiKey}`
        };

        // 为请求设置超时，避免端点无响应时无限挂起（音乐生成较慢，默认给足 10 分钟）
        const rawTimeout = Number(this._config.timeoutMs);
        const timeoutMs = (Number.isFinite(rawTimeout) && rawTimeout > 0) ? rawTimeout : 600000;

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers,
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(timeoutMs)
            });
            const data = await response.json();

            if (!response.ok) {
                const errorMsg = data.base_resp?.status_msg || JSON.stringify(data);
                throw new Error(`API 错误 (${response.status}): ${errorMsg}`);
            }

            if (data.base_resp && data.base_resp.status_code !== 0) {
                const statusCode = data.base_resp.status_code;
                const statusMsg = data.base_resp.status_msg;
                const errorMessages = {
                    1002: '触发限流，请稍后再试（可尝试切换到 free 版或稍后重试）',
                    1004: '账号鉴权失败，请检查 API Key',
                    1008: '账号余额不足',
                    1026: '内容涉及敏感内容',
                    2013: '参数异常，请检查入参是否符合要求',
                    2049: '无效的 API Key'
                };
                const friendlyMsg = errorMessages[statusCode] || statusMsg;
                throw new Error(`生成失败 (${statusCode}): ${friendlyMsg}`);
            }

            return { success: true, data };
        } catch (error) {
            if (error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
                return { success: false, error: `请求超时：MiniMax 接口在 ${Math.round(timeoutMs / 1000)} 秒内未响应，请稍后重试` };
            }
            return { success: false, error: error.message };
        }
    }

    // 清洗模型传入的文件名：替换路径分隔符/穿越(..)与 Windows 非法字符，超长截断，空则回退时间戳
    _sanitizeFilename(name) {
        return String(name || '')
            .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
            .replace(/\.\.+/g, '_')
            .replace(/\s+/g, '_')
            .replace(/_+/g, '_')
            .replace(/^_+|_+$/g, '')
            .slice(0, 80);
    }

    _saveAudioFile(hexData, filename, format) {
        const buffer = Buffer.from(hexData, 'hex');
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const finalFilename = this._sanitizeFilename(filename) || `music_${timestamp}`;
        const fileLeaf = `${finalFilename}.${format}`;

        const preferredDir = this._resolveOutputDir();
        const fallbackDir = path.join(this._pluginDir, 'generated_music');

        try {
            if (!fs.existsSync(preferredDir)) {
                fs.mkdirSync(preferredDir, { recursive: true });
            }
            const filePath = path.join(preferredDir, fileLeaf);
            fs.writeFileSync(filePath, buffer);
            return { path: filePath, fallback: false };
        } catch (primaryError) {
            // 配置目录无法创建/写入（如盘符缺失）时，回退到插件内置目录，绝不丢弃已付费音频
            if (path.resolve(preferredDir) === path.resolve(fallbackDir)) {
                throw primaryError;
            }
            if (!fs.existsSync(fallbackDir)) {
                fs.mkdirSync(fallbackDir, { recursive: true });
            }
            const filePath = path.join(fallbackDir, fileLeaf);
            fs.writeFileSync(filePath, buffer);
            return { path: filePath, fallback: true, reason: primaryError.message };
        }
    }

    _formatResult(filePath, data, headerEmoji = '🎵', headerText = '音乐生成成功！') {
        const extraInfo = data.extra_info || {};
        const duration = extraInfo.music_duration ? (extraInfo.music_duration / 1000).toFixed(1) : '未知';
        const fileSize = extraInfo.music_size ? (extraInfo.music_size / 1024).toFixed(1) : '未知';

        return (
            `${headerEmoji} ${headerText}\n\n` +
            `📁 文件路径: ${filePath}\n` +
            `⏱️ 时长: ${duration} 秒\n` +
            `📊 文件大小: ${fileSize} KB\n` +
            `🎧 采样率: ${extraInfo.music_sample_rate || this._config.sampleRate} Hz\n` +
            `🔊 声道: ${extraInfo.music_channel === 2 ? '立体声' : '单声道'}\n\n` +
            `音乐已保存。`
        );
    }

    async _generateMusic({ lyrics, prompt, lyricsOptimizer, filename, isInstrumental }) {
        if (!this._config.apiKey) {
            return (
                '还没有配置 MiniMax API Key。请在肥牛插件设置中打开「MiniMax 音乐生成」填写 API Key，或使用 minimax_music_config。\n\n' +
                '获取地址：https://platform.minimaxi.com'
            );
        }

        const model = this._resolveGenerationModel();
        const useOptimizer = typeof lyricsOptimizer === 'boolean' ? lyricsOptimizer : this._config.lyricsOptimizer;
        const instrumental = Boolean(isInstrumental);

        const hasLyrics = !!(lyrics && lyrics.trim().length >= 1);
        const hasPrompt = !!(prompt && prompt.trim().length >= 1);

        if (instrumental) {
            if (!hasPrompt) {
                return '生成纯音乐时，prompt 不能为空，请提供风格/情绪/场景描述（1-2000 字符）。';
            }
        } else if (!hasLyrics) {
            if (!useOptimizer) {
                return (
                    '没有提供歌词。可以：\n' +
                    '1) 直接传入 lyrics\n' +
                    '2) 传入 prompt 并设置 lyrics_optimizer=true，由系统自动生成歌词\n' +
                    '3) 使用 minimax_music_generate_instrumental 生成纯音乐'
                );
            }
            if (!hasPrompt) {
                return '开启 lyrics_optimizer 时，必须提供 prompt 作为歌词生成依据。';
            }
        }

        if (hasLyrics && lyrics.length > 3500) {
            return `歌词过长（${lyrics.length} 字符），最多 3500 字符。`;
        }
        if (hasPrompt && prompt.length > 2000) {
            return `风格描述过长（${prompt.length} 字符），最多 2000 字符。`;
        }

        const requestBody = {
            model,
            output_format: 'hex',
            audio_setting: this._audioSetting()
        };

        if (hasLyrics) requestBody.lyrics = lyrics;
        if (hasPrompt) requestBody.prompt = prompt;
        if (instrumental) requestBody.is_instrumental = true;
        if (useOptimizer && !hasLyrics) requestBody.lyrics_optimizer = true;
        if (this._config.aigcWatermark) requestBody.aigc_watermark = true;

        const result = await this._apiRequest('/v1/music_generation', requestBody);
        if (!result.success) {
            return `音乐生成失败：${result.error}`;
        }

        const data = result.data;
        if (data.data?.status === 1) {
            return '音乐正在生成中，请稍后再试...';
        }
        if (data.data?.status !== 2 || !data.data?.audio) {
            return '音乐生成失败，未能获取音频数据。';
        }

        try {
            const format = this._config.audioFormat || 'mp3';
            const saved = this._saveAudioFile(data.data.audio, filename, format);
            const header = instrumental
                ? ['🎼', `纯音乐生成成功！[${model}]`]
                : ['🎵', `音乐生成成功！[${model}]`];
            const fallbackNote = saved.fallback
                ? `\n\n⚠️ 配置的保存目录不可用（${saved.reason}），已改存到插件默认目录。`
                : '';
            return this._formatResult(saved.path, data, header[0], header[1]) + fallbackNote;
        } catch (saveError) {
            return `生成成功但保存失败：${saveError.message}`;
        }
    }

    async _generateInstrumental(prompt, filename) {
        return await this._generateMusic({
            prompt,
            filename,
            isInstrumental: true
        });
    }

    async _generateCover({ audioUrl, audioBase64, prompt, lyrics, filename }) {
        if (!this._config.apiKey) {
            return '还没有配置 MiniMax API Key，请在插件设置中填写或使用 minimax_music_config。';
        }

        if (!audioUrl && !audioBase64) {
            return '翻唱需要提供参考音频：请传入 audio_url 或 audio_base64（二选一）。';
        }
        if (audioUrl && audioBase64) {
            return '参考音频 audio_url 与 audio_base64 只能二选一，请删除其中一个参数。';
        }
        if (!prompt || prompt.trim().length < 10) {
            return '翻唱 prompt 必填，且需 10-300 字符，用于描述目标翻唱风格。';
        }
        if (prompt.length > 300) {
            return `翻唱 prompt 过长（${prompt.length} 字符），最多 300 字符。`;
        }
        if (lyrics) {
            if (lyrics.length < 10 || lyrics.length > 1000) {
                return `自定义歌词长度需在 10-1000 字符之间（当前 ${lyrics.length} 字符）。如不传入将由 ASR 自动提取。`;
            }
        }

        const model = this._resolveCoverModel();
        const requestBody = {
            model,
            prompt,
            output_format: 'hex',
            audio_setting: this._audioSetting()
        };
        if (audioUrl) requestBody.audio_url = audioUrl;
        if (audioBase64) requestBody.audio_base64 = audioBase64;
        if (lyrics) requestBody.lyrics = lyrics;
        if (this._config.aigcWatermark) requestBody.aigc_watermark = true;

        const result = await this._apiRequest('/v1/music_generation', requestBody);
        if (!result.success) {
            return `翻唱生成失败：${result.error}`;
        }

        const data = result.data;
        if (data.data?.status === 1) {
            return '翻唱正在生成中，请稍后再试...';
        }
        if (data.data?.status !== 2 || !data.data?.audio) {
            return '翻唱生成失败，未能获取音频数据。';
        }

        try {
            const format = this._config.audioFormat || 'mp3';
            const saved = this._saveAudioFile(data.data.audio, filename, format);
            const fallbackNote = saved.fallback
                ? `\n\n⚠️ 配置的保存目录不可用（${saved.reason}），已改存到插件默认目录。`
                : '';
            return this._formatResult(saved.path, data, '🎤', `翻唱生成成功！[${model}]`) + fallbackNote;
        } catch (saveError) {
            return `生成成功但保存失败：${saveError.message}`;
        }
    }

    _applyRuntimeConfig(params = {}) {
        const updated = [];
        const {
            api_key,
            model,
            output_dir,
            audio_format,
            sample_rate,
            bitrate,
            aigc_watermark,
            lyrics_optimizer,
            use_free_model_fallback
        } = params;

        if (api_key) {
            this._config.apiKey = api_key;
            updated.push('API Key');
        }
        if (model) {
            if (!SUPPORTED_MODELS.includes(model)) {
                return `模型名称不支持：${model}\n可选值：${SUPPORTED_MODELS.join(', ')}`;
            }
            this._config.model = model;
            updated.push('模型');
        }
        if (output_dir !== undefined && output_dir !== null) {
            this._config.outputDir = String(output_dir).trim();
            updated.push('输出目录');
        }
        if (audio_format && ['mp3', 'wav', 'pcm'].includes(audio_format)) {
            this._config.audioFormat = audio_format;
            updated.push('音频格式');
        }
        if (sample_rate && [16000, 24000, 32000, 44100].includes(Number(sample_rate))) {
            this._config.sampleRate = Number(sample_rate);
            updated.push('采样率');
        }
        if (bitrate && [32000, 64000, 128000, 256000].includes(Number(bitrate))) {
            this._config.bitrate = Number(bitrate);
            updated.push('比特率');
        }
        if (typeof aigc_watermark === 'boolean') {
            this._config.aigcWatermark = aigc_watermark;
            updated.push('AIGC 水印');
        }
        if (typeof lyrics_optimizer === 'boolean') {
            this._config.lyricsOptimizer = lyrics_optimizer;
            updated.push('自动歌词优化');
        }
        if (typeof use_free_model_fallback === 'boolean') {
            this._config.useFreeModelFallback = use_free_model_fallback;
            updated.push('免费版回退');
        }

        if (updated.length > 0) {
            this._saveConfig();
            return (
                `MiniMax 音乐配置已更新：${updated.join(', ')}\n\n` +
                `当前：\n` +
                `- API Key: ${this._config.apiKey ? '已配置 ✓' : '未配置'}\n` +
                `- 输出目录: ${this._resolveOutputDir()}\n` +
                `- 默认生成模型: ${this._config.model}\n` +
                `- 实际生成模型: ${this._resolveGenerationModel()}\n` +
                `- 翻唱模型: ${this._resolveCoverModel()}\n` +
                `- API: ${this._config.baseUrl}\n` +
                `- 格式: ${this._config.audioFormat}\n` +
                `- 采样率: ${this._config.sampleRate} Hz\n` +
                `- 比特率: ${this._config.bitrate} bps\n` +
                `- AIGC 水印: ${this._config.aigcWatermark ? '开' : '关'}\n` +
                `- 自动歌词优化: ${this._config.lyricsOptimizer ? '开' : '关'}\n` +
                `- 免费版回退: ${this._config.useFreeModelFallback ? '开' : '关'}`
            );
        }

        return (
            '未提供可应用的参数。可选：api_key, model, output_dir, audio_format, sample_rate, bitrate, ' +
            'aigc_watermark, lyrics_optimizer, use_free_model_fallback'
        );
    }

    _getStatus() {
        const outputDir = this._resolveOutputDir();
        let musicCount = 0;
        try {
            if (fs.existsSync(outputDir)) {
                const files = fs.readdirSync(outputDir);
                musicCount = files.filter((f) => /\.(mp3|wav|pcm)$/i.test(f)).length;
            }
        } catch {
            // ignore
        }

        return (
            `🎵 MiniMax 音乐插件状态\n\n` +
            `- API Key: ${this._config.apiKey ? '已配置 ✓' : '❌ 未配置'}\n` +
            `- 默认生成模型: ${this._config.model}\n` +
            `- 实际生成模型: ${this._resolveGenerationModel()}\n` +
            `- 翻唱模型: ${this._resolveCoverModel()}\n` +
            `- API 地址: ${this._config.baseUrl}\n` +
            `- 输出目录: ${outputDir}\n` +
            `- 目录内音频文件数: ${musicCount}\n\n` +
            `音频参数：\n` +
            `- 格式: ${this._config.audioFormat}\n` +
            `- 采样率: ${this._config.sampleRate} Hz\n` +
            `- 比特率: ${this._config.bitrate} bps\n\n` +
            `扩展选项：\n` +
            `- AIGC 水印: ${this._config.aigcWatermark ? '开' : '关'}\n` +
            `- 自动歌词优化: ${this._config.lyricsOptimizer ? '开' : '关'}\n` +
            `- 免费版回退: ${this._config.useFreeModelFallback ? '开' : '关'}\n\n` +
            `歌词结构标签：[Intro] [Verse] [Pre Chorus] [Chorus] [Interlude] [Bridge] [Outro] ` +
            `[Post Chorus] [Transition] [Break] [Hook] [Build Up] [Inst] [Solo]`
        );
    }
}

module.exports = MinimaxMusicPlugin;
