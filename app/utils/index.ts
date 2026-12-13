// utils.ts
const icons: { [key: string]: string } = {
  loading: `<symbol id="loading" viewBox="0 0 36 48" preserveAspectRatio="xMidYMax meet">
  <path d="M33.0602943,37.6879559 L36,40.3063725 C31.2105815,45.1803538 24.5291493,48 17.3784763,48 C15.3387443,48 13.3288123,47.7715607 11.3789108,47.3236638 C7.24688772,46.3745285 3.45022796,44.453703 0.311652028,41.7595403 L0,41.4875536 L2.74455499,38.6836989 C5.43841995,41.0738658 8.7311094,42.7728126 12.3230704,43.5978944 C13.9643735,43.9749056 15.6573967,44.1673265 17.3784763,44.1673265 C23.2916957,44.1673265 28.8160222,41.8822051 32.8344518,37.9143449 L33.0602943,37.6879559 Z M17.3784763,5.04122098e-16 C24.5291493,-3.71582782e-16 31.2105815,2.81964619 36,7.69362748 L36,7.69362748 L33.0602943,10.3120441 L32.8344518,10.0856551 C28.8160222,6.11779486 23.2916957,3.83267348 17.3784763,3.83267348 C15.6573967,3.83267348 13.9643735,4.02509442 12.3230704,4.40210556 C8.7311094,5.22718736 5.43841995,6.9261342 2.74455499,9.3163011 L2.74455499,9.3163011 L0,6.51244644 L0.311652028,6.24045973 C3.45022796,3.54629701 7.24688772,1.62547153 11.3789108,0.676336198 C13.3288123,0.228439282 15.3387443,7.53917226e-16 17.3784763,5.04122098e-16 Z" id="path-loading"><animateTransform attributeType="xml" attributeName="transform" type="rotate" from="0 18 24" to="360 18 24" dur="1s" repeatCount="indefinite"></animateTransform></path>
</symbol>`,
  error: `<symbol id="error" viewBox="0 0 48 38" preserveAspectRatio="xMidYMax meet">
  <defs><path d="M29.6461361,6 L43.2616056,7.9092609 C46.269056,8.33261837 48.3655052,11.1115674 47.9467459,14.11966 L47.9467459,14.11966 L44.5522177,38.5973347 C44.5452516,38.6626129 44.5332158,38.7272499 44.5162191,38.7906603 L44.5162191,38.7906603 L44.4731468,39.0130509 C43.8728309,41.8061954 41.2090864,43.6828256 38.3551305,43.2784744 L38.3551305,43.2784744 L23.1757597,41.14523 L21.2598374,40.8785744 L24.3397115,38.5400024 L28.8008595,35.1521443 L31.9007296,32.7975746 L28.2528807,27.9404476 L30.7194442,26.0738593 L30.7194442,26.0738593 C32.195159,24.9617369 34.2917815,25.25632 35.4032495,26.7311667 L35.4032495,26.7311667 L42.1802969,35.6987796 L45.2268395,13.7343454 C45.4320826,12.2308311 44.3861712,10.8432249 42.8842693,10.6264741 L42.8842693,10.6264741 L26.5569297,8.33723603 L29.6461361,6 Z M19.3892655,6.73723552 L16.7347082,9.55711875 L5.42184857,9.86377261 C3.90868779,9.91738133 2.72003127,11.1779526 2.75529181,12.6916524 L2.75529181,12.6916524 L3.09127793,25.2538215 L9.48302888,18.507429 C9.73035926,18.2416817 10.0217452,18.020663 10.344326,17.8541216 L10.344326,17.8541216 L25.6770193,32.4815159 L26.0076803,32.8014925 L19.4932625,39.7171905 L16.8387053,42.5370737 L16.1720673,42.5557396 L6.30580394,42.8223952 L6.30580394,42.8223952 C3.26780138,42.9024086 0.74455993,40.5086671 0.664691987,37.4759614 L0.664691987,37.4759614 L0.412702458,28.0710241 L0.00205274387,12.7663141 C-0.0800688555,9.73103983 2.31199459,7.20292499 5.34717515,7.11721994 L5.34717515,7.11721994 L19.3892655,6.73723552 Z M34.6873008,13.7863126 C36.9633534,13.7848417 38.8096542,15.6287575 38.8111277,17.9048101 C38.8125987,20.1808628 36.9686829,22.0271636 34.6926302,22.0286363 L34.6926302,22.0286363 L34.486968,22.0236619 C32.3057261,21.9172022 30.5695667,20.1153628 30.5688041,17.9075633 L30.5688041,17.9075633 L30.5738433,17.7018781 C30.6809267,15.5223546 32.4812285,13.7877409 34.6873008,13.7863126 Z" id="path-1"></path></defs>
  <g stroke="none" stroke-width="1" fill="none" fill-rule="evenodd">
    <g transform="translate(-76.000000, -68.000000)">
      <g transform="translate(72.000000, 62.000000)">
        <g transform="translate(4.000000, 0.000000)">
          <mask id="mask-2" fill="white"><use xlink:href="#path-1"></use></mask>
          <use fill="#D2D3D3" fill-rule="nonzero" transform="translate(24.000000, 24.666612) scale(-1, 1) translate(-24.000000, -24.666612) " xlink:href="#path-1"></use>
          <rect fill="#C3C4C7" mask="url(#mask-2)" transform="translate(24.000000, 24.000000) scale(-1, 1) translate(-24.000000, -24.000000) " x="-1.70530257e-13" y="0" width="48" height="48"></rect>
        </g>
      </g>
    </g>
  </g>
</symbol>`,
};

