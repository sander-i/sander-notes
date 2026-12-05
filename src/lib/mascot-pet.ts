/**
 * 网页版桌宠：交互与状态机。
 *
 * 行为逻辑移植自 CrossPet 的 app/web/index.html
 * (https://github.com/lokicorvus/crosspet)，Copyright (c) 2026 lokicorvus and
 * CrossPet contributors，MIT License。立绘与台词按 CC BY-NC-SA 4.0 使用。
 */

import { geminiGreeting, geminiIdleActions, geminiLines } from '../data/gemini-lines';
import { geminiIdleFrames } from '../data/gemini-poses';

const STORAGE = {
  mode: 'mascot-mode',
  pose: 'mascot-pose',
  pos: 'mascot-pos',
  side: 'mascot-side',
  hidden: 'mascot-hidden',
  greeted: 'mascot-greeted',
  helloAt: 'mascot-hello-at',
} as const;

/** 形象模式：常驻（时段/节日）、随机、手动指定。 */
type PoseMode = 'resident' | 'random' | 'manual';

/** 没有存过模式时用哪种。第 3 条要求默认随机；要改默认常驻把这里改成 'resident'。 */
const DEFAULT_POSE_MODE: PoseMode = 'random';

/** 姿态对应的身体动画（类名）。 */
const MOTION: Record<string, string> = {
  idle: 'pet-m-bob',
  listening: 'pet-m-hop',
  thinking: 'pet-m-rock',
  reading: 'pet-m-rock',
  writing: 'pet-m-bob',
  running: 'pet-m-quick',
  searching: 'pet-m-sway',
  delegating: 'pet-m-sway',
  happy: 'pet-m-jump',
  proud: 'pet-m-hop',
  oops: 'pet-m-shake',
  surprised: 'pet-m-jolt',
  pat: 'pet-m-sway',
  sleeping: 'pet-m-slow',
  tired: 'pet-m-slow',
  hum: 'pet-m-sway',
  stretch: 'pet-m-squish',
  yawn: 'pet-m-squish',
  drawing: 'pet-m-rock',
  compact: 'pet-m-squish',
  float: 'pet-m-float',
  asking: 'pet-m-hop',
  update: 'pet-m-gift',
  bye: 'pet-m-dash',
  annoyed: 'pet-m-rock',
  puffed: 'pet-m-jolt',
  redhot: 'pet-m-angry',
  sulk: 'pet-m-slow',
  dizzy: 'pet-m-dizzy',
  coaxed: 'pet-m-sway',
  forgiven: 'pet-m-hop',
  greet_morning: 'pet-m-hop',
  greet_noon: 'pet-m-bob',
  greet_afternoon: 'pet-m-sway',
  greet_evening: 'pet-m-sway',
  greet_night: 'pet-m-slow',
  greet_dawn: 'pet-m-slow',
  fest_halloween: 'pet-m-gift',
  fest_christmas: 'pet-m-gift',
  fest_newyear: 'pet-m-jump',
  fest_spring: 'pet-m-gift',
  fest_lantern: 'pet-m-gift',
  fest_dragonboat: 'pet-m-gift',
  fest_midautumn: 'pet-m-gift',
  fest_national: 'pet-m-hop',
};

/** 短暂动作演多久，然后回到待机。 */
const TRANSIENT: Record<string, number> = {
  happy: 5000,
  proud: 6000,
  oops: 4000,
  surprised: 3000,
  pat: 4000,
  hum: 4000,
  stretch: 3200,
  yawn: 3000,
  float: 4000,
  annoyed: 4500,
  puffed: 5000,
  dizzy: 3000,
  coaxed: 3500,
  forgiven: 5000,
};
for (const p of Object.keys(MOTION)) {
  if (p.startsWith('greet_')) TRANSIENT[p] = 5500;
  else if (p.startsWith('fest_')) TRANSIENT[p] = 6500;
}

/** 没有某张立绘时顺着替补往下找；本地素材齐全，留空即可。 */
const FALLBACK: Record<string, string> = {};

const DWELL = 2500;
const SLEEP_AFTER = 10 * 60 * 1000;
const ANGER_DECAY = 2;
/** 贴边：身体中线离视口边小于身宽的 30% 才吸过去（同 CrossPet 的 dockSide）。 */
const DOCK_REACH = 0.3;
const HELLO_COOLDOWN = 30 * 60 * 1000;

