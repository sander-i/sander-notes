/**
 * 文档坐标与「回到顶部」落点。
 * 文章页的目录是 sticky，滚动后 getBoundingClientRect 会跟着视口走，
 * 这里用父容器位置 + 目录 margin-top 还原它未吸顶时的文档位置。
 */
const documentTop = (el: HTMLElement) => {
  let top = 0;
  let node: HTMLElement | null = el;
  while (node) {
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return top;
};

export const backToTopTarget = () => {
  const header = document.querySelector<HTMLElement>('.site-header');
  const toc = document.querySelector<HTMLElement>('[data-toc]');
  const headerH = header ? header.offsetHeight + 1 : 77;
  if (!toc) return headerH;

  const style = getComputedStyle(toc);
  const stickyTop = parseFloat(style.top) || 0;
  const marginTop = parseFloat(style.marginTop) || 0;
  const parent = toc.parentElement;
  const layoutTop = parent ? documentTop(parent) : 0;
  const threshold = layoutTop + marginTop - stickyTop;
  // 落点正好等于目录开始吸顶的滚动位置：此时标题顶边与吸顶后的目录顶边同为 top 值，
  // 再往上滚两者一起下移、不再出现「目录停住 / 标题还在走」的错位抖动。
  return Math.max(headerH, Math.round(threshold));
};
