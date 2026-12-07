---
title: WebView 里视口单位到底量的是什么
description: 同一个 100vh 在浏览器和 WebView 里可能量出三个不同的盒子。梳理 initial / layout / visual viewport 的区别、svh/lvh/dvh 四个变体的规范定义、Android 108 与 iOS 27.3 的关键分水岭、viewport meta 被 WebSettings 关掉的后果，以及键盘、安全区、字号三个坑。附一台 WebView 103 + Chrome 157 真机的逐项实测数据。
pubDate: 2026-12-06T23:40:00+08:00
tags: [WebView, CSS, 移动端]
---

`height: 100vh` 写在浏览器里是一行代码，写在 WebView 里是一场取证。

同一个页面，同一台手机，同一个 `100vh`，在系统浏览器、Android WebView、iOS WKWebView 里量出来的高度可以差出键盘那么高。原因不在 CSS 写错了，而在「视口」这个词本身有好几个含义，而 WebView 比浏览器多了一层宿主控制。

## 一、先分清三个盒子

CSS 规范把视口拆成三个概念，`vh` 量的是其中第一个：

- **initial viewport**：UA 处理任何覆盖之前，窗口或显示区给出的视口。
- **layout viewport**：处理完 `<meta name="viewport">` 之后的视口，它决定 initial containing block。
- **visual viewport**：layout viewport 中当前真正可见的那部分，由缩放和平移决定。

CSS Values 4 的原文说得很直白：视口百分比长度相对于 initial containing block 的尺寸，而 initial containing block 又基于视口尺寸。换句话说，`1vh` 是「布局视口高度的 1%」，不是「屏幕高度的 1%」，也不是「当前可见高度的 1%」。

这三者在桌面浏览器里几乎重合，所以平时感觉不到。手机上用户一滚动、地址栏一收、键盘一弹，它们就分家了。WebView 把分家的程度放大：宿主 App 还能直接改 layout viewport 的宽度。

## 二、vh 有四个变体，不是一个

规范定义了四种视口尺寸，对应四套单位：

| 变体 | 前缀 | 量的盒子 | 稳定性 |
|---|---|---|---|
| large | `lv*`，`v*` 等同于它 | UA 界面全部收起时的视口 | 只随视口本身变化 |
| small | `sv*` | UA 界面全部展开时的视口 | 只随视口本身变化 |
| dynamic | `dv*` | 动态跟踪 UA 界面收放的视口 | 视口不变时也会变 |
| default | `v*` | 等同于 large | 同 large |

关键点是 `vh` 属于 **large**。规范原文：large viewport 是「假定所有动态展开/收起的 UA 界面都处于收起状态」的视口，这样内容保证能填满视口，代价是界面展开时内容可能被遮住。

`svh` 相反，按「界面全部展开」计算，内容保证不被遮挡，代价是界面收起后底部留空。

`dvh` 两者兼顾，但规范明确警告：dynamic 单位的尺寸在视口本身不变时也会变化，可能造成用户在滚动时内容持续重排，既干扰用户也消耗性能。规范还允许 UA 在动画期间按「完全收起」的尺寸计算，也就是说 `dvh` 的变化不保证平滑。

浏览器支持（MDN BCD）：

| 特性 | Chrome / Android WebView | Firefox | Safari / iOS WebView |
|---|---|---|---|
| `svh` `lvh` `dvh` `svi` `dvi` `vi` `vb` | 108 | 101 | 15.4 |
| `vh` `vw` | 20 / 4.4 | 19 | 6 |

caniuse 统计的全球覆盖率约 95.9%。2022 年底之后的 Android WebView 和 2022 年 3 月之后的 iOS WebView 都齐了，剩下的缺口主要是老旧设备和厂商定制内核。

## 三、WebView 与浏览器最大的差别：meta 可能不生效

Android WebView 有两个设置直接改写视口：

```java
// 是否识别 <meta name="viewport">。false 时布局宽度强制等于 WebView 控件宽度（CSS 像素）
webView.getSettings().setUseWideViewPort(true);

// 是否在内容宽度大于控件宽度时缩小以适配宽度。默认 false
webView.getSettings().setLoadWithOverviewMode(true);
```

`setUseWideViewPort(false)` 的语义是：忽略 meta，布局宽度恒等于控件宽度。反过来，`true` 且页面没有 meta 或 meta 没给 `width` 时，会退回一个「宽视口」，通常是 980px 量级。

这一点最实际的后果是：**你在 Chrome 里调好的媒体查询和 `vw`，在关掉 wide viewport 的 WebView 里可能整段不命中**。因为布局视口宽度被宿主定死了，不再跟设备宽度走。