/** 农历节日的公历日期（春节、元宵、端午、中秋），由 CrossPet 预先生成。 */
const LUNAR: Record<number, string[]> = {
  2026: ['02-17', '03-03', '06-19', '09-25'],
  2027: ['02-06', '02-20', '06-09', '09-15'],
  2028: ['01-26', '02-09', '05-28', '10-03'],
  2029: ['02-13', '02-27', '06-16', '09-22'],
  2030: ['02-03', '02-17', '06-05', '09-12'],
  2031: ['01-23', '02-06', '06-24', '10-01'],
  2032: ['02-11', '02-25', '06-12', '09-19'],
  2033: ['01-31', '02-14', '06-01', '09-08'],
  2034: ['02-19', '03-05', '06-20', '09-27'],
  2035: ['02-08', '02-22', '06-10', '09-16'],
  2036: ['01-28', '02-11', '05-30', '10-04'],
};

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* 隐私模式等场景下存不了，忽略 */
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function timeSlot(d: Date): string {
  const h = d.getHours();
  return h >= 23 || h < 2 ? 'night' : h < 5 ? 'dawn' : h < 11 ? 'morning' : h < 14 ? 'noon' : h < 18 ? 'afternoon' : 'evening';
}

function festivalOf(d: Date): string | null {
  const y = d.getFullYear();
  const md = ymd(d).slice(5);
  const [spring, lantern, dragonboat, midautumn] = LUNAR[y] ?? [];
  if (md === lantern) return 'lantern';
  if (md === dragonboat) return 'dragonboat';
  if (md === midautumn) return 'midautumn';
  if (md === '10-31') return 'halloween';
  if (md === '12-24' || md === '12-25') return 'christmas';
  if (md === '01-01') return 'newyear';
  if (spring) {
    const days = (d.getTime() - new Date(`${y}-${spring}T00:00:00`).getTime()) / 86400000;
    if (days >= 0 && days < 7) return 'spring';
  }
  if (md >= '10-01' && md <= '10-07') return 'national';
  return null;
}

function linesOf(pose: string): string[] {
  return geminiLines[pose] ?? [];
}