// 默认图标 SVG
const defaultIcon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2'%3E%3Crect x='3' y='3' width='18' height='18' rx='2'/%3E%3Ccircle cx='12' cy='12' r='3'/%3E%3C/svg%3E"

// 1×1 透明像素，用作图片占位。
// 卡片数量可达数百：占位图会被内联进每张卡片的 HTML，之前用的「加载中」文字 SVG 每张 2.3 KB，
// 240 站点就多出 543 KB。这里换成 68 字节的透明像素，视觉上由 .site-icon 的 CSS 背景兜底。
export const transparentPixel =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

export const getDataUrlTextSvg = (text: string, color = 'rgb(190,190,190)', fontSize = 12, icon?: string) => {
  // const isServer = typeof window === 'undefined';
  // const iconSymbol = icon ? icons[icon] ?? (!isServer ? document.querySelector(`symbol#${icon}`)?.outerHTML : null) : null;
  const iconSymbol = icon ? icons[icon] : null;
  icon = iconSymbol ? icon : undefined;
  const textWidth = text.replace(/[^\x00-\xFF]/g, 'aa').length * (fontSize / 2);
  let width = textWidth + fontSize * 2;
  let height = text && text.length ? fontSize * 2 : 0;
  const iconSize = icon ? Math.max(fontSize * 2, width / 4) : 0;
  
  width = Math.max(width, iconSize);
  height += iconSize;
  height += fontSize * 2;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}">
  ${iconSymbol || ''}
  ${icon ? `<use xlink:href="#${icon}" x="0" y="${fontSize}" width="${width}" height="${iconSize}" fill="${color}" />` : ''}
  ${text && text.length ? `<text x="${width / 2}" y="${fontSize + iconSize + (height - iconSize - fontSize * 2) / 2}" font-size="${fontSize}" fill="${color}" style="dominant-baseline:middle;text-anchor:middle;" textLength="${textWidth}" lengthAdjust="spacing">${text}</text>` : ''}
</svg>`;
  return `data:image/svg+xml;charset=utf8,` + encodeURIComponent(svg);
};

export const generateLetterIcon =  (name: string, currentTheme: 'light' | 'dark'): string => {
  if (!name) return defaultIcon

  // 获取第一个字符（支持中文和英文）
  const firstChar = name.trim().charAt(0).toUpperCase()

  // 如果没有有效字符，返回默认图标
  if (!firstChar) return defaultIcon

  // 生成渐变色背景（基于字符的Unicode值）
  const charCode = firstChar.charCodeAt(0)
  const hue1 = (charCode * 137.508) % 360 // 黄金角度
  const hue2 = (hue1 + 60) % 360

  // 根据主题调整饱和度和亮度
  const isDark = currentTheme === 'dark'
  const saturation = isDark ? 65 : 70  // 暗色主题稍微降低饱和度
  const lightness1 = isDark ? 45 : 60  // 暗色主题更暗
  const lightness2 = isDark ? 35 : 50  // 暗色主题更暗

  // 创建 SVG data URI
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:hsl(${hue1}, ${saturation}%, ${lightness1}%)" />
          <stop offset="100%" style="stop-color:hsl(${hue2}, ${saturation}%, ${lightness2}%)" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="20" fill="url(#grad)" />
      <text 
        x="50" 
        y="50" 
        text-anchor="middle" 
        dominant-baseline="central" 
        font-size="50" 
        font-weight="bold" 
        fill="white"
        font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      >${firstChar}</text>
    </svg>
  `.trim()

  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