`setUseWideViewPort` 的官方文档没有写明默认值，`setLoadWithOverviewMode` 明确写了默认 `false`。不要靠记忆猜，运行时读回来：

```java
boolean wide = webView.getSettings().getUseWideViewPort();
```

iOS 侧 WKWebView 没有等价的开关，`<meta name="viewport">` 正常生效。但要注意 MDN 的说明：`minimum-scale`、`maximum-scale`、`user-scalable` 三个值浏览器设置可以忽略，iOS 10+ 默认就忽略。这不是本文重点，知道「两个平台的视口初始化逻辑不一样」即可。

## 四、键盘：Android 108 是分水岭

软键盘是最常让 `vh` 失真的东西。它算不算「会展开收起的 UA 界面」，由 `<meta name="viewport">` 的 `interactive-widget` 决定：

```html
<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content" />
```

三个取值的规范定义：

- `resizes-visual`（默认）：键盘只缩小 visual viewport，不改 initial viewport。`vh` 不变，键盘盖在内容上。
- `resizes-content`：键盘缩小 initial viewport，visual viewport 随之缩小。`vh` 变小，页面重新布局。
- `overlays-content`：两者都不缩，等同把 `VirtualKeyboard.overlaysContent` 设为 `true`。

规范还规定 `VirtualKeyboard.overlaysContent` 优先级更高：一旦 JS 把它设为 `true`，`interactive-widget` 的取值被忽略；设回 `false` 后 meta 的取值重新生效。

Chrome 平台状态页对 Android 108 的说明是：Android 软键盘**默认改为缩小 visual viewport 而不是 initial containing block**，并新增 `interactive-widget` 让作者退回旧行为。要分清这话在浏览器和 WebView 里各指什么：

- **Chrome 浏览器（Android 108 之前）**：键盘弹出 → 布局视口变小 → `100vh` 跟着变矮。
- **Chrome 浏览器（Android 108 及之后）**：键盘弹出 → 布局视口不变 → `100vh` 不动，键盘遮挡下方内容。
- **WebView**：键盘会不会改布局视口，首先取决于宿主 `windowSoftInputMode`（见下一节）；实测 WebView 103 在 `adjustPan`/`adjustNothing` 下 `vh` 完全不变。`interactive-widget` 在 WebView 108 起才生效（见第十节实测）。

如果页面依赖「键盘弹出时底部按钮被推上去」，这个变化会直接让功能坏掉，必须显式写 `interactive-widget=resizes-content`。

`interactive-widget` 支持情况：

| 平台 | 起始版本 |
|---|---|
| Android WebView / Chrome Android | 108（2022-11-29） |
| Firefox Android | 133（2024-11-26） |
| iOS WebView / Safari | 27.3 |

iOS 27.3 之前的 WebView **没有任何办法**通过 meta 让键盘压缩布局视口。规范默认值 `resizes-visual` 意味着 `vh` 不动、键盘浮在内容上。要处理只能上 JS：监听 `visualViewport` 的 `resize`，用 `visualViewport.height` 和 `offsetTop` 自己算可用高度。Visual Viewport API 的支持是 Chrome 61、Safari / iOS 13、Firefox 91，比 `dvh` 还早。

## 五、原生层还会再插一手

Android 上，键盘对 WebView 控件本身的影响由 Activity 的 `windowSoftInputMode` 决定：

| 取值 | 行为 |
|---|---|
| `adjustResize` | 缩小窗口内容区，给软键盘让位 |
| `adjustPan` | 不缩窗口，整体平移内容 |
| `adjustNothing` | 既不缩也不平移 |
| `adjustUnspecified` | 系统在 resize 与 pan 之间自动选 |

这一点和 `interactive-widget` 是两个层级：`adjustResize` 缩小的是 WebView **控件**，控件一变，WebView 内部的 initial viewport 自然跟着变，`vh` 也就变。所以会出现「meta 写了 `resizes-visual`，但 `vh` 还是变了」的组合——因为宿主在更外层就动手了。

排查顺序应该是：先看原生 `windowSoftInputMode`，再看 `interactive-widget`，最后才怀疑 CSS。只看 CSS 永远查不出来。

## 六、刘海与安全区