/** 挂载桌宠。页面里没有对应 DOM 时直接退出。 */
export function initMascot(): void {
  const root = document.querySelector<HTMLElement>('[data-pet]');
  if (!root) return;

  const stage = root!.querySelector<HTMLElement>('[data-pet-stage]');
  const toggle = root!.querySelector<HTMLButtonElement>('[data-pet-toggle]');
  const bubble = root!.querySelector<HTMLElement>('[data-pet-bubble]');
  const menu = root!.querySelector<HTMLElement>('[data-pet-menu]');
  const recall = document.querySelector<HTMLButtonElement>('[data-pet-recall]');
  const imgA = root!.querySelector<HTMLImageElement>('[data-pet-image="a"]');
  const imgB = root!.querySelector<HTMLImageElement>('[data-pet-image="b"]');
  const picks = Array.from(root!.querySelectorAll<HTMLButtonElement>('[data-pose]'));
  const modeButtons = Array.from(root!.querySelectorAll<HTMLButtonElement>('[data-pose-mode]'));
  if (!stage || !toggle || !bubble || !menu || !imgA || !imgB || picks.length === 0) return;
  // 闭包里 TS 不保留 null 收窄，这里固化成非空别名。
  const petRoot = root;
  const imgAEl = imgA;
  const imgBEl = imgB;

  const base = `${(document.documentElement.dataset.base ?? '/').replace(/\/$/, '')}/`;
  const urlOf = (id: string): string => `${base}gemini/${id}.webp`;
  const storedPose = readStorage(STORAGE.pose);
  const knownPose = storedPose && picks.some((item) => item.dataset.pose === storedPose) ? storedPose : null;
  const storedMode = readStorage(STORAGE.mode);
  let poseMode: PoseMode =
    storedMode === 'resident' || storedMode === 'random' || storedMode === 'manual'
      ? storedMode
      : knownPose
        ? 'manual'
        : DEFAULT_POSE_MODE;
  let idlePose = knownPose ?? picks[0].dataset.pose ?? 'idle';
  /** 当前 idle 实际用的图片 id（可能是待机帧），菜单高亮和常驻刷新都看它。 */
  let idleArt = '';
  let lastRandomPose = '';
  let searchActive = false;

  let active = imgAEl;
  let currentUrl = imgAEl.getAttribute('src') ?? '';
  let pose = '';
  let shownAt = 0;
  let lastActive = Date.now();
  let tucked: 'left' | 'right' | null = null;
  let tuckedPeek = false;
  let hidden = false;
  let menuOpen = false;

  let pendingTimer: number | undefined;
  let revertTimer: number | undefined;
  let sayTimer: number | undefined;
  let shakeEndTimer: number | undefined;
  let sulkTimer: number | undefined;
  let anger = 0;
  let angerAt = Date.now();
  let sulking = false;
  let coax = 0;

  let dragging = false;
  let moved = false;
  let suppressClick = false;
  let downAt = 0;
  let downX = 0;
  let downY = 0;
  let originLeft = 0;
  let originBottom = 0;
  // 甩动判定同 CrossPet 的 DragView：18px 反向、0.9 秒内两次反转、0.3 秒节流。
  let swingX = 0;
  let swingDir = 0;
  let swings: number[] = [];
  let shook = false;
  let shakeSaidAt = 0;
  let longPressTimer: number | undefined;
  let suppressTimer: number | undefined;

  // ---- 图片 ----
  /** 常驻形象：节假日用节日立绘，平时按当前时段用 greet_* 立绘。 */
  function residentPoseId(): string {
    const now = new Date();
    const fest = festivalOf(now);
    const festival = fest ? `fest_${fest}` : '';
    if (festival && picks.some((item) => item.dataset.pose === festival)) return festival;
    const greet = `greet_${timeSlot(now)}`;
    return picks.some((item) => item.dataset.pose === greet) ? greet : 'idle';
  }

  /** 随机形象：从菜单里的全部姿态随机挑一张，尽量不连着重复。 */
  function randomPoseId(): string {
    if (picks.length < 2) return picks[0].dataset.pose ?? 'idle';
    let id = lastRandomPose;
    for (let i = 0; i < 8 && id === lastRandomPose; i++) id = pick(picks).dataset.pose ?? 'idle';
    lastRandomPose = id;
    return id;
  }

  function restPoseId(): string {
    if (poseMode === 'resident') return residentPoseId();
    if (poseMode === 'random') return randomPoseId();
    return idlePose;
  }

  function imageFor(name: string): string {
    let resolved = name === 'idle' ? restPoseId() : name;
    for (let i = 0; i < 5 && FALLBACK[resolved]; i++) resolved = FALLBACK[resolved];
    // idle 有多帧：每回待机随机一张，同 CrossPet 的 framesFor。
    if (resolved === 'idle') resolved = pick(geminiIdleFrames);
    if (name === 'idle') idleArt = resolved;
    return urlOf(resolved);
  }

  function showImage(url: string): void {
    if (!url || url === currentUrl) return;
    currentUrl = url;
    const next = active === imgAEl ? imgBEl : imgAEl;
    next.onload = () => {
      next.onload = null;
      if (currentUrl !== url) return;
      next.classList.add('is-on');
      active.classList.remove('is-on');
      active = next;
    };
    next.src = url;
  }

  // ---- 状态 ----
  function restPose(): string {
    return 'idle';
  }

  function applyMotion(name: string): void {
    for (const cls of Array.from(stage!.classList)) {
      if (cls.startsWith('pet-m-')) stage!.classList.remove(cls);
    }
    stage!.classList.add(MOTION[name] ?? 'pet-m-bob');
  }

  function setPose(next: string): void {
    if (tucked) next = `edge_${tucked}${tuckedPeek ? '_peek' : ''}`;
    if (next === pose) return;
    pose = next;
    showImage(imageFor(next));
    applyMotion(next);
  }

  function say(line: string, duration?: number): void {
    window.clearTimeout(sayTimer);
    if (!line) {
      bubble!.hidden = true;
      bubble!.textContent = '';
      bubble!.classList.remove('is-shown');
      return;
    }
    bubble!.textContent = line;
    bubble!.hidden = false;
    bubble!.classList.add('is-shown');
    const fallback = pose === 'sleeping' ? 8000 : 4500;
    sayTimer = window.setTimeout(() => {
      if (bubble!.textContent !== line) return;
      bubble!.hidden = true;
      bubble!.textContent = '';
      bubble!.classList.remove('is-shown');
    }, duration ?? TRANSIENT[pose] ?? fallback);
  }

  function show(next: string, urgent = false): void {
    if (hidden) return;
    window.clearTimeout(pendingTimer);
    const wait = shownAt + DWELL - Date.now();
    if (!urgent && wait > 0) {
      pendingTimer = window.setTimeout(() => show(next, true), wait);
      return;
    }
    shownAt = Date.now();
    window.clearTimeout(revertTimer);
    if (next !== pose) {
      setPose(next);
      const lines = linesOf(next);
      // 没有专属台词的姿态也要清掉上一句，避免气泡一直挂着。
      say(lines.length ? pick(lines) : '');
    }
    if (TRANSIENT[next]) {
      revertTimer = window.setTimeout(() => {
        setPose(restPose());
        say('');
      }, TRANSIENT[next]);
    }
  }

  // ---- 生气 / 哄 ----
  function angerNow(): number {
    anger = Math.max(0, anger - (sulking ? 0 : ((Date.now() - angerAt) / 1000) * ANGER_DECAY));
    angerAt = Date.now();
    return anger;
  }

  function angerLevel(value: number): string | null {
    return value >= 75 ? 'redhot' : value >= 45 ? 'puffed' : value >= 20 ? 'annoyed' : null;
  }

  function addAnger(n: number): void {
    angerNow();
    anger = Math.min(100, anger + n);
  }

  // ---- 生气反应 / 摸头 ----
  function react(): void {
    if (hidden || tucked) return;
    const level = angerLevel(angerNow());
    if (!level) return;
    if (sulking) {
      show('sulk', true);
      return;
    }
    if (level !== 'redhot') {
      show(level, true);
      return;
    }
    sulking = true;
    coax = 0;
    show('redhot', true);
    window.clearTimeout(sulkTimer);
    sulkTimer = window.setTimeout(() => {
      if (!sulking) return;
      show('sulk', true);
      sulkTimer = window.setTimeout(() => {
        if (!sulking) return;
        sulking = false;
        anger = 30;
        angerAt = Date.now();
        show('idle', true);
      }, 45000);
    }, 3500);
  }

  function shake(): void {
    if (hidden || tucked || dragging === false) return;
    lastActive = Date.now();
    addAnger(7);
    show('dizzy', true);
    window.clearTimeout(shakeEndTimer);
    shakeEndTimer = window.setTimeout(react, 900);
  }

  function showSay(next: string): void {
    const was = pose;
    show(next, true);
    if (was === next) {
      const lines = linesOf(next);
      if (lines.length) say(pick(lines));
    }
  }

  function forgive(): void {
    sulking = false;
    coax = 0;
    anger = 0;
    angerAt = Date.now();
    window.clearTimeout(sulkTimer);
    show('forgiven', true);
  }

  function coaxHer(): void {
    if (sulking) {
      coax += 1;
      if (coax >= 3) {
        forgive();
        return;
      }
      showSay('coaxed');
      return;
    }
    anger = Math.max(0, anger - 25);
    angerAt = Date.now();
    showSay(angerLevel(anger) ? 'coaxed' : 'forgiven');
  }

  function pat(): void {
    lastActive = Date.now();
    if (tucked) {
      untuck();
      return;
    }
    if (pose === 'sleeping') {
      show('yawn', true);
      say('唔…你回来啦喵');
      return;
    }
    if (sulking || angerNow() >= 20) {
      coaxHer();
      return;
    }
    show('pat', true);
  }

  function poke(): void {
    lastActive = Date.now();
    if (tucked) {
      untuck();
      return;
    }
    if (pose === 'sleeping') {
      show('yawn', true);
      say('喵……干嘛叫醒我');
      return;
    }
    show('surprised', true);
  }

  // ---- 位置 / 贴边 ----
  function readPos(): { x: number; y: number } | null {
    const raw = readStorage(STORAGE.pos);
    if (!raw) return null;
    try {
      const value = JSON.parse(raw) as { x?: unknown; y?: unknown };
      if (typeof value.x !== 'number' || typeof value.y !== 'number') return null;
      return { x: value.x, y: value.y };
    } catch {
      return null;
    }
  }

  function clampLeft(x: number): number {
    // 从贴边（110px）出来时布局还没更新，按正常宽度兜底，避免人物右半截跑出视口。
    const width = Math.max(petRoot.offsetWidth, 168);
    // 署名比人物宽 40px（左右各 20），留出余量，免得贴到视口边被裁字。
    return Math.max(20, Math.min(x, window.innerWidth - width - 20));
  }

  function clampBottom(y: number): number {
    return Math.max(0, Math.min(y, window.innerHeight - 48));
  }

  function applyPos(): void {
    if (tucked) return;
    const pos = readPos();
    if (!pos) {
      petRoot.style.left = '';
      petRoot.style.bottom = '';
      return;
    }
    petRoot.style.left = `${clampLeft(pos.x)}px`;
    petRoot.style.bottom = `${clampBottom(pos.y)}px`;
  }

  function savePos(x: number, y: number): void {
    writeStorage(STORAGE.pos, JSON.stringify({ x: Math.round(x), y: Math.round(y) }));
  }

  function setTucked(side: 'left' | 'right' | null, silent = false): void {
    if (side === tucked) return;
    const was = tucked;
    tucked = side;
    tuckedPeek = false;
    if (side) petRoot.dataset.tucked = side;
    else delete petRoot.dataset.tucked;
    window.clearTimeout(pendingTimer);
    window.clearTimeout(revertTimer);
    if (side) {
      const rect = petRoot.getBoundingClientRect();
      savePos(rect.left, window.innerHeight - rect.bottom);
      pose = '';
      setPose(`edge_${side}`);
      say('');
      writeStorage(STORAGE.side, side);
      if (!silent) say(pick(['贴边待着喵～', '我在这边扒着喵']), 3000);
    } else if (was) {
      applyPos();
      pose = '';
      writeStorage(STORAGE.side, null);
      if (!silent) show('happy', true);
    }
  }

  function untuck(): void {
    if (!tucked) return;
    setTucked(null);
  }

  function resetCorner(): void {
    if (tucked) {
      tucked = null;
      tuckedPeek = false;
      delete petRoot.dataset.tucked;
      writeStorage(STORAGE.side, null);
    }
    writeStorage(STORAGE.pos, null);
    petRoot.style.left = '';
    petRoot.style.bottom = '';
    pose = '';
    lastActive = Date.now();
    show('happy', true);
    say('回到角落啦喵～');
  }

  // ---- 模式 ----
  function syncPoseMode(): void {
    for (const button of modeButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.poseMode === poseMode));
    }
    for (const item of picks) {
      item.setAttribute(
        'aria-pressed',
        String(poseMode === 'manual' && item.dataset.pose === idlePose),
      );
    }
  }

  function applyPoseMode(next: PoseMode): void {
    poseMode = next;
    writeStorage(STORAGE.mode, next);
    lastActive = Date.now();
    syncPoseMode();
    if (tucked) return;
    pose = '';
    setPose(restPose());
    say('');
  }

  // ---- 菜单 / 隐藏 ----
  // 菜单用 fixed 定位：宠物可能在页面中部，贴着宠物向上弹会有一部分顶出视口，
  // 「回到角落」这类顶部按钮就点不到。按上下可用空间放到宠物上方或下方，并限制高度。
  function positionMenu(): void {
    const el = menu!;
    el.style.maxHeight = '';
    el.style.top = '0px';
    el.style.bottom = 'auto';
    el.style.left = '0px';
    el.style.right = 'auto';
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const rect = petRoot.getBoundingClientRect();
    const gap = 8;
    const above = rect.top - gap;
    const below = window.innerHeight - rect.bottom - gap;
    // 和 CSS 的 min(62vh, 480px) 取同一个上限，别让菜单占满整屏。
    const limit = Math.min(480, window.innerHeight * 0.62);
    const useAbove = height <= above || above >= below;
    if (useAbove) {
      el.style.top = 'auto';
      el.style.bottom = `${window.innerHeight - rect.top + gap}px`;
      el.style.maxHeight = `${Math.min(limit, Math.max(120, above))}px`;
    } else {
      el.style.top = `${rect.bottom + gap}px`;
      el.style.bottom = 'auto';
      el.style.maxHeight = `${Math.min(limit, Math.max(120, below))}px`;
    }
    el.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
  }

  // 立绘列表打开时滚到当前正在展示的那张，别停在顶部看不到她现在的样子。
  function currentPoseId(): string {
    const id = pose === 'idle' ? idleArt : pose;
    return picks.some((item) => item.dataset.pose === id) ? id : picks[0].dataset.pose ?? 'idle';
  }

  function scrollPoseIntoView(): void {
    const grid = menu!.querySelector<HTMLElement>('.pet-grid');
    const item = grid?.querySelector<HTMLElement>(`[data-pose="${currentPoseId()}"]`);
    for (const pick of picks) pick.classList.toggle('is-current', pick === item);
    if (!grid || !item) return;
    const gridRect = grid.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    grid.scrollTop += itemRect.top - gridRect.top - (gridRect.height - itemRect.height) / 2;
  }

  function openMenu(): void {
    if (hidden || menuOpen) return;
    menuOpen = true;
    menu!.hidden = false;
    positionMenu();
    petRoot.dataset.menuOpen = '';
    toggle!.setAttribute('aria-expanded', 'true');
    // 锁定当前展示立绘：停掉待机动作排队和短暂动作的回退，菜单期间不换图。
    window.clearTimeout(pendingTimer);
    window.clearTimeout(revertTimer);
    menu!.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    scrollPoseIntoView();
  }

  function closeMenu(focusToggle = false): void {
    if (!menuOpen) return;
    menuOpen = false;
    menu!.hidden = true;
    delete petRoot.dataset.menuOpen;
    toggle!.setAttribute('aria-expanded', 'false');
    // 解锁：短暂动作重新安排回待机，别一直停在摸头/惊讶上。
    if (TRANSIENT[pose]) {
      window.clearTimeout(revertTimer);
      revertTimer = window.setTimeout(() => {
        setPose(restPose());
        say('');
      }, 1500);
    }
    if (focusToggle) toggle!.focus();
  }

  function hidePet(): void {
    closeMenu();
    show('bye', true);
    say(pick(linesOf('bye')), 1600);
    window.setTimeout(() => {
      hidden = true;
      petRoot.dataset.hidden = '';
      if (recall) recall.hidden = false;
      writeStorage(STORAGE.hidden, '1');
      bubble!.hidden = true;
    }, 1600);
  }

  function showPet(): void {
    hidden = false;
    delete petRoot.dataset.hidden;
    if (recall) recall.hidden = true;
    writeStorage(STORAGE.hidden, null);
    lastActive = Date.now();
    if (tucked) {
      tucked = null;
      tuckedPeek = false;
      delete petRoot.dataset.tucked;
      writeStorage(STORAGE.side, null);
    }
    pose = '';
    applyPos();
    show('happy', true);
  }

  // ---- 顶栏搜索联动 ----
  // 搜索框展开（点击 / 聚焦）时演 searching，收起后回到当前形象模式。
  const searchRoot = document.querySelector<HTMLElement>('[data-header-search]');
  function setSearchActive(active: boolean): void {
    if (active === searchActive) return;
    if (active) {
      if (hidden || tucked || menuOpen) return;
      searchActive = true;
      lastActive = Date.now();
      show('searching', true);
      return;
    }
    searchActive = false;
    if (hidden || tucked || menuOpen) return;
    pose = '';
    setPose(restPose());
    say('');
  }

  // ---- 按时段 / 节日打招呼 ----
  function readGreeted(): string[] {
    const raw = readStorage(STORAGE.greeted);
    if (!raw) return [];
    try {
      const value = JSON.parse(raw) as unknown;
      return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
    } catch {
      return [];
    }
  }

  function timeGreet(): boolean {
    if (hidden || tucked || searchActive) return false;
    const now = new Date();
    const fest = festivalOf(now);
    const slot = timeSlot(now);
    const day = ymd(new Date(now.getTime() - 5 * 3600 * 1000));
    const slotKey = `slot:${day}:${slot}`;
    const festKey = fest ? `fest:${ymd(now)}:${fest}` : '';
    const done = readGreeted();
    let next: string | null = null;
    if (fest && !done.includes(festKey) && linesOf(`fest_${fest}`).length) next = `fest_${fest}`;
    else if (!done.includes(slotKey) && linesOf(`greet_${slot}`).length) next = `greet_${slot}`;
    if (!next) return false;
    const kept = done.filter((key) => key.includes(day) || key.includes(ymd(now)));
    writeStorage(STORAGE.greeted, JSON.stringify([...kept, slotKey, ...(fest && festKey ? [festKey] : [])]));
    show(next, true);
    return true;
  }

  function hello(): void {
    if (hidden || tucked || searchActive) return;
    // 时段 / 节日招呼不受登场招呼的 30 分钟冷却限制，同 CrossPet 的 arrivalGreeting。
    if (timeGreet()) return;
    const now = Date.now();
    const last = Number(readStorage(STORAGE.helloAt) ?? 0);
    if (now - last < HELLO_COOLDOWN) return;
    writeStorage(STORAGE.helloAt, String(now));
    show('happy', true);
    say(geminiGreeting);
  }

  // ---- 闲着的时候 ----
  function idleTick(): void {
    if (hidden || document.hidden || tucked || menuOpen || dragging || searchActive) return;
    if (pose !== 'idle' && pose !== 'tired') return;
    const quiet = Date.now() - lastActive;
    if (quiet > SLEEP_AFTER) {
      show('sleeping', true);
      say(pick(linesOf('sleeping')), 9000);
      return;
    }
    if (Math.random() > 0.42) return;
    const builtin = ['hum', 'stretch'];
    if (quiet > 3 * 60 * 1000) builtin.push('yawn');
    const pool = [...geminiIdleActions, ...geminiIdleActions, ...builtin];
    const action = pick(pool);
    if (!TRANSIENT[action]) TRANSIENT[action] = 4000;
    show(action, true);
  }

  // ---- 拖动 / 甩动 ----
  function onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    if (menuOpen) closeMenu();
    // 按下就接管指针：快速拖动时指针会先离开按钮，不捕获就收不到后续 pointermove。
    try {
      toggle!.setPointerCapture(event.pointerId);
    } catch {
      /* 部分浏览器不支持，忽略 */
    }
    downAt = Date.now();
    downX = event.clientX;
    downY = event.clientY;
    moved = false;
    dragging = false;
    const rect = petRoot.getBoundingClientRect();
    originLeft = rect.left;
    originBottom = window.innerHeight - rect.bottom;
    swingX = event.clientX;
    swingDir = 0;
    swings = [];
    shook = false;
    shakeSaidAt = 0;
    window.clearTimeout(longPressTimer);
    longPressTimer = window.setTimeout(() => {
      if (moved || menuOpen || hidden) return;
      suppressClick = true;
      openMenu();
    }, 550);
  }

  function onPointerMove(event: PointerEvent): void {
    if (downAt === 0) return;
    const dx = event.clientX - downX;
    const dy = event.clientY - downY;
    if (!dragging && Math.hypot(dx, dy) > 6) {
      moved = true;
      dragging = true;
      window.clearTimeout(longPressTimer);
      suppressClick = true;
      petRoot.dataset.dragging = '';
      try {
        toggle!.setPointerCapture(event.pointerId);
      } catch {
        /* 部分浏览器不支持，忽略 */
      }
      if (tucked) {
        tucked = null;
        tuckedPeek = false;
        delete petRoot.dataset.tucked;
        writeStorage(STORAGE.side, null);
        // 从贴边直接拖出来：马上换回常态立绘，别让她一路拖着 edge 图。
        pose = '';
        setPose(restPose());
      }
      swingX = event.clientX;
      swingDir = 0;
      swings = [];
      shook = false;
      say('');
    }
    if (!dragging) return;
    event.preventDefault();
    // 拖动时允许身体多出屏幕一截，否则正常边距下永远够不到 30% 中线的贴边阈值。
    // 两边各多让 1px：中线正好压在阈值上时 rect 的浮点误差会让松手判定失败。
    const width = Math.max(petRoot.offsetWidth, 168);
    const reach = width * DOCK_REACH;
    const minLeft = reach - width / 2 - 1;
    const maxLeft = window.innerWidth - reach - width / 2 + 1;
    petRoot.style.left = `${Math.max(minLeft, Math.min(originLeft + dx, maxLeft))}px`;
    petRoot.style.bottom = `${clampBottom(originBottom - dy)}px`;

    // 甩：横向来回反转。18px 反向、0.9 秒内两次反转才算在甩，0.3 秒最多报一次。
    const px = event.clientX;
    if (swingDir === 0) {
      if (Math.abs(px - swingX) > 18) {
        swingDir = px > swingX ? 1 : -1;
        swingX = px;
      }
    } else if ((px - swingX) * swingDir > 0) {
      swingX = px;
    } else if ((swingX - px) * swingDir > 18) {
      swingDir = -swingDir;
      swingX = px;
      const now = Date.now();
      swings.push(now);
      swings = swings.filter((at) => now - at < 900);
      if (swings.length >= 2 && now - shakeSaidAt > 300) {
        shook = true;
        shakeSaidAt = now;
        shake();
      }
    }
  }

  function onPointerUp(event: PointerEvent): void {
    window.clearTimeout(longPressTimer);
    if (!dragging) {
      downAt = 0;
      return;
    }
    dragging = false;
    delete petRoot.dataset.dragging;
    try {
      toggle!.releasePointerCapture(event.pointerId);
    } catch {
      /* 忽略 */
    }
    const rect = petRoot.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const reach = rect.width * DOCK_REACH;
    // 贴边看身体中线，同 CrossPet；刚甩过她就不吸边，免得甩完直接粘在边上。
    const side = shook
      ? null
      : center <= reach
        ? 'left'
        : window.innerWidth - center <= reach
          ? 'right'
          : null;
    if (side) {
      setTucked(side);
    } else {
      // 甩过她、或没到贴边阈值：把拖出屏幕的部分收回正常范围再记位置。
      const x = clampLeft(rect.left);
      const y = clampBottom(window.innerHeight - rect.bottom);
      petRoot.style.left = `${x}px`;
      petRoot.style.bottom = `${y}px`;
      savePos(x, y);
      writeStorage(STORAGE.side, null);
    }
    swingDir = 0;
    swings = [];
    window.clearTimeout(suppressTimer);
    suppressTimer = window.setTimeout(() => {
      suppressClick = false;
    }, 350);
    window.clearTimeout(shakeEndTimer);
    shakeEndTimer = window.setTimeout(react, 900);
    downAt = 0;
  }

  function onPointerCancel(): void {
    window.clearTimeout(longPressTimer);
    if (dragging) {
      dragging = false;
      delete petRoot.dataset.dragging;
    }
    swingDir = 0;
    swings = [];
    downAt = 0;
    suppressClick = false;
  }

  // ---- 左右贴边探头 ----
  petRoot.addEventListener('pointerenter', () => {
    if (!tucked || tuckedPeek || menuOpen) return;
    tuckedPeek = true;
    pose = '';
    setPose(`edge_${tucked}`);
  });

  petRoot.addEventListener('pointerleave', () => {
    if (!tucked || !tuckedPeek || menuOpen) return;
    tuckedPeek = false;
    pose = '';
    setPose(`edge_${tucked}`);
  });

  // ---- 事件 ----
  toggle.addEventListener('click', (event) => {
    // 鼠标/触摸点完就失焦：否则之后按 Home/方向键，浏览器把焦点算成键盘操作，
    // 宠物按钮会突然套上 focus-visible 的选中框。键盘触发的 click（detail 0）保留焦点。
    if (event.detail > 0) toggle.blur();
    if (suppressClick) {
      suppressClick = false;
      event.preventDefault();
      return;
    }
    if (menuOpen) {
      closeMenu();
      return;
    }
    pat();
  });

  toggle.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    openMenu();
  });

  toggle.addEventListener('keydown', (event) => {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      openMenu();
    }
  });

  toggle.addEventListener('pointerdown', onPointerDown);
  toggle.addEventListener('pointermove', onPointerMove);
  toggle.addEventListener('pointerup', onPointerUp);
  toggle.addEventListener('pointercancel', onPointerCancel);
  toggle.addEventListener('dragstart', (event) => event.preventDefault());

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuOpen) closeMenu(true);
  });

  document.addEventListener('pointerdown', (event) => {
    if (!menuOpen) return;
    if (petRoot.contains(event.target as Node)) return;
    closeMenu();
  });

  recall?.addEventListener('click', () => showPet());

  for (const button of Array.from(menu.querySelectorAll<HTMLButtonElement>('[data-pet-action]'))) {
    button.addEventListener('click', (event) => {
      const action = button.dataset.petAction;
      if (event.detail > 0) {
        // 鼠标点菜单：关掉后把焦点从隐藏的菜单按钮上清掉，别留着给 Home 键触发选中框。
        closeMenu();
        (document.activeElement as HTMLElement | null)?.blur();
      } else {
        closeMenu(true);
      }
      if (action === 'pat') pat();
      else if (action === 'poke') poke();
      else if (action === 'corner') resetCorner();
      else if (action === 'hide') hidePet();
    });
  }

  for (const button of modeButtons) {
    button.addEventListener('click', (event) => {
      const next = button.dataset.poseMode;
      if (next !== 'resident' && next !== 'random') return;
      if (event.detail > 0) {
        closeMenu();
        (document.activeElement as HTMLElement | null)?.blur();
      } else {
        closeMenu(true);
      }
      applyPoseMode(next);
    });
  }

  for (const item of picks) {
    item.addEventListener('click', () => {
      const id = item.dataset.pose ?? '';
      if (!id) return;
      poseMode = 'manual';
      writeStorage(STORAGE.mode, 'manual');
      idlePose = id;
      writeStorage(STORAGE.pose, id);
      syncPoseMode();
      lastActive = Date.now();
      window.clearTimeout(revertTimer);
      if (!tucked) {
        pose = '';
        setPose('idle');
        say(pick(linesOf('happy')), 3000);
      }
      closeMenu();
    });
  }

  window.addEventListener(
    'resize',
    () => {
      if (menuOpen) closeMenu();
      if (tucked) return;
      const pos = readPos();
      if (!pos) return;
      const x = clampLeft(pos.x);
      const y = clampBottom(pos.y);
      petRoot.style.left = `${x}px`;
      petRoot.style.bottom = `${y}px`;
      savePos(x, y);
    },
    { passive: true },
  );

  window.addEventListener(
    'scroll',
    () => {
      if (menuOpen) closeMenu();
    },
    { passive: true },
  );

  // ---- 初始化 ----
  syncPoseMode();
  if (readStorage(STORAGE.hidden) === '1') {
    hidden = true;
    petRoot.dataset.hidden = '';
    if (recall) recall.hidden = false;
  }
  applyPos();
  const storedSide = readStorage(STORAGE.side);
  if (storedSide === 'left' || storedSide === 'right') {
    tucked = storedSide;
    petRoot.dataset.tucked = storedSide;
    pose = '';
    setPose(`edge_${storedSide}`);
  } else {
    pose = '';
    setPose('idle');
  }
  for (const id of new Set([idlePose, residentPoseId(), ...geminiIdleFrames, 'edge_left', 'edge_right', 'edge_left_peek', 'edge_right_peek'])) {
    const image = new Image();
    image.src = urlOf(id);
  }
  if (searchRoot) {
    const syncSearch = () => setSearchActive(searchRoot.classList.contains('is-active'));
    new MutationObserver(syncSearch).observe(searchRoot, { attributes: true, attributeFilter: ['class'] });
    syncSearch();
  }
  if (!hidden) window.setTimeout(hello, 700);
  window.setInterval(idleTick, 20000);
  window.setInterval(() => {
    if (hidden || tucked || document.hidden || menuOpen || searchActive) return;
    // 常驻形象跨过时段 / 进入节日：待机时换到新的 greet_* 或 fest_* 立绘。
    if (poseMode === 'resident' && pose === 'idle' && residentPoseId() !== idleArt) {
      pose = '';
      setPose('idle');
    }
    if (pose !== 'idle' && pose !== 'tired') return;
    if (Date.now() - lastActive > SLEEP_AFTER) return;
    timeGreet();
  }, 60000);
}
