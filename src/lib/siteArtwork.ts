export interface SitePresetImage {
  key: string;
  label: string;
  format: string;
  dataUrl: string;
}

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function generateSiteIllustration(
  format: string,
  title: string,
  location: string,
  dimensions: string,
  accent: string = '#7c3aed',
  bgDark: string = '#1e1b4b',
): string {
  const safeTitle = title.replace(/[<>&"]/g, '').slice(0, 32);
  const safeLoc = location.replace(/[<>&"]/g, '').slice(0, 30);
  const safeDim = dimensions.replace(/[<>&"]/g, '').slice(0, 20);
  const safeFormat = format.replace(/[<>&"]/g, '').slice(0, 20).toUpperCase();

  let structureSvg = '';
  const f = format.toLowerCase();

  if (f.includes('unipole')) {
    structureSvg = `
      <rect x="292" y="148" width="16" height="150" rx="2" fill="#475569"/>
      <rect x="275" y="290" width="50" height="14" rx="3" fill="#334155"/>
      <rect x="130" y="64" width="340" height="92" rx="6" fill="#f8fafc" stroke="${accent}" stroke-width="5"/>
      <rect x="142" y="76" width="316" height="68" rx="3" fill="${accent}" fill-opacity="0.14"/>
      <text x="300" y="106" font-family="Inter,Segoe UI,sans-serif" font-size="16" font-weight="700" fill="#0f172a" text-anchor="middle">${safeTitle}</text>
      <text x="300" y="128" font-family="Inter,Segoe UI,sans-serif" font-size="12" fill="#475569" text-anchor="middle">${safeDim} • ${safeFormat}</text>
    `;
  } else if (f.includes('led') || f.includes('digital')) {
    structureSvg = `
      <rect x="145" y="60" width="310" height="156" rx="10" fill="#0f172a" stroke="${accent}" stroke-width="5"/>
      <rect x="160" y="74" width="280" height="128" rx="5" fill="url(#ledGrad)"/>
      <circle cx="205" cy="116" r="24" fill="#c4b5fd" fill-opacity="0.25"/>
      <circle cx="405" cy="162" r="32" fill="#a78bfa" fill-opacity="0.22"/>
      <text x="300" y="130" font-family="Inter,Segoe UI,sans-serif" font-size="17" font-weight="800" fill="#ffffff" text-anchor="middle">${safeTitle}</text>
      <text x="300" y="156" font-family="Inter,Segoe UI,sans-serif" font-size="12" font-weight="600" fill="#ddd6fe" text-anchor="middle">DIGITAL DISPLAY • ${safeDim}</text>
      <rect x="285" y="216" width="30" height="82" fill="#334155"/>
    `;
  } else if (f.includes('bus') || f.includes('shelter')) {
    structureSvg = `
      <rect x="105" y="120" width="390" height="18" rx="4" fill="#334155"/>
      <rect x="120" y="138" width="10" height="150" fill="#475569"/>
      <rect x="470" y="138" width="10" height="150" fill="#475569"/>
      <rect x="150" y="156" width="130" height="106" rx="4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
      <rect x="300" y="150" width="150" height="120" rx="5" fill="#f8fafc" stroke="${accent}" stroke-width="5"/>
      <rect x="310" y="160" width="130" height="100" rx="3" fill="${accent}" fill-opacity="0.16"/>
      <text x="375" y="205" font-family="Inter,Segoe UI,sans-serif" font-size="13" font-weight="700" fill="#0f172a" text-anchor="middle">${safeTitle.slice(0, 18)}</text>
      <text x="375" y="226" font-family="Inter,Segoe UI,sans-serif" font-size="11" fill="#475569" text-anchor="middle">${safeDim}</text>
      <rect x="165" y="246" width="100" height="10" rx="3" fill="#64748b"/>
    `;
  } else if (f.includes('pillar') || f.includes('metro')) {
    structureSvg = `
      <rect x="40" y="60" width="520" height="36" fill="#334155"/>
      <rect x="242" y="96" width="116" height="202" fill="#475569"/>
      <rect x="252" y="114" width="96" height="158" rx="4" fill="#f8fafc" stroke="${accent}" stroke-width="5"/>
      <rect x="260" y="122" width="80" height="142" rx="2" fill="${accent}" fill-opacity="0.16"/>
      <text x="300" y="188" font-family="Inter,Segoe UI,sans-serif" font-size="11" font-weight="700" fill="#0f172a" text-anchor="middle">${safeFormat}</text>
      <text x="300" y="206" font-family="Inter,Segoe UI,sans-serif" font-size="10" fill="#475569" text-anchor="middle">${safeDim}</text>
    `;
  } else {
    structureSvg = `
      <rect x="148" y="184" width="12" height="114" fill="#334155"/>
      <rect x="440" y="184" width="12" height="114" fill="#334155"/>
      <line x1="154" y1="220" x2="215" y2="184" stroke="#475569" stroke-width="5"/>
      <line x1="446" y1="220" x2="385" y2="184" stroke="#475569" stroke-width="5"/>
      <rect x="92" y="54" width="416" height="134" rx="6" fill="#f8fafc" stroke="${accent}" stroke-width="6"/>
      <rect x="108" y="70" width="384" height="102" rx="3" fill="${accent}" fill-opacity="0.14"/>
      <rect x="108" y="70" width="384" height="8" fill="${accent}"/>
      <text x="300" y="116" font-family="Inter,Segoe UI,sans-serif" font-size="19" font-weight="800" fill="#0f172a" text-anchor="middle">${safeTitle}</text>
      <text x="300" y="142" font-family="Inter,Segoe UI,sans-serif" font-size="13" font-weight="600" fill="#475569" text-anchor="middle">${safeFormat} • ${safeDim}</text>
    `;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 340" width="600" height="340">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${bgDark}"/>
        <stop offset="100%" stop-color="#334155"/>
      </linearGradient>
      <linearGradient id="ledGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#5b21b6"/>
        <stop offset="55%" stop-color="${accent}"/>
        <stop offset="100%" stop-color="#312e81"/>
      </linearGradient>
    </defs>
    <rect width="600" height="340" fill="url(#sky)"/>
    <path d="M0 246 L90 218 L170 242 L255 208 L345 236 L435 202 L530 230 L600 212 L600 340 L0 340 Z" fill="#1e293b" opacity="0.65"/>
    <rect y="286" width="600" height="54" fill="#0f172a"/>
    <line x1="0" y1="312" x2="600" y2="312" stroke="#475569" stroke-width="2" stroke-dasharray="18 16"/>
    ${structureSvg}
    <rect x="18" y="16" width="166" height="26" rx="13" fill="#0f172a" fill-opacity="0.72"/>
    <text x="32" y="33" font-family="Inter,Segoe UI,sans-serif" font-size="11" font-weight="600" fill="#e2e8f0">DEMO SITE MOCKUP</text>
    <rect x="18" y="300" width="230" height="24" rx="4" fill="#0f172a" fill-opacity="0.8"/>
    <text x="28" y="316" font-family="Inter,Segoe UI,sans-serif" font-size="11" font-weight="600" fill="#c4b5fd">${safeLoc}</text>
  </svg>`;

  return svgToDataUrl(svg);
}

export function generateCreativePreview(
  campaignName: string,
  version: string,
  dimensions: string,
  color: string = '#6d28d9',
): string {
  const safeCampaign = campaignName.replace(/[<>&"]/g, '').slice(0, 34);
  const safeVersion = version.replace(/[<>&"]/g, '').slice(0, 12);
  const safeDim = dimensions.replace(/[<>&"]/g, '').slice(0, 22);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 300" width="640" height="300">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${color}"/>
        <stop offset="100%" stop-color="#1e293b"/>
      </linearGradient>
    </defs>
    <rect width="640" height="300" rx="8" fill="url(#bg)"/>
    <circle cx="540" cy="70" r="95" fill="#ffffff" fill-opacity="0.08"/>
    <circle cx="80" cy="250" r="110" fill="#c4b5fd" fill-opacity="0.1"/>
    <rect x="28" y="28" width="118" height="28" rx="14" fill="#ffffff" fill-opacity="0.2"/>
    <text x="87" y="46" font-family="Inter,Segoe UI,sans-serif" font-size="12" font-weight="700" fill="#ffffff" text-anchor="middle">CREATIVE ${safeVersion}</text>
    <text x="28" y="138" font-family="Inter,Segoe UI,sans-serif" font-size="28" font-weight="800" fill="#ffffff">${safeCampaign}</text>
    <text x="28" y="172" font-family="Inter,Segoe UI,sans-serif" font-size="15" fill="#e2e8f0">Local artwork metadata preview — ${safeDim}</text>
    <line x1="28" y1="224" x2="612" y2="224" stroke="#ffffff" stroke-opacity="0.25" stroke-width="1.5"/>
    <text x="28" y="256" font-family="Inter,Segoe UI,sans-serif" font-size="12" font-weight="600" fill="#ddd6fe">LEO AdSpace • Demo Artwork Proof Sheet (Not sent externally)</text>
  </svg>`;

  return svgToDataUrl(svg);
}