`viewport-fit=cover` 让视口铺满整块屏幕（包括刘海和圆角区域），配合 `env(safe-area-inset-*)` 把内容挪回安全区：

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
```

```css
.bottom-bar {
  position: fixed;
  inset-inline: 0;
  bottom: 0;
  padding-bottom: max(12px, env(safe-area-inset-bottom));
}
```

支持情况：

| 特性 | Android WebView | iOS WebView | Firefox Android |
|---|---|---|---|
| `viewport-fit` | 135（2025-04-01） | 11 | 79 |
| `env(safe-area-inset-*)` | 69 | 11.3 | 65 |

注意 Android WebView 的 `viewport-fit` 来得非常晚，2025 年 4 月才支持。在此之前 Android 上 `viewport-fit=cover` 是空操作，`env(safe-area-inset-bottom)` 恒为 0（但 `env()` 本身从 69 就支持，所以不会解析失败，只是没有值）。

这意味着同一份 CSS 在两端的行为不对称：iOS 上安全区有效，老 Android WebView 上等于没写。`max(12px, env(...))` 这种写法正好兼容——没有安全区时退回固定值。

## 七、字号：文字会自己变大

移动端浏览器对「没有为小屏优化」的页面有一套文字放大算法。`text-size-adjust` 控制它：

```css
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
```

MDN 的描述是：当元素宽度占满屏幕时，算法会放大文字但**不修改布局**。不修改布局，意味着文字撑出容器是可能发生的，而 `vh` 算出来的盒子高度不会因此变大。

Android WebView 另有 `setTextZoom(int)`，以百分比缩放文字，默认 100；`setDefaultFontSize` 默认 16，`setMinimumFontSize` 默认 8。这些只作用于文字，不影响视口单位——所以「文字放大后溢出」和「`vh` 盒子不变」这两件事会同时出现。

`text-size-adjust` 支持：Android WebView 54、iOS 1。

如果页面已经是响应式布局，直接写 `text-size-adjust: 100%` 关掉放大，比事后调字号省事。

## 八、实用配方

**1. 安全满屏（默认选择）**

```css
.page { min-height: 100svh; }
```

用 `svh` 而不是 `vh`：键盘或地址栏出现时内容不会被遮住，代价是界面收起后底部可能留空。对正文类页面，留空比遮挡好。

**2. 严格填满可视区**

```css
.hero { height: 100dvh; }
```

只在「必须严丝合缝」的元素上用，且该元素内部不能有大面积重排。规范已经警告过 `dvh` 会在滚动中变化，全页面用它等于让整个文档跟着重排。

**3. 老内核回退**

```css
@supports not (height: 100svh) {
  .page { min-height: 100vh; }
}
```

**4. 键盘弹出时底部按钮跟着上移**

```html
<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content" />
```

```css
.composer {
  position: sticky;
  bottom: 0;
  padding-bottom: max(8px, env(safe-area-inset-bottom));
}
```

Android 108+ 靠 meta 让布局视口缩小；iOS 27.3 之前没有这个能力，需要 JS：

```js
const vv = window.visualViewport;
if (vv) {
  const sync = () => {
    document.documentElement.style.setProperty('--vvh', `${vv.height}px`);
  };
  vv.addEventListener('resize', sync);
  vv.addEventListener('scroll', sync);
  sync();
}
```

```css
.composer { bottom: calc(100svh - var(--vvh, 100svh)); }
```

注意 `visualViewport` 的 `resize` 在 iOS 上触发频繁，回调里只做样式变量赋值，不要读布局属性，避免强制同步重排。

## 九、怎么在 WebView 里实测

CSS 的坑不能靠猜。打开 `chrome://inspect` 连上 Android WebView 的远程调试，在 Console 里跑这段，一次性把三个盒子和四个变体都量出来：

```js
function probeHeight(value) {
  const el = document.createElement('div');
  el.style.cssText = `position:absolute;top:0;left:0;visibility:hidden;height:${value}`;
  document.documentElement.appendChild(el);
  const h = el.getBoundingClientRect().height;
  el.remove();
  return h;
}

({
  innerHeight: window.innerHeight,
  clientHeight: document.documentElement.clientHeight,
  visual: window.visualViewport && {
    height: window.visualViewport.height,
    offsetTop: window.visualViewport.offsetTop,
    scale: window.visualViewport.scale,
  },
  svh: probeHeight('100svh'),
  lvh: probeHeight('100lvh'),
  dvh: probeHeight('100dvh'),
  supports: {
    svh: CSS.supports('height', '100svh'),
    dvh: CSS.supports('height', '100dvh'),
    visualViewport: 'visualViewport' in window,
  },
});
```

在键盘弹出前后各跑一次，看哪个数字变了：

- `lvh` 不变、`visual.height` 变小 → 键盘按 `resizes-visual` 处理，`vh` 不会帮你。
- `lvh` 也变小 → 布局视口被压缩，可能来自 `adjustResize` 或 `interactive-widget=resizes-content`。
- `svh < lvh` → 该环境存在可收起的 UA 界面，`svh` 有意义。
- 三者相等 → 桌面或全屏环境，选哪个都一样。

iOS WebView 没有 `chrome://inspect`，用 Safari 的「开发」菜单连真机，或者直接在页面里把结果渲染出来。

## 十、真机实测记录

