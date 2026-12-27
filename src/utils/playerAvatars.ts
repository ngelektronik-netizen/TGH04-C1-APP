/**
 * Generates an SVG Data-URL avatar for a football player with the official
 * TG Hilgen 04 red/white jersey, squad number, and athletic portrait styling.
 */
export function getPlayerAvatarUrl(firstName: string, number: number, position?: string): string {
  const bgGradients: Record<string, [string, string]> = {
    Torwart: ['#d97706', '#b45309'], // Amber / Gold for GK
    Abwehr: ['#1e40af', '#1e3a8a'],  // Blue
    Mittelfeld: ['#047857', '#065f46'], // Emerald
    Sturm: ['#b91c1c', '#991b1b'],   // Red
  };

  const [c1, c2] = bgGradients[position || 'Mittelfeld'] || ['#b91c1c', '#7f1d1d'];

  // Choose a subtle skin tone based on name hash for natural variety
  const skinTones = ['#f5d0b0', '#e8b98f', '#d49b6e', '#f8d9be', '#c68652'];
  const hairColors = ['#292524', '#451a03', '#78350f', '#1c1917', '#3f2e1e'];
  
  let hash = 0;
  for (let i = 0; i < firstName.length; i++) {
    hash = firstName.charCodeAt(i) + ((hash << 5) - hash);
  }
  const skin = skinTones[Math.abs(hash) % skinTones.length];
  const hair = hairColors[Math.abs(hash) % hairColors.length];

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c1}" />
        <stop offset="100%" stop-color="${c2}" />
      </linearGradient>
      <linearGradient id="jersey" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#E30613" />
        <stop offset="100%" stop-color="#990000" />
      </linearGradient>
    </defs>
    <!-- Background circle -->
    <rect width="160" height="160" rx="36" fill="url(#bg)" />
    
    <!-- Stadium floodlight / soccer field background effect -->
    <circle cx="80" cy="40" r="60" fill="white" opacity="0.12" />
    <path d="M0,130 Q80,110 160,130 L160,160 L0,160 Z" fill="#0f172a" opacity="0.3" />

    <!-- Jersey Shoulders / Torso -->
    <path d="M30,160 C32,120 48,110 80,110 C112,110 128,120 130,160 Z" fill="url(#jersey)" />
    <!-- White Jersey Collar -->
    <path d="M68,110 C68,124 92,124 92,110 Z" fill="#ffffff" />
    <path d="M72,110 C72,120 88,120 88,110 Z" fill="${skin}" />

    <!-- Squad number badge on chest -->
    <rect x="70" y="128" width="20" height="16" rx="4" fill="#ffffff" opacity="0.9" />
    <text x="80" y="140" font-family="monospace, sans-serif" font-weight="900" font-size="11" fill="#E30613" text-anchor="middle">#${number}</text>

    <!-- Head / Neck -->
    <rect x="74" y="94" width="12" height="18" rx="4" fill="${skin}" />
    <ellipse cx="80" cy="70" rx="24" ry="28" fill="${skin}" />

    <!-- Hair -->
    <path d="M56,66 C56,44 64,38 80,38 C96,38 104,44 104,66 C98,54 90,50 80,50 C70,50 62,54 56,66 Z" fill="${hair}" />

    <!-- Facial details -->
    <circle cx="71" cy="68" r="2.5" fill="#1e293b" />
    <circle cx="89" cy="68" r="2.5" fill="#1e293b" />
    <path d="M75,79 Q80,83 85,79" stroke="#945839" stroke-width="2" stroke-linecap="round" fill="none" />
    
    <!-- TG Hilgen Emblem Accent -->
    <rect x="42" y="124" width="10" height="10" rx="2" fill="#ffffff" opacity="0.85" />
    <text x="47" y="132" font-family="sans-serif" font-weight="900" font-size="7" fill="#E30613" text-anchor="middle">TGH</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
