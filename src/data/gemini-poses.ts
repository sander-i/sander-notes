export interface GeminiPose {
  id: string;
  label: string;
}

/**
 * 可切换的 Gemini 猫娘形象。
 * 图片来自 lokicorvus/crosspet 的 characters/gemini，
 * 已统一缩放到 220px 宽，缩略图 64px。
 *
 * idle-2 / idle-3 在 CrossPet 里不是独立姿态，而是 idle 的随机帧
 * （App+Characters.swift 按文件名 `-2`、`-3` 后缀归组）。这里单独列出帧，
 * 不要把三张图拆成三个菜单项。
 */
export const geminiIdleFrames = ['idle', 'idle-2', 'idle-3'] as const;

export const geminiPoses: GeminiPose[] = [
  { id: 'idle', label: '待机' },
  { id: 'float', label: '漂浮' },
  { id: 'thinking', label: '思考' },
  { id: 'asking', label: '提问' },
  { id: 'listening', label: '倾听' },
  { id: 'reading', label: '阅读' },
  { id: 'writing', label: '写作' },
  { id: 'running', label: '奔跑' },
  { id: 'searching', label: '搜索' },
  { id: 'delegating', label: '分身' },
  { id: 'drawing', label: '画画' },
  { id: 'happy', label: '开心' },
  { id: 'pat', label: '被摸头' },
  { id: 'surprised', label: '惊讶' },
  { id: 'hum', label: '哼歌' },
  { id: 'stretch', label: '伸懒腰' },
  { id: 'proud', label: '得意' },
  { id: 'update', label: '更新' },
  { id: 'oops', label: '出错' },
  { id: 'tired', label: '疲惫' },
  { id: 'sleeping', label: '睡觉' },
  { id: 'yawn', label: '打哈欠' },
  { id: 'compact', label: '压缩' },
  { id: 'bye', label: '告别' },
  { id: 'busy_left', label: '忙碌 左' },
  { id: 'busy_right', label: '忙碌 右' },
  { id: 'swamped_left', label: '过载 左' },
  { id: 'swamped_right', label: '过载 右' },
  { id: 'annoyed', label: '不悦' },
  { id: 'puffed', label: '气鼓鼓' },
  { id: 'redhot', label: '炸毛' },
  { id: 'sulk', label: '生闷气' },
  { id: 'dizzy', label: '眩晕' },
  { id: 'coaxed', label: '被哄好' },
  { id: 'forgiven', label: '原谅' },
  { id: 'greet_dawn', label: '凌晨' },
  { id: 'greet_morning', label: '早安' },
  { id: 'greet_noon', label: '午间' },
  { id: 'greet_afternoon', label: '下午' },
  { id: 'greet_evening', label: '晚上' },
  { id: 'greet_night', label: '深夜' },
  { id: 'fest_spring', label: '春节' },
  { id: 'fest_lantern', label: '元宵' },
  { id: 'fest_dragonboat', label: '端午' },
  { id: 'fest_midautumn', label: '中秋' },
  { id: 'fest_national', label: '国庆' },
  { id: 'fest_halloween', label: '万圣节' },
  { id: 'fest_christmas', label: '圣诞节' },
  { id: 'fest_newyear', label: '新年' },
];

/** 边缘探头形象单独一组：只露半个身子，贴在视口边。 */
export const geminiEdges: GeminiPose[] = [
  { id: 'edge_left', label: '左侧' },
  { id: 'edge_left_peek', label: '左侧探头' },
  { id: 'edge_right', label: '右侧' },
  { id: 'edge_right_peek', label: '右侧探头' },
];

export const defaultPose = 'idle';