以上结论里，哪些是规范/文档推导，哪些是实测，分开列。测试机：vivo V2312A，Android 13（API 33），1080×2388 @480dpi，CSS 视口 360×796，dpr 3。系统 WebView **103.0.5060.129**，同机 Chrome **157.0.8103.14**。

页面用最小 WebView 宿主加载，`<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`，通过 JS 桥把 `innerHeight`、`documentElement.clientHeight`、`visualViewport.height` 和 `100vh`/`100svh`/`100lvh`/`100dvh` 的实测高度打到 logcat。

**WebView 103（低于 108），键盘压缩与否由 `windowSoftInputMode` 决定：**

| `windowSoftInputMode` | 键盘前 innerH | 键盘后 innerH | 键盘后 vvH | `vh` |
|---|---|---|---|---|
| `adjustResize` (16) | 764 | **480** | 480 | 764 → 480 |
| `adjustPan` (32) | 764 | 764 | **764** | 764 不变 |
| `adjustNothing` (48) | 764 | 764 | **764** | 764 不变 |

三点结论：

1. **WebView 103 完全忽略 `interactive-widget`。** `resizes-visual`、`resizes-content`、`overlays-content` 三个变体与不写该键的结果逐项相同，键盘弹出后一律是 `inner=360x480`。版本门槛是真的。
2. **「键盘压缩布局视口」不是 WebView 的默认行为，是宿主 `adjustResize` 的结果。** 换成 `adjustPan`/`adjustNothing`，`innerHeight` 和 `vh` 都不动。
3. **`adjustPan` 下 `visualViewport.height` 也不缩。** 键盘已经盖住下半屏，`vvH` 仍是 764。这意味着用 `visualViewport` 兜底的 JS 方案在 `adjustPan` 下同样失效——它只能反映 UA 报告的视口，不知道键盘实际在哪。

其他实测：

| 项 | WebView 103 | Chrome 157（同机） |
|---|---|---|
| `svh` / `lvh` / `dvh` | 不支持，三者算出来全是 0 | `svh=708`、`lvh=764`、`dvh=708` |
| `vh` | 764 | 764（等于 `lvh`） |
| `viewport-fit=cover` 下 `env(safe-area-inset-top/bottom)` | 0 / 0 | 0 / 0 |
| 默认键盘行为 | 布局视口随窗口缩（`adjustResize`） | 只缩 visual viewport：`vvH` 708 → 423.7，`innerH`/`vh`/`svh`/`dvh` 全不动 |
| `interactive-widget=resizes-content` + 键盘 | 无变化（不支持该键） | `innerH` 708 → 423，`vh` 764 → 479.7，`svh`/`dvh` 708 → 423.7 |
| `interactive-widget=overlays-content` + 键盘 | 无变化（不支持该键） | 全部不变，键盘浮在内容上 |
| `useWideViewPort` | `false` 时 meta 被忽略，`innerW=360`；`true` 且 meta `width=980, initial-scale=0.36` 时 `inner=1000x2122`，`scale=0.36` | 不适用 |

关于 Chrome 的 `vh`：同机 Chrome 里 `vh=764`，而页面实际可见高度是 708。差的 56 CSS px 就是地址栏。`svh` 量的才是 708。这正好印证第二节：`vh` 属于 large viewport。

两处**未验证**：

- **Android WebView 108+ 的键盘行为**没有实机可测（这台机器停留在 103）。「108 起默认改为 `resizes-visual`」来自 Chrome Platform Status 的描述，不是实测。
- **iOS 全系列**没有可用的 Mac + 真机链路，全部结论来自规范与 BCD。

## 十一、速查

| 问题 | 结论 |
|---|---|
| `vh` 量的是什么 | 布局视口（large viewport）高度，不是屏幕、不是可见区 |
| 想不被键盘遮住 | `svh` |
| 想严格填满 | `dvh`，接受重排 |
| 想让键盘压缩布局 | `interactive-widget=resizes-content`，Android WebView 108+ / iOS 27.3+ |
| WebView 里 `vh` 变了 | 先查宿主 `windowSoftInputMode`：`adjustResize` 才会缩布局视口 |
| meta 不生效 | 查 `setUseWideViewPort` 与 `setLoadWithOverviewMode` |
| 键盘仍改变 `vh` | 查原生 `windowSoftInputMode` |
| 刘海遮挡 | `viewport-fit=cover` + `env(safe-area-inset-*)`，Android 需 135+ |
| 文字莫名变大 | `text-size-adjust: 100%`，或宿主 `setTextZoom` |

一句话：**`vh` 从来不是屏幕高度，在 WebView 里它甚至不一定是你能看见的高度。** 选单位之前先确定要哪个盒子，比记住哪个单位「更好用」更可靠。
