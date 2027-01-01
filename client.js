/* ==========================================================================
   Jay Govardhan Road Lines by Amit — front-end demo
   Pure HTML / CSS / JavaScript. No libraries, no backend, no build step.
   ========================================================================== */
(() => {
  'use strict';

  const STORAGE_KEY = 'jgrl_state_v2';
  const SESSION_KEY = 'jgrl_session_v1';
  const DEMO_OTP = '123456';
  const MAX_TRUCK_PHOTOS = 4;
  const MAX_IMAGE_EDGE = 1280;
  const BODY_TYPES = ['Open Body', 'Container', 'Flatbed Trailer', 'Tanker', 'Refrigerated'];
  const WHEELS = ['6-wheeler', '10-wheeler', '12-wheeler', '14-wheeler', '16-wheeler', '18-wheeler', '22-wheeler'];
  const FEATURES = ['GPS tracking', 'FASTag', 'Driver included', 'Helper included'];
  const SAMPLE_PHOTOS = ['assets/truck-leyland.jpg', 'assets/truck-container.jpg', 'assets/truck-flatbed.jpg', 'assets/truck-highway.jpg', 'assets/truck-tanker.jpg', 'assets/truck-refrigerated.jpg'];

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const uid = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const nowISO = () => new Date().toISOString();
  const pad2 = (n) => String(n).padStart(2, '0');
  const digitsOnly = (value) => String(value ?? '').replace(/\D/g, '');
  const norm = (value) => String(value ?? '').trim().toLowerCase();

  /* ---------- Dates & formatting ---------- */
  const isoDate = (value = Date.now()) => {
    const d = new Date(value);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };
  const todayISO = () => isoDate();
  const daysFromNow = (days) => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return isoDate(d.getTime());
  };
  const fmtDate = (value) => {
    if (!value) return '—';
    const d = new Date(typeof value === 'string' && value.length === 10 ? `${value}T12:00:00` : value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  const fmtShortDate = (value) => {
    if (!value) return '—';
    const d = new Date(typeof value === 'string' && value.length === 10 ? `${value}T12:00:00` : value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  };
  const fmtDateTime = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return `${fmtDate(value)}, ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
  };
  const timeAgo = (value) => {
    const t = new Date(value).getTime();
    if (Number.isNaN(t)) return '';
    const sec = Math.max(1, Math.floor((Date.now() - t) / 1000));
    if (sec < 60) return 'just now';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const day = Math.floor(hr / 24);
    if (day < 7) return `${day}d ago`;
    return fmtDate(value);
  };
  const fmtMoney = (value) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;
  const compactMoney = (value) => {
    const n = Number(value) || 0;
    if (n >= 10000000) return `₹${(n / 10000000).toFixed(n % 10000000 ? 1 : 0)} Cr`;
    if (n >= 100000) return `₹${(n / 100000).toFixed(n % 100000 ? 1 : 0)} L`;
    return fmtMoney(n);
  };
  const fmtAadhaar = (value) => digitsOnly(value).slice(0, 12).replace(/(\d{4})(?=\d)/g, '$1 ');
  const maskAadhaar = (value) => {
    const d = digitsOnly(value);
    return d.length === 12 ? `•••• •••• ${d.slice(8)}` : '—';
  };
  const fmtMobile = (value) => (value ? `+91 ${value}` : '—');
  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  };
  const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';
  const roleLabel = (role) => ({ transporter: 'Transporter', customer: 'Customer', admin: 'Org Admin', driver: 'Driver' }[role] || role);
  const workspaceLabel = (role) => ({ transporter: 'Transporter workspace', customer: 'Customer workspace', admin: 'Operations Control Center', driver: 'Driver Portal' }[role] || 'Workspace');
  const shortName = (user) => String(user?.name || '').trim().split(/\s+/)[0] || 'there';
  const bookingRef = (bid) => `JGRL-${String(bid.id).replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase()}`;
  const plural = (n, word, many) => `${n} ${n === 1 ? word : (many || `${word}s`)}`;

  /* ---------- Icons (inline, monochrome) ---------- */
  const ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    truck: '<path d="M2 6.5A1.5 1.5 0 0 1 3.5 5H14v10H2z"/><path d="M14 8.5h4l3.5 3.8V15H14z"/><circle cx="6.5" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M8.5 17H15"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    gavel: '<path d="m14.5 12.5-8 8a2.12 2.12 0 1 1-3-3l8-8"/><path d="m16 16 6-6"/><path d="m8 8 6-6"/><path d="m9 7 8 8"/><path d="m21 11-8-8"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    idcard: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M6 15.2c.6-1.2 3.4-1.2 4 0"/><path d="M14 10h5M14 14h3"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    building: '<rect x="2.5" y="7" width="19" height="13.5" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><path d="M2.5 13h19"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    arrowUpRight: '<path d="M7 17 17 7M8 7h9v9"/>',
    chevronRight: '<path d="m9 6 6 6-6 6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 6.5"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.2 12.4 2.6 2.6 5-5.4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v3"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    mail: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m2 7 10 6L22 7"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    star: '<path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    sparkle: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="m19 16 .7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7z"/>',
    wallet: '<path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7H5"/><path d="M16 14h.01"/>',
    route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h6a4 4 0 0 0 0-8h-4a4 4 0 0 1 0-8h6"/>',
    gps: '<circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14"/>',
    fileText: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8M16 17H8M10 9H8"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    helpCircle: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
    barChart: '<path d="M18 20V10M12 20V4M6 20v-6"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/>',
    whatsapp: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/><path d="M9.5 9.2c.2-.4.4-.4.6-.4h.5c.2 0 .4.1.5.4l.6 1.5c.1.2 0 .4-.1.6l-.4.5c-.1.1-.2.3-.1.5a6.1 6.1 0 0 0 2.6 2.6c.2.1.4 0 .5-.1l.5-.4c.2-.1.4-.2.6-.1l1.5.6c.3.1.4.3.4.5v.5c0 .2 0 .4-.4.6a2.3 2.3 0 0 1-1.9.4 7.7 7.7 0 0 1-5.4-5.4 2.3 2.3 0 0 1 .4-1.9z"/>'
  };
  function icon(name, size = 18, cls = '') {
    const body = ICONS[name];
    if (!body) return '';
    return `<svg${cls ? ` class="${cls}"` : ''} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  /* ---------- Tag / avatar helpers ---------- */
  function avatarHTML(name, size = '', tone = 0) {
    const toneCls = ['', ' avatar--outline', ' avatar--gray'][tone % 3] || '';
    return `<span class="avatar${size ? ` avatar--${size}` : ''}${toneCls}" aria-hidden="true">${esc(initials(name))}</span>`;
  }
  function toneFor(id) {
    let h = 0;
    for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) % 997;
    return h % 3;
  }
  function tagHTML(text, { variant = '', iconName = '', dot = false, title = '' } = {}) {
    return `<span class="tag${variant ? ` tag--${variant}` : ''}"${title ? ` title="${esc(title)}"` : ''}>${iconName ? icon(iconName, 11) : (dot ? '<i class="tag-dot"></i>' : '')}${esc(text)}</span>`;
  }

  /* ---------- Demo Aadhaar placeholder ---------- */
  function demoAadhaar(name, number, address) {
    const ini = initials(name);
    const safe = (v) => String(v).replace(/[<>&]/g, '');
    const addr = String(address || '').split(',').map((s) => s.trim()).filter(Boolean);
    const line1 = safe(addr.slice(0, 2).join(', '));
    const line2 = safe(addr.slice(2).join(', '));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="460" viewBox="0 0 760 460">
      <rect width="760" height="460" fill="#f3f3f3"/>
      <rect x="16" y="16" width="728" height="428" rx="18" fill="#ffffff" stroke="#111111" stroke-width="2"/>
      <rect x="16" y="16" width="728" height="78" rx="18" fill="#0a0a0a"/>
      <rect x="16" y="74" width="728" height="20" fill="#0a0a0a"/>
      <text x="46" y="52" font-family="Inter, sans-serif" font-size="16" font-weight="600" letter-spacing="4" fill="#ffffff">DEMO AADHAAR</text>
      <text x="46" y="75" font-family="Inter, sans-serif" font-size="11" font-weight="400" letter-spacing="2" fill="#a8a8a8">SAMPLE DOCUMENT · NOT A GOVERNMENT ID</text>
      <rect x="46" y="126" width="154" height="184" rx="10" fill="#e9e9e9" stroke="#bcbcbc" stroke-width="1.5"/>
      <text x="123" y="224" text-anchor="middle" font-family="Inter, sans-serif" font-size="54" font-weight="400" font-style="italic" fill="#555555">${esc(ini)}</text>
      <text x="238" y="158" font-family="Inter, sans-serif" font-size="12" font-weight="400" letter-spacing="2" fill="#777777">NAME</text>
      <text x="238" y="186" font-family="Inter, sans-serif" font-size="26" font-weight="500" fill="#0a0a0a">${esc(safe(name))}</text>
      <text x="238" y="236" font-family="Inter, sans-serif" font-size="12" font-weight="400" letter-spacing="2" fill="#777777">AADHAAR NUMBER</text>
      <text x="238" y="266" font-family="Inter, sans-serif" font-size="28" font-weight="500" letter-spacing="2" fill="#0a0a0a">${esc(fmtAadhaar(number))}</text>
      <text x="46" y="352" font-family="Inter, sans-serif" font-size="12" font-weight="400" letter-spacing="2" fill="#777777">ADDRESS</text>
      <text x="46" y="378" font-family="Inter, sans-serif" font-size="17" font-weight="400" fill="#1b1b1b">${esc(line1)}</text>
      <text x="46" y="401" font-family="Inter, sans-serif" font-size="17" font-weight="400" fill="#1b1b1b">${esc(line2)}</text>
      <text x="714" y="410" text-anchor="end" font-family="Inter, sans-serif" font-size="13" font-weight="400" fill="#8a8a8a" transform="rotate(-6 714 410)">DEMO · NOT VALID</text>
    </svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  /* ---------- Seed data ---------- */
  function seedState() {
    const now = Date.now();
    const HOUR = 36e5;
    const DAY = 864e5;
    const agoH = (h) => new Date(now - h * HOUR).toISOString();
    const agoD = (d) => new Date(now - d * DAY).toISOString();
    const seedKyc = (name, data, submittedAt, approvedAt = null) => ({
      aadhaarNumber: data.aadhaar,
      aadhaarImage: demoAadhaar(name, data.aadhaar, `${data.address}, ${data.city}, ${data.stateName} ${data.pincode}`),
      altMobile: data.alt,
      address: data.address,
      city: data.city,
      stateName: data.stateName,
      pincode: data.pincode,
      submittedAt,
      approvedAt,
      approvedBy: approvedAt ? 'Amit' : null,
      reviewNote: ''
    });
    const papers = (rcNumber, pucNumber, pucDays, insuranceNumber, insDays, permitNumber, permitDays, fitnessNumber, fitDays) => ({
      rcNumber, pucNumber, pucExpiry: daysFromNow(pucDays),
      insuranceNumber, insuranceExpiry: daysFromNow(insDays),
      permitNumber, permitExpiry: daysFromNow(permitDays),
      fitnessNumber, fitnessExpiry: daysFromNow(fitDays)
    });

    const users = [
      {
        id: 'u_admin', role: 'admin', name: 'Amit', phone: '9000000000', email: 'amit@jaygovardhan.in',
        companyName: 'Jay Govardhan Road Lines', city: 'Jaipur, Rajasthan', kycStatus: 'not_required', kyc: null,
        createdAt: agoD(140), source: 'mobile'
      },
      {
        id: 'u_gurpreet', role: 'transporter', name: 'Gurpreet Singh', phone: '9811111111', email: 'gurpreet.singh@demo.in',
        companyName: 'Govardhan Carrier Co.', city: 'Ludhiana, Punjab', kycStatus: 'not_required', kyc: null,
        createdAt: agoD(92), source: 'mobile'
      },
      {
        id: 'u_ramesh', role: 'transporter', name: 'Ramesh Yadav', phone: '9822222222', email: 'ramesh.yadav@demo.in',
        companyName: 'Shree Balaji Transport', city: 'Jaipur, Rajasthan', kycStatus: 'not_required', kyc: null,
        createdAt: agoD(75), source: 'google'
      },
      {
        id: 'u_aarav', role: 'customer', name: 'Aarav Mehta', phone: '9876543210', email: 'aarav.mehta@demo.in',
        city: 'Jaipur, Rajasthan', kycStatus: 'approved', source: 'google', createdAt: agoD(12),
        kyc: seedKyc('Aarav Mehta', { aadhaar: '482193756104', alt: '9930011223', address: '42, Shastri Nagar', city: 'Jaipur', stateName: 'Rajasthan', pincode: '302016' }, agoD(11), agoD(9))
      },
      {
        id: 'u_neha', role: 'customer', name: 'Neha Sharma', phone: '9812345678', email: 'neha.sharma@demo.in',
        city: 'Gurugram, Haryana', kycStatus: 'pending', source: 'mobile', createdAt: agoD(1),
        kyc: seedKyc('Neha Sharma', { aadhaar: '739210485521', alt: '9820011456', address: '18/B, Sector 14', city: 'Gurugram', stateName: 'Haryana', pincode: '122001' }, agoH(2))
      },
      {
        id: 'u_kabir', role: 'customer', name: 'Kabir Singh', phone: '9898989898', email: 'kabir.singh@demo.in',
        city: 'Ludhiana, Punjab', kycStatus: 'approved', source: 'mobile', createdAt: agoD(31),
        kyc: seedKyc('Kabir Singh', { aadhaar: '905133874420', alt: '9810099887', address: '221, Model Town', city: 'Ludhiana', stateName: 'Punjab', pincode: '141002' }, agoD(29), agoD(27))
      },
      {
        id: 'u_priya', role: 'customer', name: 'Priya Nair', phone: '9765432109', email: 'priya.nair@demo.in',
        city: 'Pune, Maharashtra', kycStatus: 'approved', source: 'google', createdAt: agoD(17),
        kyc: seedKyc('Priya Nair', { aadhaar: '612488703391', alt: '9820077665', address: 'B-7, Koregaon Park', city: 'Pune', stateName: 'Maharashtra', pincode: '411001' }, agoD(16), agoD(15))
      }
    ];

    const trucks = [
      {
        id: 't_1', transporterId: 'u_gurpreet', title: 'Ashok Leyland 3520', bodyType: 'Flatbed Trailer',
        capacity: 35, wheels: '10-wheeler', fromCity: 'Ludhiana, Punjab', toCity: 'Jaipur, Rajasthan',
        baseFare: 38000, availableFrom: daysFromNow(1), images: ['assets/truck-leyland.jpg', 'assets/truck-flatbed.jpg', 'assets/hero.jpg'],
        ...papers('PB 10 AB 3520', 'PUC/PB/24/884210', 96, 'ICICI-LOM-5520198', 214, 'NP-PB-2024-1187', 164, 'FIT-PB-24-77120', 322),
        features: ['GPS tracking', 'FASTag', 'Driver included'],
        notes: 'Highway-ready tractor-trailer. Driver included, permits valid pan-India. Loading assistance available at both ends.',
        listed: true, status: 'available', acceptedBidId: null, createdAt: agoD(6)
      },
      {
        id: 't_2', transporterId: 'u_gurpreet', title: 'Ashok Leyland 3718', bodyType: 'Open Body',
        capacity: 25, wheels: '12-wheeler', fromCity: 'Delhi, Delhi', toCity: 'Chandigarh, Punjab',
        baseFare: 26000, availableFrom: daysFromNow(0), images: ['assets/truck-highway.jpg', 'assets/hero.jpg'],
        ...papers('HR 55 AC 3718', 'PUC/HR/24/771903', 62, 'HDFC-ERGO-8842311', 178, 'NP-HR-2023-5520', 128, 'FIT-HR-24-41209', 284),
        features: ['GPS tracking', 'FASTag', 'Driver included', 'Helper included'],
        notes: 'Open-body cargo truck for bricks, steel and palletised goods. Tarpaulin covers available on request.',
        listed: true, status: 'available', acceptedBidId: null, createdAt: agoD(4)
      },
      {
        id: 't_3', transporterId: 'u_gurpreet', title: 'Tata LPT 3118', bodyType: 'Container',
        capacity: 18, wheels: '12-wheeler', fromCity: 'Ahmedabad, Gujarat', toCity: 'Indore, Madhya Pradesh',
        baseFare: 21500, availableFrom: daysFromNow(1), images: ['assets/truck-container.jpg', 'assets/truck-refrigerated.jpg'],
        ...papers('GJ 18 BT 3118', 'PUC/GJ/24/660418', 118, 'BAJAJ-ALLIANZ-7731204', 243, 'NP-GJ-2024-8812', 191, 'FIT-GJ-24-33918', 301),
        features: ['GPS tracking', 'FASTag', 'Driver included'],
        notes: '32 ft closed container for dry goods and retail stock. Sealed at origin, delivered at destination.',
        listed: true, status: 'available', acceptedBidId: null, createdAt: agoD(3)
      },
      {
        id: 't_4', transporterId: 'u_ramesh', title: 'BharatBenz 3532R', bodyType: 'Flatbed Trailer',
        capacity: 35, wheels: '14-wheeler', fromCity: 'Chennai, Tamil Nadu', toCity: 'Bengaluru, Karnataka',
        baseFare: 31000, availableFrom: daysFromNow(0), images: ['assets/truck-flatbed.jpg', 'assets/truck-leyland.jpg'],
        ...papers('TN 09 CD 3532', 'PUC/TN/24/550198', 83, 'TATA-AIG-6620447', 199, 'NP-TN-2023-7781', 154, 'FIT-TN-24-29815', 266),
        features: ['GPS tracking', 'FASTag', 'Driver included'],
        notes: 'Low-bed flatbed for machinery and project cargo. Strapping and lashing included.',
        listed: true, status: 'available', acceptedBidId: null, createdAt: agoD(8)
      },
      {
        id: 't_5', transporterId: 'u_ramesh', title: 'Tata Prima 2830.K', bodyType: 'Tanker',
        capacity: 28, wheels: '12-wheeler', fromCity: 'Surat, Gujarat', toCity: 'Nagpur, Maharashtra',
        baseFare: 28500, availableFrom: daysFromNow(2), images: ['assets/truck-tanker.jpg', 'assets/truck-highway.jpg'],
        ...papers('GJ 05 DT 2830', 'PUC/GJ/24/921044', 74, 'NEWINDIA-4420981', 132, 'NP-GJ-2024-1174', 172, 'FIT-GJ-24-61022', 356),
        features: ['GPS tracking', 'FASTag', 'Driver included'],
        notes: 'Stainless steel tanker for non-hazardous liquids. Cleaning certificate available on request.',
        listed: true, status: 'available', acceptedBidId: null, createdAt: agoD(5)
      },
      {
        id: 't_6', transporterId: 'u_ramesh', title: 'Tata LPT 1613', bodyType: 'Refrigerated',
        capacity: 12, wheels: '10-wheeler', fromCity: 'Pune, Maharashtra', toCity: 'Mumbai, Maharashtra',
        baseFare: 18500, availableFrom: daysFromNow(0), images: ['assets/truck-refrigerated.jpg', 'assets/truck-container.jpg'],
        ...papers('MH 12 EF 1613', 'PUC/MH/24/308812', 101, 'ICICI-LOM-2290461', 187, 'NP-MH-2024-6620', 142, 'FIT-MH-24-18603', 278),
        features: ['GPS tracking', 'FASTag', 'Driver included'],
        notes: 'Temperature-controlled 20 ft container for pharma and perishables. 2–8°C range.',
        listed: true, status: 'booked', acceptedBidId: 'b_3', createdAt: agoD(12)
      }
    ];

    const bids = [
      {
        id: 'b_1', truckId: 't_1', userId: 'u_aarav', amount: 36500, pickupDate: daysFromNow(3),
        note: 'Household shift — 2BHK. Loading help needed at origin.',
        status: 'pending', createdAt: agoH(1.5), updatedAt: agoH(1.5), decidedAt: null, declinedReason: null
      },
      {
        id: 'b_2', truckId: 't_1', userId: 'u_priya', amount: 35800, pickupDate: daysFromNow(4),
        note: 'Textile bales, around 14 tonnes. Can load Friday morning.',
        status: 'pending', createdAt: agoH(4), updatedAt: agoH(4), decidedAt: null, declinedReason: null
      },
      {
        id: 'b_3', truckId: 't_6', userId: 'u_kabir', amount: 19000, pickupDate: daysFromNow(2),
        note: 'Pharma load, temperature log required.',
        status: 'accepted', createdAt: agoH(30), updatedAt: agoH(24), decidedAt: agoH(24), declinedReason: null
      },
      {
        id: 'b_4', truckId: 't_2', userId: 'u_priya', amount: 27200, pickupDate: daysFromNow(2),
        note: 'TMT steel bars, 20 tonnes. Crane ready at warehouse.',
        status: 'pending', createdAt: agoH(3), updatedAt: agoH(3), decidedAt: null, declinedReason: null
      },
      {
        id: 'b_5', truckId: 't_3', userId: 'u_aarav', amount: 22000, pickupDate: daysFromNow(2),
        note: 'Packed FMCG cartons, sealed lock required.',
        status: 'pending', createdAt: agoH(5), updatedAt: agoH(5), decidedAt: null, declinedReason: null
      },
      {
        id: 'b_6', truckId: 't_4', userId: 'u_kabir', amount: 30500, pickupDate: daysFromNow(1),
        note: 'CNC lathe unit, 22 tonnes with wooden crating.',
        status: 'pending', createdAt: agoH(6), updatedAt: agoH(6), decidedAt: null, declinedReason: null
      },
      {
        id: 'b_7', truckId: 't_5', userId: 'u_priya', amount: 29400, pickupDate: daysFromNow(3),
        note: 'Food-grade edible oil batch, 24 KL.',
        status: 'pending', createdAt: agoH(7), updatedAt: agoH(7), decidedAt: null, declinedReason: null
      }
    ];

    const notifications = [
      { id: 'n_01', userId: 'u_gurpreet', type: 'bid', title: 'New bid from Aarav Mehta', body: '₹36,500 for Ashok Leyland 3520 · Ludhiana → Jaipur', link: 'requests', read: false, createdAt: agoH(1.5) },
      { id: 'n_02', userId: 'u_gurpreet', type: 'bid', title: 'New bid from Priya Nair', body: '₹27,200 for Ashok Leyland 3718 · Delhi → Chandigarh', link: 'requests', read: false, createdAt: agoH(3) },
      { id: 'n_03', userId: 'u_aarav', type: 'kyc', title: 'KYC approved', body: 'Your documents were verified. Trucks are now unlocked.', link: 'browse', read: true, createdAt: agoD(9) },
      { id: 'n_04', userId: 'u_aarav', type: 'bid', title: 'Bid submitted', body: '₹36,500 for Ashok Leyland 3520 is awaiting Gurpreet’s response.', link: 'my-bids', read: true, createdAt: agoH(1.4) },
      { id: 'n_05', userId: 'u_priya', type: 'bid', title: 'Bid submitted', body: '₹27,200 for Ashok Leyland 3718 is awaiting Gurpreet’s response.', link: 'my-bids', read: true, createdAt: agoH(2.9) },
      { id: 'n_06', userId: 'u_neha', type: 'kyc', title: 'KYC under review', body: 'Amit will review your documents shortly. Trucks unlock after approval.', link: 'verification', read: true, createdAt: agoH(2) },
      { id: 'n_07', userId: 'u_kabir', type: 'booking', title: 'Truck taken — booking confirmed', body: 'Your ₹19,000 bid for Tata LPT 1613 was accepted by Ramesh Yadav.', link: 'my-bids', read: false, createdAt: agoH(24) },
      { id: 'n_08', userId: 'u_ramesh', type: 'booking', title: 'You assigned Tata LPT 1613', body: 'Kabir Singh’s bid of ₹19,000 was accepted. Pickup on ' + fmtDate(daysFromNow(2)) + '.', link: 'requests', read: true, createdAt: agoH(23.8) },
      { id: 'n_09', userId: 'u_admin', type: 'kyc', title: 'New KYC submission', body: 'Neha Sharma submitted Aadhaar and contact details for review.', link: 'verification', read: false, createdAt: agoH(2) },
      { id: 'n_10', userId: 'u_admin', type: 'bid', title: 'New bid on the network', body: 'Aarav Mehta bid ₹36,500 on Ashok Leyland 3520.', link: 'bids', read: true, createdAt: agoH(1.5) },
      { id: 'n_11', userId: 'u_admin', type: 'truck', title: 'New truck listed', body: 'Gurpreet Singh listed Ashok Leyland 3520 on the board.', link: 'transporters', read: true, createdAt: agoD(6) },
      { id: 'n_12', userId: 'u_admin', type: 'booking', title: 'Booking confirmed', body: 'Kabir Singh booked Tata LPT 1613 from Ramesh Yadav for ₹19,000.', link: 'bids', read: true, createdAt: agoH(24) },
      { id: 'n_13', userId: 'u_ramesh', type: 'bid', title: 'New bid from Kabir Singh', body: '₹30,500 for BharatBenz 3532R · Chennai → Bengaluru', link: 'requests', read: false, createdAt: agoH(6) }
    ];

    const base = { version: 1, seededAt: nowISO(), users, trucks, bids, notifications };
    return window.JGRLData ? window.JGRLData.ensureLogistics(base) : base;
  }

  /* ---------- Store, session, accessors ---------- */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === 1 && Array.isArray(parsed.users) && Array.isArray(parsed.trucks) && Array.isArray(parsed.bids) && Array.isArray(parsed.notifications)) {
          return window.JGRLData ? window.JGRLData.ensureLogistics(parsed) : parsed;
        }
      }
    } catch (error) { /* fall through to seed */ }
    const seeded = seedState();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded)); } catch (error) { /* storage may be unavailable */ }
    return seeded;
  }

  let state = loadState();
  let sessionId = (() => { try { return localStorage.getItem(SESSION_KEY) || null; } catch (error) { return null; } })();
  if (sessionId && !state.users.some((u) => u.id === sessionId)) sessionId = null;

  function setSession(id) {
    sessionId = id;
    try { if (id) localStorage.setItem(SESSION_KEY, id); else localStorage.removeItem(SESSION_KEY); } catch (error) { /* ignore */ }
  }
  function currentUser() { return state.users.find((u) => u.id === sessionId) || null; }
  function findUser(id) { return state.users.find((u) => u.id === id) || null; }
  function findTruck(id) { return state.trucks.find((t) => t.id === id) || null; }
  function ownerOf(truck) { return truck ? findUser(truck.transporterId) : null; }
  function trucksOf(userId) { return state.trucks.filter((t) => t.transporterId === userId); }
  function bidsForTruck(truckId) { return state.bids.filter((b) => b.truckId === truckId); }
  function pendingBidsForTruck(truckId) { return state.bids.filter((b) => b.truckId === truckId && b.status === 'pending'); }
  function acceptedBidForTruck(truckId) { return state.bids.find((b) => b.truckId === truckId && b.status === 'accepted') || null; }
  function pendingBidByUser(truckId, userId) { return state.bids.find((b) => b.truckId === truckId && b.userId === userId && b.status === 'pending') || null; }
  function acceptedBookingForUser(userId) { return state.bids.find((b) => b.userId === userId && b.status === 'accepted') || null; }
  function hasTakenTruck(userId) { return state.bids.some((b) => b.userId === userId && b.status === 'accepted'); }
  function isKycApproved(user) { return user?.kycStatus === 'approved'; }
  function pendingKycUsers() { return state.users.filter((u) => u.role === 'customer' && u.kycStatus === 'pending'); }
  function pendingKycCount() { return pendingKycUsers().length; }
  function transporters() { return state.users.filter((u) => u.role === 'transporter'); }
  function customers() { return state.users.filter((u) => u.role === 'customer'); }
  function admins() { return state.users.filter((u) => u.role === 'admin'); }
  function availableTrucks() { return state.trucks.filter((t) => t.listed && t.status === 'available'); }
  function listedTrucks() { return state.trucks.filter((t) => t.listed); }
  function pendingBidsForTransporter(userId) {
    const ids = new Set(trucksOf(userId).map((t) => t.id));
    return state.bids.filter((b) => ids.has(b.truckId) && b.status === 'pending');
  }
  function activeBidsForUser(userId) { return state.bids.filter((b) => b.userId === userId && b.status === 'pending'); }
  function unreadNotifications(userId) { return state.notifications.filter((n) => n.userId === userId && !n.read); }
  function notificationsFor(userId) { return state.notifications.filter((n) => n.userId === userId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); }

  /* ---------- UI state ---------- */
  const freshAuth = () => ({ step: 'phone', mode: 'phone', phone: '', name: '', email: '', role: 'customer', company: '', error: '' });
  const ui = {
    route: 'overview',
    auth: freshAuth(),
    sidebarOpen: false,
    notifOpen: false,
    editingTruckId: null,
    truckFormImages: [],
    kycFormImage: null,
    kycImageTouched: false,
    browse: { q: '', type: 'All', sort: 'recommended' },
    kycFilter: 'pending',
    custFilter: 'all',
    bidFilter: 'all',
    gpsTruckId: null,
    gpsLive: true,
    gpsMode: 'google',
    gpsEmbedView: 'pin',
    gpsZoom: 7,
    gpsVecZoom: 1,
    gpsVecX: 0,
    gpsVecY: 0,
    _scrollTop: false,
    _focus: null
  };
  let pendingConfirm = null;

  function commit(mutator, { render = true } = {}) {
    const next = structuredClone(state);
    mutator(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      toast('Browser storage is full. Remove a photo or reset the demo data.', 'alert');
      return false;
    }
    state = next;
    if (sessionId && !state.users.some((u) => u.id === sessionId)) { sessionId = null; setSession(null); }
    if (render) renderApp();
    return true;
  }

  function notifyIn(draft, userId, data) {
    if (!userId) return;
    draft.notifications.unshift({
      id: uid('n'), userId, type: data.type || 'info', title: data.title, body: data.body || '',
      link: data.link || null, read: false, createdAt: nowISO()
    });
  }
  function notifyAdminsIn(draft, data) {
    draft.users.filter((u) => u.role === 'admin').forEach((a) => notifyIn(draft, a.id, data));
  }

  /* ---------- Toasts, modals, form helpers ---------- */
  function toast(message, tone = 'default') {
    const root = $('#toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast${tone === 'alert' ? ' toast--alert' : ''}`;
    el.innerHTML = `${icon(tone === 'alert' ? 'alert' : 'checkCircle', 16)}<span>${esc(message)}</span>`;
    root.appendChild(el);
    while (root.children.length > 3) root.firstElementChild.remove();
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  function openModal(html) {
    const root = $('#overlay-root');
    root.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop">${html}</div>`;
    document.documentElement.classList.add('modal-open');
    const target = root.querySelector('[data-autofocus]') || root.querySelector('input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled])') || root.querySelector('.modal-card button');
    if (target) setTimeout(() => { if (document.body.contains(target)) target.focus({ preventScroll: true }); }, 50);
  }

  function closeModal() {
    const root = $('#overlay-root');
    if (root) root.innerHTML = '';
    document.documentElement.classList.remove('modal-open');
    pendingConfirm = null;
  }

  function openConfirm({ title, body = '', summary = [], confirmLabel = 'Confirm', cancelLabel = 'Cancel', iconName = 'check', onConfirm = null, danger = false }) {
    pendingConfirm = onConfirm;
    const rows = summary.map(([k, v]) => `<div class="confirm-summary__row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('');
    openModal(`
      <div class="modal-card modal-card--sm confirm-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="confirm-icon">${icon(iconName, 20)}</div>
        <h2>${esc(title)}</h2>
        ${body ? `<p>${esc(body)}</p>` : ''}
        ${rows ? `<div class="confirm-summary">${rows}</div>` : ''}
        <div class="modal-foot">
          <button type="button" class="btn btn--ghost" data-action="close-modal">${esc(cancelLabel)}</button>
          <button type="button" class="btn ${danger ? 'btn--primary' : 'btn--primary'}" data-action="confirm-yes" data-autofocus>${esc(confirmLabel)}</button>
        </div>
      </div>`);
  }

  function closeSidebar() {
    ui.sidebarOpen = false;
    const shell = $('#shell');
    if (shell) shell.classList.remove('sidebar-open');
    document.body.style.overflow = '';
  }

  function compressImage(file, { maxEdge = MAX_IMAGE_EDGE, quality = 0.72 } = {}) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) { reject(new Error('Please choose an image file (JPG, PNG or WebP).')); return; }
      if (file.size > 20 * 1024 * 1024) { reject(new Error('That image is over 20 MB. Please choose a smaller one.')); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read that file. Try another image.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('That image could not be opened. Try a JPG or PNG.'));
        img.onload = () => {
          const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || 1) * scale));
          const h = Math.max(1, Math.round((img.height || 1) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          try { resolve(canvas.toDataURL('image/jpeg', quality)); }
          catch (error) { reject(new Error('Could not process that image. Try another one.')); }
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  function setFormError(form, message, names = [], { focus = true } = {}) {
    if (!form) return;
    form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
    const box = form.querySelector('[data-form-error]');
    if (!message) { if (box) { box.hidden = true; box.innerHTML = ''; } return; }
    if (box) {
      box.hidden = false;
      box.innerHTML = `${icon('alert', 16)}<span>${esc(message)}</span>`;
      box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    let first = null;
    names.forEach((name) => {
      const field = form.querySelector(`[name="${name}"]`);
      if (!field) return;
      const target = field.closest('.input-group') || field;
      target.classList.add('is-invalid');
      if (!first) first = field;
      if (name) field.setAttribute('aria-invalid', 'true');
    });
    if (focus && first) setTimeout(() => first.focus({ preventScroll: false }), 60);
  }
  const clearFormError = (form) => setFormError(form, '');
  const fieldValue = (form, name) => String(form.elements[name]?.value ?? '').trim();
  const validMobile = (value) => /^[6-9]\d{9}$/.test(String(value || ''));
  const validEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || ''));

  /* ---------- Brand, auth & session ---------- */
  function brandHTML(tag = 'div', attrs = '', extraClass = '') {
    return `<${tag} class="brand${extraClass ? ` ${extraClass}` : ''}" ${attrs} aria-label="Jay Govardhan Road Lines, by Amit">
      <span class="brand__mark" aria-hidden="true">${icon('truck', 17)}<em>JG</em></span>
      <span class="brand__text"><span class="brand__name">Jay Govardhan</span><span class="brand__sub">Road Lines <em>by Amit</em></span></span>
    </${tag}>`;
  }

  function resetSessionUi() {
    ui.auth = freshAuth();
    ui.sidebarOpen = false;
    ui.notifOpen = false;
    ui.editingTruckId = null;
    ui.truckFormImages = [];
    ui.kycFormImage = null;
    ui.kycImageTouched = false;
    ui.kycFilter = 'pending';
    ui.custFilter = 'all';
    ui.bidFilter = 'all';
    ui.gpsTruckId = null;
    ui.gpsLive = true;
    ui.gpsMode = 'google';
    ui.gpsEmbedView = 'pin';
    ui.gpsZoom = 7;
    ui.gpsVecZoom = 1;
    ui.gpsVecX = 0;
    ui.gpsVecY = 0;
    ui.browse = { q: '', type: 'All', sort: 'recommended' };
    closeNotifLayer(false);
    document.body.style.overflow = '';
  }

  function signInAs(userOrId, { landing = null, silent = false } = {}) {
    const user = typeof userOrId === 'string' ? findUser(userOrId) : userOrId;
    if (!user) { toast('That demo account is not available. Reset the demo data.', 'alert'); return; }
    setSession(user.id);
    resetSessionUi();
    closeModal();
    ui.route = landing || 'overview';
    ui._scrollTop = true;
    renderApp();
    if (!silent) toast(`Signed in as ${user.name} · ${roleLabel(user.role)}`);
  }

  function logout() {
    setSession(null);
    resetSessionUi();
    closeModal();
    ui.route = 'overview';
    ui._scrollTop = true;
    renderApp();
    toast('Signed out.');
  }

  function resetDemo() {
    try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(SESSION_KEY); } catch (error) { /* ignore */ }
    state = seedState();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (error) { /* ignore */ }
    sessionId = null;
    resetSessionUi();
    closeModal();
    ui.route = 'overview';
    ui._scrollTop = true;
    renderApp();
    toast('Demo data reset to its original state.');
  }

  function demoMeta(user) {
    if (user.role === 'admin') return 'Org Admin · Operations, Fleet, Billing & GPS';
    if (user.role === 'driver') return 'Driver Portal · Assigned loads, Live GPS & POD';
    if (user.role === 'transporter') {
      const n = trucksOf(user.id).length;
      const p = pendingBidsForTransporter(user.id).length;
      return `Transporter · ${plural(n, 'truck')}, ${plural(p, 'live bid')}`;
    }
    if (user.kycStatus === 'approved') {
      const p = activeBidsForUser(user.id).length;
      if (hasTakenTruck(user.id)) return 'Customer · Verified+ and truck taken';
      return `Customer · Approved, ${plural(p, 'live bid')}`;
    }
    if (user.kycStatus === 'pending') return 'Customer · KYC under review';
    if (user.kycStatus === 'rejected') return 'Customer · KYC needs attention';
    return 'Customer · KYC not submitted';
  }

  function demoAccountIds() {
    return ['u_admin', 'u_gurpreet', 'u_aarav', 'u_driver', 'u_neha', 'u_kabir'].filter((id) => findUser(id));
  }

  function whatsappHref(user) {
    const raw = String(state?.logistics?.orgSettings?.phone || '9000000000').replace(/\D/g, '');
    const num = raw.length === 10 ? `91${raw}` : (raw || '919000000000');
    const org = state?.logistics?.orgSettings?.orgName || 'Jay Govardhan Road Lines';
    const msg = user
      ? `Hi ${org}, I am ${user.name} (${roleLabel(user.role)}). I have an enquiry regarding truck booking / shipment.`
      : `Hi ${org}, I would like to enquire about truck rental, freight booking, or LR tracking.`;
    return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
  }

  function whatsappFabHTML(user) {
    return `<a class="whatsapp-fab" href="${esc(whatsappHref(user))}" target="_blank" rel="noopener noreferrer" aria-label="Enquiry on WhatsApp">
      ${icon('whatsapp', 18)}
      <span class="whatsapp-fab__full">Enquiry on WhatsApp</span>
      <span class="whatsapp-fab__short">WhatsApp</span>
    </a>`;
  }

  function authView() {
    return `
      <div class="auth">
        <section class="auth-hero" aria-label="About Jay Govardhan Road Lines">
          <div class="hero-media" aria-hidden="true">
            <img src="assets/hero.jpg" alt="A long-haul truck making its way along a mountain highway" fetchpriority="high">
          </div>
          <div class="auth-hero__inner">
            ${brandHTML()}
            <div class="auth-copy">
              <div class="eyebrow">Road freight, without the runaround</div>
              <h1>Every truck.<br>Every bid.<br><em>One road.</em></h1>
              <p>The quiet way to list a truck, verify a customer and settle on a fare — without a single phone call.</p>
              <div class="auth-points">
                <span class="auth-point"><i>01</i> Verified customers</span>
                <span class="auth-point"><i>02</i> Transparent bids</span>
                <span class="auth-point"><i>03</i> One-tap allocation</span>
              </div>
            </div>
            <div class="hero-bottom">
              <div class="hero-caption">The road is our office.<br>Every day, everywhere.</div>
              <div class="hero-board" aria-hidden="true">
                <div class="hero-board__top"><span><i class="live-dot"></i> Live load board</span><span>#0482</span></div>
                <div class="hero-board__route">Ludhiana ${icon('arrowRight', 15)} Jaipur</div>
                <div class="hero-board__meta">Flatbed Trailer · 35 T · Base ₹38,000</div>
                <div class="hero-board__bid"><span>Top bid</span><strong>₹36,500</strong><em>2 bids</em></div>
              </div>
            </div>
          </div>
        </section>
        <section class="auth-panel">
          <div class="auth-box">
            ${authStepHTML()}
            <div class="hero-track-bar">
              <input id="publicTrackInput" type="text" class="input mono" placeholder="Track LR / Shipment # (e.g. 123456991)" aria-label="Track LR or shipment number">
              <button type="button" class="btn btn--outline btn--sm" data-action="log-track-lookup">${icon('search', 14)} Track</button>
            </div>
            <a class="btn btn--primary btn--block btn--whatsapp" href="${esc(whatsappHref(null))}" target="_blank" rel="noopener noreferrer">${icon('whatsapp', 17)} Enquiry on WhatsApp</a>
            <div class="auth-foot">
              <span>Front-end demo · data stays in this browser</span>
              <span class="auth-foot__links">
                <button type="button" data-action="credits">Photo credits</button>
                <button type="button" data-action="reset-demo">Reset demo data</button>
              </span>
            </div>
          </div>
        </section>
      </div>`;
  }

  function authStepHTML() {
    const a = ui.auth;
    if (a.step === 'otp') return otpStepHTML(a);
    if (a.step === 'onboarding') return onboardingStepHTML(a);
    const demoRows = demoAccountIds().map((id) => {
      const user = findUser(id);
      if (!user) return '';
      return `<button type="button" class="demo-row" data-action="demo-login" data-id="${esc(user.id)}">
        ${avatarHTML(user.name, '', toneFor(user.id))}
        <span class="demo-row__main"><span class="demo-row__name">${esc(user.name)}</span><span class="demo-row__meta">${esc(demoMeta(user))}</span></span>
        ${icon('arrowUpRight', 15)}
      </button>`;
    }).join('');
    return `
      <div class="auth-head">
        <div class="eyebrow">Sign in / Sign up</div>
        <h2>Sign in. <em>Or join in.</em></h2>
        <p>Use your mobile number or Google account. New accounts are set up right here.</p>
      </div>
      <form class="auth-form" data-form="auth-mobile" novalidate>
        <div class="field">
          <label for="authPhone">Mobile number</label>
          <div class="input-group input-group--lg">
            <span class="input-group__prefix">+91</span>
            <input id="authPhone" name="phone" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="98765 43210" value="${esc(a.phone)}" data-autofocus aria-label="10-digit mobile number">
          </div>
        </div>
        <div class="form-error" data-form-error hidden></div>
        <button type="submit" class="btn btn--primary btn--lg btn--block">Continue with mobile ${icon('arrowRight', 17)}</button>
      </form>
      <div class="divider-label">or</div>
      <button type="button" class="btn btn--google btn--block" data-action="open-google"><span class="g-mark" aria-hidden="true">G</span> Continue with Google</button>
      <p class="auth-fineprint">Google sign-in is simulated in this front-end demo.</p>
      <div class="demo-box">
        <div class="demo-head"><h3>Explore without signing up</h3><span>Demo accounts</span></div>
        <div class="demo-list">${demoRows}</div>
      </div>`;
  }

  function otpStepHTML(a) {
    return `
      <button type="button" class="auth-back" data-action="auth-restart">${icon('arrowLeft', 14)} Use a different number</button>
      <div class="auth-head">
        <div class="eyebrow">Verify mobile</div>
        <h2>Check your <em>phone.</em></h2>
        <p>We sent a 6-digit demo code to <strong>+91 ${esc(a.phone)}</strong>. Enter it below to continue.</p>
      </div>
      <form class="auth-form" data-form="auth-otp" novalidate>
        <div class="otp-hint"><span>Demo code <strong>${DEMO_OTP}</strong></span><button type="button" data-action="otp-fill">Autofill code</button></div>
        <div class="field">
          <label for="otpCode">6-digit code</label>
          <input class="input otp-input" id="otpCode" name="otp" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="••••••" data-autofocus>
        </div>
        <div class="form-error" data-form-error hidden></div>
        <button type="submit" class="btn btn--primary btn--lg btn--block">Verify &amp; continue ${icon('arrowRight', 17)}</button>
      </form>
      <p class="auth-fineprint">No SMS is sent in this demo. The code above always works.</p>`;
  }

  function onboardingStepHTML(a) {
    const isGoogle = a.mode === 'google';
    return `
      <button type="button" class="auth-back" data-action="auth-restart">${icon('arrowLeft', 14)} Back to sign in</button>
      <div class="auth-head">
        <div class="eyebrow">${isGoogle ? 'Google sign-up · Demo' : 'New account'}</div>
        <h2>One last <em>thing.</em></h2>
        <p>${isGoogle ? 'Tell us who you are. We’ll set up your workspace in a few seconds.' : `We couldn’t find an account for <strong>+91 ${esc(a.phone)}</strong>. Create one below.`}</p>
      </div>
      <form class="auth-form" data-form="auth-onboarding" novalidate>
        <div class="field">
          <label for="onbName">Full name</label>
          <input class="input" id="onbName" name="name" type="text" maxlength="60" autocomplete="name" placeholder="e.g. Rohan Verma" value="${esc(a.name)}" data-autofocus>
        </div>
        <div class="field">
          <label for="onbEmail">${isGoogle ? 'Google email' : 'Email'} <span class="${isGoogle ? 'req' : 'optional'}">${isGoogle ? 'Required' : 'Optional'}</span></label>
          <input class="input" id="onbEmail" name="email" type="email" maxlength="80" autocomplete="email" placeholder="you@example.com" value="${esc(a.email)}">
        </div>
        <div class="field">
          <span class="field__label">I’m joining as</span>
          <div class="role-options">
            <label class="role-option">
              <input type="radio" name="role" value="customer" ${a.role !== 'transporter' ? 'checked' : ''}>
              <span class="role-option__body"><strong>${icon('user', 15)} Customer</strong><span>Upload Aadhaar, get approved, then bid on trucks.</span></span>
            </label>
            <label class="role-option">
              <input type="radio" name="role" value="transporter" ${a.role === 'transporter' ? 'checked' : ''}>
              <span class="role-option__body"><strong>${icon('truck', 15)} Transporter</strong><span>List your trucks and choose from incoming bids.</span></span>
            </label>
          </div>
        </div>
        <div class="field" id="companyField" ${a.role === 'transporter' ? '' : 'hidden'}>
          <label for="onbCompany">Fleet / company name</label>
          <input class="input" id="onbCompany" name="company" type="text" maxlength="60" placeholder="e.g. Sharma Roadlines" value="${esc(a.company)}">
        </div>
        <div class="form-error" data-form-error hidden></div>
        <button type="submit" class="btn btn--primary btn--lg btn--block">${isGoogle ? 'Continue' : 'Create account'} ${icon('arrowRight', 17)}</button>
      </form>
      <p class="auth-fineprint">${isGoogle ? 'Demo only — no Google account is contacted.' : 'A 6-digit code was verified for this number in the previous step.'}</p>`;
  }

  function openGoogleModal() {
    const preferredEmails = ['aarav.mehta@demo.in', 'gurpreet.singh@demo.in', 'amit@jaygovardhan.in'];
    const preferred = preferredEmails.map((email) => state.users.find((u) => norm(u.email) === email)).filter(Boolean);
    const extras = state.users.filter((u) => u.source === 'google' && !preferred.some((p) => p.id === u.id));
    const accounts = [...preferred, ...extras].slice(0, 4);
    const rows = accounts.map((u) => `<button type="button" class="google-account" data-action="google-pick" data-email="${esc(u.email)}">
      ${avatarHTML(u.name, 'sm', toneFor(u.id))}
      <span class="google-account__main"><strong>${esc(u.name)}</strong><span>${esc(u.email)}</span></span>
      <span class="google-account__role">${tagHTML(roleLabel(u.role), { variant: 'muted' })}</span>
    </button>`).join('');
    openModal(`
      <div class="modal-card modal-card--google" role="dialog" aria-modal="true" aria-label="Sign in with Google demo">
        <div class="google-head">
          <span class="g-mark g-mark--lg" aria-hidden="true">G</span>
          <div style="flex:1"><strong>Sign in with Google</strong><span>Demo chooser</span></div>
          <button type="button" class="icon-btn icon-btn--sm icon-btn--plain" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        </div>
        <div class="google-body">
          <h3>Choose an account</h3>
          <p>to continue to <strong>Jay Govardhan Road Lines</strong></p>
          <div class="google-accounts">
            ${rows}
            <button type="button" class="google-other" data-action="google-other"><span class="avatar avatar--sm">${icon('user', 15)}</span> Use another account</button>
          </div>
        </div>
        <div class="google-note">${icon('info', 14)}<span>This front-end demo simulates Google sign-in. No real Google account is contacted, and no password is needed.</span></div>
      </div>`);
  }

  function openCreditsModal() {
    const credits = [
      ['hero.jpg', 'Ashok Leyland Truck on its course In Rohtang Pass', 'Balaji.B', 'CC BY 2.0'],
      ['truck-leyland.jpg', 'Al5525an', 'Photohelp13', 'CC BY-SA 4.0'],
      ['truck-highway.jpg', 'NH 31 in West Bengal 01', 'Pinakpani', 'CC BY-SA 4.0'],
      ['truck-container.jpg', 'Bharti Logistics', 'Therupeshbharti', 'CC BY-SA 4.0'],
      ['truck-flatbed.jpg', 'Freight transportation by road on open truck', 'Sneha G Gupta', 'CC BY-SA 4.0'],
      ['truck-tanker.jpg', '17 ton LPG Tank Truck', 'Ssumesh', 'CC BY-SA 4.0'],
      ['truck-refrigerated.jpg', 'Bharti Logistics 32ft', 'Therupeshbharti', 'CC BY-SA 4.0']
    ];
    openModal(`
      <div class="modal-card modal-card--md modal-pad" role="dialog" aria-modal="true" aria-label="Photo credits">
        <div class="modal-head">
          <div><div class="eyebrow">Credits</div><h2>Photography from the web.</h2><p class="modal-sub">Truck photos are sourced from Wikimedia Commons and shown in full color. All images remain the work of their respective photographers.</p></div>
          <button type="button" class="icon-btn icon-btn--sm icon-btn--plain" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        </div>
        <div class="stack" style="gap:0">
          ${credits.map(([file, title, author, license]) => `<div class="bid-history-row"><div class="bid-history-row__main"><strong>${esc(title)}</strong><span>${esc(author)} · ${esc(license)} · <span class="mono">${esc(file)}</span></span></div></div>`).join('')}
        </div>
        <p class="field-hint" style="margin-top:14px">Licenses: creativecommons.org/licenses/by/2.0 and creativecommons.org/licenses/by-sa/4.0. Full source links are in the project README.</p>
        <div class="modal-foot"><button type="button" class="btn btn--primary" data-action="close-modal">Close</button></div>
      </div>`);
  }

  function handleAuthSubmit(form) {
    const kind = form.dataset.form;
    clearFormError(form);
    if (kind === 'auth-mobile') {
      const phone = digitsOnly(fieldValue(form, 'phone'));
      if (!validMobile(phone)) return setFormError(form, 'Enter a valid 10-digit mobile number starting with 6–9.', ['phone']);
      ui.auth = { ...freshAuth(), phone, step: 'otp' };
      ui._focus = '#otpCode';
      ui._scrollTop = true;
      renderApp();
      return;
    }
    if (kind === 'auth-otp') {
      const otp = digitsOnly(fieldValue(form, 'otp'));
      if (otp !== DEMO_OTP) return setFormError(form, 'That code doesn’t match. Use the demo code 123456.', ['otp']);
      const existing = state.users.find((u) => u.phone === ui.auth.phone);
      if (existing) { signInAs(existing); return; }
      ui.auth = { ...ui.auth, step: 'onboarding', mode: 'phone', error: '' };
      ui._focus = '#onbName';
      ui._scrollTop = true;
      renderApp();
      return;
    }
    if (kind === 'auth-onboarding') {
      const mode = ui.auth.mode;
      const name = fieldValue(form, 'name');
      const email = fieldValue(form, 'email').toLowerCase();
      const role = form.querySelector('input[name="role"]:checked')?.value === 'transporter' ? 'transporter' : 'customer';
      const company = fieldValue(form, 'company');
      ui.auth.name = name; ui.auth.email = email; ui.auth.role = role; ui.auth.company = company;
      if (name.length < 2) return setFormError(form, 'Please enter your full name.', ['name']);
      if (mode === 'google') {
        if (!validEmail(email)) return setFormError(form, 'Enter a valid email address for your Google account.', ['email']);
        const existing = state.users.find((u) => norm(u.email) === norm(email));
        if (existing) { signInAs(existing); return; }
      } else if (email && !validEmail(email)) {
        return setFormError(form, 'That email doesn’t look right. You can also leave it blank.', ['email']);
      }
      if (email && state.users.some((u) => norm(u.email) === norm(email))) {
        return setFormError(form, 'That email is already linked to another account. Use a different one or sign in with Google.', ['email']);
      }
      if (role === 'transporter' && company.length < 2) return setFormError(form, 'Add your fleet or company name so customers know who they’re bidding with.', ['company']);
      const newUser = {
        id: uid('u'), role, name, phone: mode === 'phone' ? ui.auth.phone : '', email,
        companyName: role === 'transporter' ? company : '', city: '',
        kycStatus: role === 'customer' ? 'not_submitted' : 'not_required', kyc: null,
        createdAt: nowISO(), source: mode === 'google' ? 'google' : 'mobile'
      };
      const ok = commit((draft) => { draft.users.push(newUser); }, { render: false });
      if (!ok) return;
      if (role === 'customer') {
        signInAs(newUser.id, { landing: 'verification', silent: true });
        toast('Account created. Complete KYC to unlock trucks.');
      } else {
        signInAs(newUser.id, { landing: 'overview', silent: true });
        toast('Account created. List your first truck when you’re ready.');
      }
      return;
    }
  }

  /* ---------- Shell, navigation, notifications ---------- */
  const NAV = {
    transporter: [
      { route: 'overview', label: 'Dashboard', icon: 'grid', section: 'OPERATIONS' },
      { route: 'fleet', label: 'My fleet', icon: 'truck' },
      { route: 'add-truck', label: 'List a truck', icon: 'plus' },
      { route: 'requests', label: 'Bids & requests', icon: 'gavel', badge: 'pendingBids' },
      { route: 'challan', label: 'Challan & POD', icon: 'clipboard', section: 'DISPATCH & FINANCE' },
      { route: 'trips', label: 'Trips & Settlement', icon: 'route' },
      { route: 'ledger', label: 'Vendor Ledger', icon: 'wallet' },
      { route: 'gps', label: 'Live GPS', icon: 'gps' },
      { route: 'support', label: 'Help & Support', icon: 'helpCircle', section: 'SYSTEM' }
    ],
    customer: [
      { route: 'overview', label: 'Dashboard', icon: 'grid', section: 'CUSTOMER PORTAL' },
      { route: 'browse', label: 'Browse trucks & bids', icon: 'search' },
      { route: 'book-shipment', label: 'Book Bilty / Shipment', icon: 'plus' },
      { route: 'my-bids', label: 'My bids & bookings', icon: 'gavel', badge: 'activeBids' },
      { route: 'gps', label: 'Live GPS', icon: 'gps' },
      { route: 'pod', label: 'POD & Deliveries', icon: 'camera' },
      { route: 'verification', label: 'Verification', icon: 'idcard', section: 'ACCOUNT' },
      { route: 'support', label: 'Help & Support', icon: 'helpCircle' }
    ],
    driver: [
      { route: 'overview', label: 'Dashboard', icon: 'grid', section: 'DRIVER PORTAL' },
      { route: 'assignments', label: 'Assigned Loads', icon: 'clipboard' },
      { route: 'gps', label: 'Live GPS Share', icon: 'gps' },
      { route: 'trips', label: 'My Trip Expenses', icon: 'wallet' },
      { route: 'pod', label: 'POD Upload', icon: 'camera' }
    ],
    admin: [
      { route: 'overview', label: 'Dashboard', icon: 'grid', section: 'OPERATIONS' },
      { route: 'bilty', label: 'LR / Bilty Entry', icon: 'fileText' },
      { route: 'challan', label: 'Challan & Crossing', icon: 'clipboard' },
      { route: 'operations', label: 'Operations & GPS', icon: 'route' },
      { route: 'manifest', label: 'Manifest & Transit', icon: 'layers' },
      { route: 'pod', label: 'POD / Deliveries', icon: 'camera' },
      { route: 'gps', label: 'Live GPS', icon: 'gps' },
      { route: 'bids', label: 'Rental & Bids', icon: 'gavel' },
      { route: 'fleet-master', label: 'Fleet Master', icon: 'truck', section: 'FLEET & RESOURCES' },
      { route: 'trips', label: 'Trips & Settlement', icon: 'route' },
      { route: 'vendors', label: 'Vendor Management', icon: 'building' },
      { route: 'drivers', label: 'Driver & Payroll', icon: 'users' },
      { route: 'billing', label: 'Billing & Invoices', icon: 'wallet', section: 'BILLING & ACCOUNTS' },
      { route: 'ledger', label: 'Ledger Master', icon: 'list' },
      { route: 'reports', label: 'Reports & Analytics', icon: 'barChart', section: 'DIRECTORY' },
      { route: 'master-data', label: 'Master Data Setup', icon: 'idcard', badge: 'pendingKyc' },
      { route: 'notifications', label: 'Notifications', icon: 'bell', section: 'SYSTEM & AUDIT' },
      { route: 'support', label: 'Help & Support', icon: 'helpCircle' },
      { route: 'settings', label: 'Settings', icon: 'settings' }
    ]
  };
  const PAGE_TITLES = {
    overview: 'Dashboard', fleet: 'My fleet', 'add-truck': 'List a truck', requests: 'Bids & requests',
    browse: 'Browse trucks', 'my-bids': 'My bids & bookings', 'book-shipment': 'Book Bilty / Shipment',
    gps: 'Live GPS', verification: 'Verification', customers: 'Customers', transporters: 'Transporters',
    bids: 'Rental & Bids', bilty: 'LR / Bilty Entry', challan: 'Challan & Crossing', operations: 'Operations & GPS',
    assignments: 'Assigned Loads', manifest: 'Manifest & Transit', pod: 'POD / Deliveries',
    'fleet-master': 'Fleet Master', trips: 'Trips & Settlement', vendors: 'Vendor Management',
    drivers: 'Driver & Payroll', billing: 'Billing & Invoices', ledger: 'Ledger Master',
    reports: 'Reports & Analytics', 'master-data': 'Master Data & KYC', notifications: 'Notifications',
    support: 'Help & Support', settings: 'Settings'
  };

  function isAllowedRoute(user, route) {
    if (!user) return false;
    if (user.role === 'admin' && ['verification', 'customers', 'transporters'].includes(route)) return true;
    return (NAV[user.role] || []).some((item) => item.route === route);
  }

  function navBadge(user, item) {
    if (!item.badge) return 0;
    if (item.badge === 'pendingBids') return pendingBidsForTransporter(user.id).length;
    if (item.badge === 'activeBids') return activeBidsForUser(user.id).length;
    if (item.badge === 'pendingKyc') return pendingKycCount();
    return 0;
  }

  function userTagsHTML(user) {
    if (!user) return '';
    if (user.role === 'admin') return tagHTML('Org Admin', { variant: 'muted', iconName: 'shield' });
    if (user.role === 'transporter') return tagHTML('Transporter', { variant: 'muted', iconName: 'truck' });
    if (user.role === 'driver') return tagHTML('Driver', { variant: 'muted', iconName: 'gps' });
    const tags = [];
    if (user.kycStatus === 'approved') tags.push(tagHTML('Approved', { variant: 'solid', iconName: 'check' }));
    else if (user.kycStatus === 'pending') tags.push(tagHTML('KYC in review', { variant: 'pending', iconName: 'clock' }));
    else if (user.kycStatus === 'rejected') tags.push(tagHTML('KYC rejected', { variant: 'danger', iconName: 'alert' }));
    else tags.push(tagHTML('KYC to do', { variant: 'pending', iconName: 'clock' }));
    if (hasTakenTruck(user.id)) {
      tags.push(tagHTML('Verified+', { variant: 'verified', iconName: 'sparkle' }));
      tags.push(tagHTML('Truck taken', { variant: 'taken', iconName: 'truck' }));
    }
    return tags.join('');
  }

  function sidebarView(user) {
    const lang = state.logistics?.orgSettings?.language || 'EN';
    const items = (NAV[user.role] || []).map((item) => {
      const active = ui.route === item.route || (user.role === 'admin' && item.route === 'master-data' && ui.route === 'verification');
      const badge = navBadge(user, item);
      const labelTxt = window.JGRLData ? window.JGRLData.translateLabel(item.label, lang) : item.label;
      const head = item.section ? `<div class="side-label side-label--group">${esc(item.section)}</div>` : '';
      return `${head}<button type="button" class="nav-item${active ? ' is-active' : ''}" data-action="nav" data-route="${item.route}" ${active ? 'aria-current="page"' : ''}>
        ${icon(item.icon, 17)}<span>${esc(labelTxt)}</span>${badge > 0 ? `<span class="nav-item__badge">${badge}</span>` : ''}
      </button>`;
    }).join('');
    const subline = user.role === 'transporter' && user.companyName ? ` · ${esc(user.companyName)}` : '';
    return `
      <aside class="sidebar" id="sidebar" aria-label="Primary navigation">
        ${brandHTML('button', 'type="button" data-action="nav" data-route="overview"', 'brand--side')}
        <div class="side-workspace">
          <span class="side-workspace__label">${esc(workspaceLabel(user.role))}</span>
          <span class="side-workspace__role">${esc(roleLabel(user.role))}${user.role === 'admin' ? ' · Amit' : ''}</span>
        </div>
        <nav class="side-nav" aria-label="Workspace">
          ${items}
        </nav>
        <div class="side-spacer"></div>
        <a class="side-wa" href="${esc(whatsappHref(user))}" target="_blank" rel="noopener noreferrer">
          <span class="side-wa__icon">${icon('whatsapp', 15)}</span>
          <span class="side-wa__txt"><strong>Enquiry on WhatsApp</strong><span>Instant freight &amp; booking help</span></span>
          ${icon('arrowUpRight', 14)}
        </a>
        <button type="button" class="side-demo" data-action="switch-account">
          <span class="side-demo__icon">${icon('refresh', 15)}</span>
          <span class="side-demo__txt"><strong>Switch demo account</strong><span>Jump between roles instantly</span></span>
          ${icon('chevronRight', 14)}
        </button>
        <div class="side-user">
          ${avatarHTML(user.name, '', 0)}
          <div class="side-user__info">
            <span class="side-user__name">${esc(user.name)}</span>
            <span class="side-user__role">${esc(roleLabel(user.role))}${subline}</span>
            <div class="side-user__tags">${userTagsHTML(user)}</div>
          </div>
          <button type="button" class="side-user__logout" data-action="logout" aria-label="Sign out" title="Sign out">${icon('logout', 16)}</button>
        </div>
      </aside>`;
  }

  function topbarView(user) {
    const unread = unreadNotifications(user.id).length;
    const lang = state.logistics?.orgSettings?.language || 'EN';
    const title = PAGE_TITLES[ui.route] || 'Overview';
    return `
      <header class="topbar">
        <div class="topbar__left">
          <button type="button" class="icon-btn topbar__menu" data-action="toggle-sidebar" aria-label="Open navigation">${icon('menu', 18)}</button>
          <div class="crumbs"><span>${esc(workspaceLabel(user.role))}</span>${icon('chevronRight', 12)}<strong>${esc(title)}</strong></div>
        </div>
        <div class="topbar__right">
          ${user.role === 'customer' ? `<div class="topbar__tags">${userTagsHTML(user)}</div>` : ''}
          <button type="button" class="btn btn--outline btn--xs" data-action="log-lang" title="Toggle English / Hindi labels">${lang === 'HI' ? 'हिन्दी' : 'EN'}</button>
          <button type="button" class="icon-btn notif-btn" id="notifBell" data-action="open-notifs" aria-label="${unread ? `Notifications, ${unread} unread` : 'Notifications'}">
            ${icon('bell', 18)}${unread ? `<span class="notif-badge" id="notifBadge">${unread}</span>` : ''}
          </button>
          <div class="topbar__user">
            ${avatarHTML(user.name, 'sm', toneFor(user.id))}
            <div><strong>${esc(shortName(user))}</strong><span>${esc(roleLabel(user.role))}</span></div>
          </div>
        </div>
      </header>`;
  }

  function notifIcon(type) {
    return ({ bid: 'gavel', kyc: 'idcard', booking: 'checkCircle', truck: 'truck' }[type] || 'info');
  }

  function openNotifPanel() {
    const user = currentUser();
    if (!user) return;
    const items = notificationsFor(user.id);
    ui.notifOpen = true;
    const rows = items.length ? items.map((n) => {
      const inner = `<span class="notif-item__icon">${icon(notifIcon(n.type), 15)}</span>
        <span class="notif-item__body"><strong>${esc(n.title)}</strong><p>${esc(n.body)}</p><time>${esc(timeAgo(n.createdAt))}</time></span>
        ${!n.read ? '<span class="notif-item__dot" aria-label="Unread"></span>' : ''}`;
      return n.link
        ? `<button type="button" class="notif-item${n.read ? '' : ' is-unread'}" data-action="notif-go" data-route="${esc(n.link)}">${inner}</button>`
        : `<div class="notif-item${n.read ? '' : ' is-unread'}">${inner}</div>`;
    }).join('') : `<div class="notif-empty"><div class="empty__icon">${icon('bell', 18)}</div><strong>All quiet for now.</strong><p>New bids, approvals and bookings will show up here.</p></div>`;
    const root = $('#notif-root');
    root.innerHTML = `<div class="notif-layer">
      <button type="button" class="notif-backdrop" data-action="close-notifs" aria-label="Close notifications" tabindex="-1"></button>
      <section class="notif-panel" role="dialog" aria-label="Notifications">
        <div class="notif-head"><h3>Notifications</h3><span>${items.length ? `${items.length} update${items.length === 1 ? '' : 's'}` : 'Nothing new'}</span></div>
        <div class="notif-list">${rows}</div>
        <div class="notif-foot">${items.some((n) => !n.read) ? 'Unread updates are marked as read when you close this panel.' : 'You’re all caught up.'}</div>
      </section>
    </div>`;
  }

  function syncNotifBadges() {
    const user = currentUser();
    if (!user) return;
    const count = unreadNotifications(user.id).length;
    const bell = $('#notifBell');
    if (!bell) return;
    let badge = $('#notifBadge', bell);
    if (count > 0) {
      if (!badge) { badge = document.createElement('span'); badge.id = 'notifBadge'; badge.className = 'notif-badge'; bell.appendChild(badge); }
      badge.textContent = String(count);
      bell.setAttribute('aria-label', `Notifications, ${count} unread`);
    } else {
      badge?.remove();
      bell.setAttribute('aria-label', 'Notifications');
    }
  }

  function closeNotifLayer(markRead = true) {
    const root = $('#notif-root');
    if (root) root.innerHTML = '';
    const wasOpen = ui.notifOpen;
    ui.notifOpen = false;
    if (markRead && wasOpen) {
      const user = currentUser();
      if (user && unreadNotifications(user.id).length) {
        commit((draft) => {
          draft.notifications.forEach((n) => { if (n.userId === user.id) n.read = true; });
        }, { render: false });
        syncNotifBadges();
      }
    }
  }

  function openAccountSwitcher() {
    const groups = [
      { label: 'Admin', users: admins() },
      { label: 'Transporters', users: transporters() },
      { label: 'Customers', users: customers() }
    ];
    const html = groups.map((g) => {
      const rows = g.users.map((u) => {
        const current = u.id === sessionId;
        const sub = u.role === 'customer'
          ? [u.kycStatus === 'approved' ? 'Approved' : u.kycStatus === 'pending' ? 'KYC in review' : u.kycStatus === 'rejected' ? 'KYC rejected' : 'KYC to do', u.city].filter(Boolean).join(' · ')
          : u.role === 'transporter' ? [u.companyName, u.city].filter(Boolean).join(' · ') : u.email;
        return `<button type="button" class="switch-row" data-action="switch-account" data-id="${esc(u.id)}" ${current ? 'disabled' : ''}>
          ${avatarHTML(u.name, 'sm', toneFor(u.id))}
          <span class="switch-row__main"><strong>${esc(u.name)}${current ? ' · you' : ''}</strong><span>${esc(sub || demoMeta(u))}</span></span>
          ${current ? tagHTML('Viewing', { variant: 'solid' }) : `<span class="tag-row">${u.role === 'customer' && hasTakenTruck(u.id) ? tagHTML('Verified+', { variant: 'verified' }) : ''}${icon('chevronRight', 14)}</span>`}
        </button>`;
      }).join('');
      return `<div class="switch-group"><div class="switch-group__label">${esc(g.label)}</div>${rows}</div>`;
    }).join('');
    openModal(`
      <div class="modal-card modal-card--md modal-pad" role="dialog" aria-modal="true" aria-label="Switch demo account">
        <div class="modal-head">
          <div><div class="eyebrow">Demo mode</div><h2>Switch account.</h2><p class="modal-sub">Hop between the transporter, customer and admin views without logging out. Every action stays saved in this browser.</p></div>
          <button type="button" class="icon-btn icon-btn--sm icon-btn--plain" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        </div>
        ${html}
      </div>`);
  }

  function switchAccount(id) {
    const user = findUser(id);
    if (!user) return;
    if (user.id === sessionId) { closeModal(); return; }
    setSession(user.id);
    resetSessionUi();
    closeModal();
    ui.route = 'overview';
    ui._scrollTop = true;
    renderApp();
    toast(`Now viewing as ${user.name} · ${roleLabel(user.role)}.`);
  }

  function navigate(route, { keepForm = false } = {}) {
    const user = currentUser();
    if (!user) return;
    if (!isAllowedRoute(user, route)) route = 'overview';
    if (ui.route === 'add-truck' && route !== 'add-truck') { ui.editingTruckId = null; ui.truckFormImages = []; }
    if (route === 'add-truck' && !keepForm) { ui.editingTruckId = null; ui.truckFormImages = []; }
    ui.route = route;
    ui.sidebarOpen = false;
    document.body.style.overflow = '';
    ui._scrollTop = true;
    closeNotifLayer(false);
    closeModal();
    renderApp();
  }

  function renderApp() {
    const user = currentUser();
    const focusSel = ui._focus;
    ui._focus = null;
    const y = ui._scrollTop ? 0 : window.scrollY;
    ui._scrollTop = false;
    const root = $('#app');
    if (!user) {
      root.innerHTML = authView() + whatsappFabHTML(null);
    } else {
      if (!isAllowedRoute(user, ui.route)) ui.route = 'overview';
      root.innerHTML = `<div class="shell" id="shell">
        ${sidebarView(user)}
        <div class="sidebar-backdrop" data-action="close-sidebar"></div>
        <div class="main">
          ${topbarView(user)}
          <main class="page" id="page">${contentView(user)}</main>
        </div>
      </div>${whatsappFabHTML(user)}`;
    }
    syncGpsLoop();
    window.scrollTo(0, y);
    if (focusSel) {
      setTimeout(() => {
        const el = $(focusSel);
        if (el && document.body.contains(el)) el.focus({ preventScroll: true });
      }, 70);
    }
  }

  /* ---------- Live India GPS map & toy truck simulation ---------- */
  const INDIA_MAP_PATH = 'M 146.4,33.2 L 169.3,36.9 L 198.9,60.9 L 218.5,81.2 L 220.2,107.0 L 212.0,123.6 L 218.5,138.4 L 238.2,158.7 L 236.6,180.8 L 254.6,186.4 L 284.1,203.0 L 316.9,212.2 L 349.7,225.1 L 369.3,219.6 L 375.9,201.1 L 382.5,214.1 L 407.0,221.4 L 433.3,219.6 L 451.3,203.0 L 477.5,182.7 L 510.3,195.6 L 516.9,214.1 L 485.7,234.3 L 475.9,263.9 L 454.6,278.6 L 449.7,308.2 L 436.6,286.0 L 433.3,269.4 L 418.5,280.5 L 436.6,258.3 L 398.9,251.0 L 395.6,234.3 L 379.2,245.4 L 379.2,269.4 L 382.5,298.9 L 369.3,315.5 L 351.3,317.4 L 349.7,334.0 L 321.8,354.3 L 302.1,376.4 L 289.0,389.3 L 269.3,411.5 L 241.5,424.4 L 236.6,453.9 L 239.8,474.2 L 231.6,500.1 L 233.3,525.9 L 223.4,544.3 L 205.4,555.4 L 193.9,566.5 L 184.1,559.1 L 172.6,533.3 L 166.1,507.4 L 149.7,477.9 L 138.2,442.9 L 128.4,420.7 L 120.2,387.5 L 116.9,363.5 L 116.9,339.5 L 112.0,315.5 L 98.9,326.6 L 85.7,334.0 L 64.4,317.4 L 54.6,302.6 L 74.3,293.4 L 56.2,295.2 L 46.4,278.6 L 54.6,265.7 L 89.0,262.0 L 77.5,239.9 L 64.4,219.6 L 77.5,201.1 L 108.7,180.8 L 134.9,158.7 L 144.8,132.9 L 154.6,116.3 L 139.8,97.8 L 133.3,81.2 L 139.8,66.4 L 128.4,48.0 Z';

  const CITY_COORDS = {
    ludhiana:   { label: 'Ludhiana',   x: 167.0, y: 145.8, lat: 30.90, lon: 75.86, labelPos: 'left' },
    chandigarh: { label: 'Chandigarh', x: 182.1, y: 148.9, lat: 30.73, lon: 76.78, labelPos: 'right' },
    delhi:      { label: 'Delhi',      x: 189.2, y: 188.0, lat: 28.61, lon: 77.21, labelPos: 'right' },
    gurugram:   { label: 'Gurugram',   x: 186.2, y: 190.8, lat: 28.46, lon: 77.03, labelPos: 'left' },
    jaipur:     { label: 'Jaipur',     x: 165.9, y: 219.4, lat: 26.91, lon: 75.79, labelPos: 'left' },
    lucknow:    { label: 'Lucknow',    x: 250.3, y: 220.5, lat: 26.85, lon: 80.95, labelPos: 'top' },
    ahmedabad:  { label: 'Ahmedabad',  x: 113.1, y: 291.2, lat: 23.02, lon: 72.57, labelPos: 'left' },
    indore:     { label: 'Indore',     x: 167.0, y: 296.7, lat: 22.72, lon: 75.86, labelPos: 'top' },
    surat:      { label: 'Surat',      x: 117.4, y: 325.3, lat: 21.17, lon: 72.83, labelPos: 'left' },
    nagpur:     { label: 'Nagpur',     x: 220.0, y: 325.7, lat: 21.15, lon: 79.09, labelPos: 'right' },
    kolkata:    { label: 'Kolkata',    x: 372.0, y: 299.5, lat: 22.57, lon: 88.36, labelPos: 'top' },
    mumbai:     { label: 'Mumbai',     x: 118.2, y: 363.9, lat: 19.08, lon: 72.88, labelPos: 'left' },
    pune:       { label: 'Pune',       x: 134.3, y: 374.2, lat: 18.52, lon: 73.86, labelPos: 'right' },
    hyderabad:  { label: 'Hyderabad',  x: 210.2, y: 395.1, lat: 17.39, lon: 78.49, labelPos: 'right' },
    chennai:    { label: 'Chennai',    x: 239.3, y: 474.6, lat: 13.08, lon: 80.27, labelPos: 'right' },
    bengaluru:  { label: 'Bengaluru',  x: 195.4, y: 476.6, lat: 12.97, lon: 77.59, labelPos: 'left' }
  };

  const BG_CORRIDORS = [
    ['ludhiana', 'delhi'], ['delhi', 'jaipur'], ['jaipur', 'ahmedabad'],
    ['ahmedabad', 'mumbai'], ['mumbai', 'pune'], ['pune', 'bengaluru'],
    ['bengaluru', 'chennai'], ['delhi', 'lucknow'], ['lucknow', 'kolkata'],
    ['nagpur', 'hyderabad'], ['hyderabad', 'bengaluru'], ['indore', 'nagpur']
  ];

  const GPS_BASE_PROGRESS = { t_1: 0.62, t_2: 0.38, t_3: 0.71, t_4: 0.44, t_5: 0.55, t_6: 0.76 };
  const gpsProgress = {};
  let gpsInterval = null;

  function cityCoord(cityStr) {
    const raw = String(cityStr || '').split(',')[0].trim();
    const key = raw.toLowerCase();
    if (CITY_COORDS[key]) return CITY_COORDS[key];
    for (const [k, v] of Object.entries(CITY_COORDS)) {
      if (key && (key.includes(k) || k.includes(key))) return v;
    }
    const keys = Object.keys(CITY_COORDS);
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    const base = CITY_COORDS[keys[h % keys.length]];
    return { ...base, label: raw || base.label };
  }

  function routeDistanceKm(a, b) {
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return Math.max(145, Math.round(6371 * 2 * Math.asin(Math.sqrt(h)) * 1.18));
  }

  function gpsRouteGeometry(truck, progress) {
    const a = cityCoord(truck.fromCity);
    let b = cityCoord(truck.toCity);
    if (a.x === b.x && a.y === b.y) {
      b = { ...b, x: b.x + 28, y: b.y - 18, lat: b.lat + 0.8, lon: b.lon + 1.2 };
    }
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const bend = Math.min(48, Math.max(20, dist * 0.22));
    const cx = (a.x + b.x) / 2 - (dy / dist) * bend;
    const cy = (a.y + b.y) / 2 + (dx / dist) * bend;

    const t = Math.max(0.05, Math.min(0.95, progress));
    const lerp = (p, q, u) => ({ x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u });
    const m1 = lerp(a, { x: cx, y: cy }, t);
    const m2 = lerp({ x: cx, y: cy }, b, t);
    const pos = lerp(m1, m2, t);
    const tanX = m2.x - m1.x;
    const tanY = m2.y - m1.y;
    const facing = tanX < -1.5 ? -1 : 1;
    const rawTilt = Math.atan2(tanY, Math.max(8, Math.abs(tanX))) * (180 / Math.PI);
    const tilt = Math.max(-10, Math.min(10, rawTilt));

    const totalKm = routeDistanceKm(a, b);
    const coveredKm = Math.round(totalKm * t);
    const remKm = Math.max(0, totalKm - coveredKm);
    const lat = (a.lat + (b.lat - a.lat) * t).toFixed(2);
    const lon = (a.lon + (b.lon - a.lon) * t).toFixed(2);

    return {
      a, b, cx, cy, pos, t, facing, tilt, totalKm, coveredKm, remKm, lat, lon,
      dFull: `M ${a.x.toFixed(1)},${a.y.toFixed(1)} Q ${cx.toFixed(1)},${cy.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`,
      dDone: `M ${a.x.toFixed(1)},${a.y.toFixed(1)} Q ${m1.x.toFixed(1)},${m1.y.toFixed(1)} ${pos.x.toFixed(1)},${pos.y.toFixed(1)}`,
      dLeft: `M ${pos.x.toFixed(1)},${pos.y.toFixed(1)} Q ${m2.x.toFixed(1)},${m2.y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`
    };
  }

  function progressForTruck(truck, idx) {
    if (gpsProgress[truck.id] == null) {
      gpsProgress[truck.id] = GPS_BASE_PROGRESS[truck.id] ?? (0.28 + ((idx * 19) % 45) / 100);
    }
    return gpsProgress[truck.id];
  }

  function shortCity(cityStr) {
    return String(cityStr || '').split(',')[0].trim() || 'India';
  }

  function gpsTrucksFor(user) {
    const mine = user.role === 'transporter' ? trucksOf(user.id) : [];
    return mine.length ? [...mine] : listedTrucks();
  }

  function speedFor(idx, tickOffset = 0) {
    return Math.round(58 + Math.sin(tickOffset * 0.7 + idx * 1.9) * 8);
  }

  function formatEta(remKm, speed) {
    const mins = Math.max(18, Math.round((remKm / Math.max(35, speed)) * 60));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
  }

  const GMAPS_KEY_STORAGE = 'jgrl_gmaps_key';
  const gmapsSdk = {
    status: 'idle',
    key: '',
    map: null,
    doneLine: null,
    leftLine: null,
    origMarker: null,
    destMarker: null,
    truckOverlay: null,
    mountedTruckId: null,
    mountedEl: null
  };
  let vecDrag = null;

  const getGmapsKey = () => {
    try { return (localStorage.getItem(GMAPS_KEY_STORAGE) || '').trim(); } catch { return ''; }
  };
  const setGmapsKey = (val) => {
    try {
      const clean = String(val || '').trim();
      if (clean) localStorage.setItem(GMAPS_KEY_STORAGE, clean);
      else localStorage.removeItem(GMAPS_KEY_STORAGE);
    } catch { /* ignore */ }
  };

  function googleEmbedUrl(truck, geom) {
    if (ui.gpsEmbedView === 'route') {
      return `https://maps.google.com/maps?saddr=${encodeURIComponent(truck.fromCity)}&daddr=${encodeURIComponent(truck.toCity)}&z=${ui.gpsZoom}&output=embed`;
    }
    return `https://maps.google.com/maps?q=${geom.lat},${geom.lon}&z=${ui.gpsZoom}&output=embed`;
  }

  function clampedVectorViewBox(zoom = ui.gpsVecZoom, x = ui.gpsVecX, y = ui.gpsVecY) {
    const z = Math.max(1, Math.min(5, zoom));
    const w = 560 / z;
    const h = 600 / z;
    const cx = Math.max(0, Math.min(560 - w, x));
    const cy = Math.max(0, Math.min(600 - h, y));
    ui.gpsVecZoom = +z.toFixed(2);
    ui.gpsVecX = +cx.toFixed(2);
    ui.gpsVecY = +cy.toFixed(2);
    return { x: ui.gpsVecX, y: ui.gpsVecY, w: +w.toFixed(2), h: +h.toFixed(2) };
  }

  function applyVectorZoom() {
    const svg = $('.india-map');
    const vb = clampedVectorViewBox();
    if (svg) svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    const badge = $('#gpsZoomBadge');
    if (badge && ui.gpsMode === 'vector') badge.textContent = `${ui.gpsVecZoom.toFixed(1)}×`;
    const user = currentUser();
    if (user && ui.route === 'gps' && ui.gpsMode === 'vector') {
      const list = gpsTrucksFor(user);
      const selIdx = Math.max(0, list.findIndex((t) => t.id === ui.gpsTruckId));
      const active = list[selIdx] || list[0];
      if (active) updateGpsDom(active, selIdx);
    }
  }

  function fitVectorRoute(geom) {
    const minX = Math.min(geom.a.x, geom.b.x, geom.cx) - 70;
    const maxX = Math.max(geom.a.x, geom.b.x, geom.cx) + 70;
    const minY = Math.min(geom.a.y, geom.b.y, geom.cy) - 75;
    const maxY = Math.max(geom.a.y, geom.b.y, geom.cy) + 75;
    const spanW = Math.max(120, maxX - minX);
    const spanH = Math.max(130, maxY - minY);
    const z = Math.max(1, Math.min(4.2, Math.min(560 / spanW, 600 / spanH)));
    const w = 560 / z;
    const h = 600 / z;
    const cx = (minX + maxX) / 2 - w / 2;
    const cy = (minY + maxY) / 2 - h / 2;
    clampedVectorViewBox(z, cx, cy);
    applyVectorZoom();
  }

  function googleSdkLatLngPoints(truck, progress) {
    const a = cityCoord(truck.fromCity);
    const b = cityCoord(truck.toCity);
    const t = Math.max(0.05, Math.min(0.95, progress));
    const midLat = (a.lat + b.lat) / 2 + 0.35;
    const midLon = (a.lon + b.lon) / 2 - 0.35;
    const lerp = (u, v, s) => u + (v - u) * s;
    const pt = (s) => {
      const m1Lat = lerp(a.lat, midLat, s), m1Lon = lerp(a.lon, midLon, s);
      const m2Lat = lerp(midLat, b.lat, s), m2Lon = lerp(midLon, b.lon, s);
      return { lat: lerp(m1Lat, m2Lat, s), lng: lerp(m1Lon, m2Lon, s) };
    };
    const done = [];
    const left = [];
    for (let i = 0; i <= 16; i++) done.push(pt((t * i) / 16));
    for (let i = 0; i <= 16; i++) left.push(pt(t + ((1 - t) * i) / 16));
    return { a, b, cur: pt(t), done, left };
  }

  function ensureGmapsSdkLoaded(key) {
    if (window.google && window.google.maps) {
      gmapsSdk.status = 'ready';
      gmapsSdk.key = key;
      mountGmapsSdkMap();
      return;
    }
    if (gmapsSdk.status === 'loading' && gmapsSdk.key === key) return;
    gmapsSdk.status = 'loading';
    gmapsSdk.key = key;
    window.__jgrlGmapsReady = () => {
      gmapsSdk.status = 'ready';
      if (ui.route === 'gps' && ui.gpsMode === 'google') mountGmapsSdkMap();
    };
    window.gm_authFailure = () => {
      gmapsSdk.status = 'error';
      toast('Google Maps rejected the API key. Switching to keyless embed.', 'alert');
      setGmapsKey('');
      renderApp();
    };
    const old = $('#jgrlGmapsScript');
    if (old) old.remove();
    const s = document.createElement('script');
    s.id = 'jgrlGmapsScript';
    s.async = true;
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&callback=__jgrlGmapsReady`;
    s.onerror = () => {
      gmapsSdk.status = 'error';
      toast('Could not load Google Maps JavaScript API.', 'alert');
    };
    document.head.appendChild(s);
  }

  function mountGmapsSdkMap() {
    const canvas = $('#gpsGmapCanvas');
    if (!canvas || !(window.google && window.google.maps)) return;
    const user = currentUser();
    if (!user) return;
    const list = gpsTrucksFor(user);
    const selIdx = Math.max(0, list.findIndex((t) => t.id === ui.gpsTruckId));
    const active = list[selIdx] || list[0];
    if (!active) return;

    const pts = googleSdkLatLngPoints(active, progressForTruck(active, selIdx));
    const gm = window.google.maps;

    if (!gmapsSdk.map || gmapsSdk.mountedEl !== canvas) {
      gmapsSdk.mountedEl = canvas;
      gmapsSdk.map = new gm.Map(canvas, {
        center: pts.cur,
        zoom: ui.gpsZoom,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        zoomControl: false,
        styles: [
          { elementType: 'geometry', stylers: [{ saturation: -100 }] },
          { elementType: 'labels.icon', stylers: [{ saturation: -100 }] },
          { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#bdbdbd' }] },
          { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#1a1a1a' }] }
        ]
      });
      gmapsSdk.map.addListener('zoom_changed', () => {
        const z = gmapsSdk.map.getZoom();
        if (typeof z === 'number' && z !== ui.gpsZoom) {
          ui.gpsZoom = z;
          const badge = $('#gpsZoomBadge');
          if (badge && ui.gpsMode === 'google') badge.textContent = `Z${ui.gpsZoom}`;
        }
      });
      gmapsSdk.doneLine = new gm.Polyline({
        map: gmapsSdk.map,
        path: pts.done,
        strokeColor: '#0a0a0a',
        strokeOpacity: 1,
        strokeWeight: 4.5
      });
      gmapsSdk.leftLine = new gm.Polyline({
        map: gmapsSdk.map,
        path: pts.left,
        strokeOpacity: 0,
        icons: [{
          icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.9, strokeColor: '#0a0a0a', scale: 3 },
          offset: '0',
          repeat: '14px'
        }]
      });
      gmapsSdk.origMarker = new gm.Marker({ map: gmapsSdk.map, position: { lat: pts.a.lat, lng: pts.a.lon }, title: pts.a.label });
      gmapsSdk.destMarker = new gm.Marker({ map: gmapsSdk.map, position: { lat: pts.b.lat, lng: pts.b.lon }, title: pts.b.label });

      class ToyTruckOverlay extends gm.OverlayView {
        constructor(pos) { super(); this.pos = new gm.LatLng(pos.lat, pos.lng); this.div = null; }
        onAdd() {
          const d = document.createElement('div');
          d.className = 'gmap-toy-pin';
          d.innerHTML = `<svg width="48" height="30" viewBox="-22 -20 48 28">${toyTruckInnerSVG(1, 0, ui.gpsLive ? '' : ' is-paused')}</svg>`;
          this.div = d;
          this.getPanes().floatPane.appendChild(d);
        }
        draw() {
          if (!this.div) return;
          const proj = this.getProjection();
          if (!proj) return;
          const px = proj.fromLatLngToDivPixel(this.pos);
          if (px) {
            this.div.style.left = `${px.x}px`;
            this.div.style.top = `${px.y}px`;
          }
        }
        updatePos(pos) {
          this.pos = new gm.LatLng(pos.lat, pos.lng);
          this.draw();
        }
        onRemove() {
          if (this.div && this.div.parentNode) this.div.parentNode.removeChild(this.div);
          this.div = null;
        }
      }
      gmapsSdk.truckOverlay = new ToyTruckOverlay(pts.cur);
      gmapsSdk.truckOverlay.setMap(gmapsSdk.map);
      gmapsSdk.mountedTruckId = active.id;
    } else if (gmapsSdk.mountedTruckId !== active.id) {
      gmapsSdk.mountedTruckId = active.id;
      const bounds = new gm.LatLngBounds();
      bounds.extend({ lat: pts.a.lat, lng: pts.a.lon });
      bounds.extend({ lat: pts.b.lat, lng: pts.b.lon });
      gmapsSdk.map.fitBounds(bounds, 56);
    }

    if (gmapsSdk.doneLine) gmapsSdk.doneLine.setPath(pts.done);
    if (gmapsSdk.leftLine) gmapsSdk.leftLine.setPath(pts.left);
    if (gmapsSdk.origMarker) gmapsSdk.origMarker.setPosition({ lat: pts.a.lat, lng: pts.a.lon });
    if (gmapsSdk.destMarker) gmapsSdk.destMarker.setPosition({ lat: pts.b.lat, lng: pts.b.lon });
    if (gmapsSdk.truckOverlay) gmapsSdk.truckOverlay.updatePos(pts.cur);
  }

  function toyTruckInnerSVG(scaleFactor = 1, tilt = 0, pausedCls = '') {
    return `<ellipse cx="0" cy="4.2" rx="17.5" ry="4" fill="rgba(10,10,10,0.22)"/>
      <g id="gpsToyOrient" transform="scale(${scaleFactor} ${Math.abs(scaleFactor).toFixed(2)}) rotate(${Number(tilt).toFixed(1)})">
        <g class="gps-toy-body${pausedCls}">
          <polygon points="18,-9 28,-13 28,-2 18,-4" fill="rgba(10,10,10,0.09)"/>
          <rect x="-17" y="-16" width="22" height="13.5" rx="3.2" fill="#ffffff" stroke="#0a0a0a" stroke-width="2"/>
          <line x1="-11" y1="-15.5" x2="-11" y2="-3" stroke="rgba(10,10,10,0.16)" stroke-width="1"/>
          <line x1="-1" y1="-15.5" x2="-1" y2="-3" stroke="rgba(10,10,10,0.16)" stroke-width="1"/>
          <text x="-6" y="-7.2" text-anchor="middle" font-family="Inter, sans-serif" font-size="6.4" font-weight="600" fill="#0a0a0a" letter-spacing="-0.3">JG</text>
          <rect x="4.5" y="-6.2" width="3" height="2.4" fill="#0a0a0a"/>
          <path d="M 6.5,-13.5 H 14.5 C 17,-13.5 19,-11.2 19,-8.4 V -2.5 H 6.5 Z" fill="#0a0a0a"/>
          <path d="M 8.5,-11.7 H 13.8 C 15.6,-11.7 16.8,-10.2 17,-8.2 H 8.5 Z" fill="#ffffff"/>
          <circle cx="11.5" cy="-15" r="1.8" fill="#ffffff" stroke="#0a0a0a" stroke-width="1.3"/>
          <circle cx="-9.5" cy="-1.6" r="4.5" fill="#0a0a0a"/>
          <circle cx="-9.5" cy="-1.6" r="1.9" fill="#ffffff"/>
          <circle cx="12.5" cy="-1.6" r="4.5" fill="#0a0a0a"/>
          <circle cx="12.5" cy="-1.6" r="1.9" fill="#ffffff"/>
        </g>
      </g>`;
  }

  function openGmapsKeyModal() {
    const existing = getGmapsKey();
    openModal(`
      <div class="modal-card modal-card--sm" role="dialog" aria-modal="true" aria-label="Google Maps API key">
        <div class="modal-head">
          <div>
            <div class="eyebrow">Live GPS configuration</div>
            <h2>Google Maps JavaScript API</h2>
          </div>
          <button type="button" class="icon-btn icon-btn--plain" data-action="close-modal" aria-label="Close modal">${icon('x', 18)}</button>
        </div>
        <form data-form="gmaps-key" novalidate>
          <div class="modal-body">
            <p class="modal-copy">Keyless embed already displays real Google Maps with live coordinates &amp; directions. Add a Google Maps API key (stored only in this browser) to overlay dashed highway polylines and the animated <strong>JG</strong> toy truck directly on Google Maps.</p>
            <div class="field" style="margin-top:12px;">
              <label for="gmapsKeyInput">Google Maps API key <span class="optional">(AIza...)</span></label>
              <input id="gmapsKeyInput" name="key" class="input mono" type="text" value="${esc(existing)}" placeholder="Paste key or leave blank for keyless embed">
            </div>
            <div class="form-error" data-form-error hidden></div>
          </div>
          <div class="modal-foot">
            ${existing ? '<button type="button" class="btn btn--ghost" data-action="gps-key-clear">Use keyless embed</button>' : ''}
            <button type="button" class="btn btn--outline" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn btn--primary">Save key</button>
          </div>
        </form>
      </div>`);
  }

  function updateGpsDom(truck, idx) {
    const t = progressForTruck(truck, idx);
    const g = gpsRouteGeometry(truck, t);
    const speed = speedFor(idx, Date.now() / 1100);
    const pct = Math.round(g.t * 100);
    const toyScale = +(1.12 / Math.pow(ui.gpsVecZoom || 1, 0.45)).toFixed(2);

    const pDone = $('#gpsPathDone');
    const pLeft = $('#gpsPathLeft');
    const toy = $('#gpsToyTruck');
    const orient = $('#gpsToyOrient');
    if (pDone) pDone.setAttribute('d', g.dDone);
    if (pLeft) pLeft.setAttribute('d', g.dLeft);
    if (toy) toy.setAttribute('transform', `translate(${g.pos.x.toFixed(1)} ${g.pos.y.toFixed(1)})`);
    if (orient) orient.setAttribute('transform', `scale(${(g.facing * toyScale).toFixed(2)} ${toyScale}) rotate(${g.tilt.toFixed(1)})`);

    if (ui.gpsMode === 'google' && getGmapsKey() && gmapsSdk.status === 'ready') {
      const pts = googleSdkLatLngPoints(truck, t);
      if (gmapsSdk.doneLine) gmapsSdk.doneLine.setPath(pts.done);
      if (gmapsSdk.leftLine) gmapsSdk.leftLine.setPath(pts.left);
      if (gmapsSdk.truckOverlay) gmapsSdk.truckOverlay.updatePos(pts.cur);
    }

    const sp = $('#gpsSpeed');
    const pr = $('#gpsProgress');
    const eta = $('#gpsEta');
    const coords = $('#gpsCoords');
    const remEl = $('#gpsRemKm');
    const floatCoords = $('#gpsFloatCoords');
    if (sp) sp.textContent = `${ui.gpsLive ? speed : 0} km/h`;
    if (pr) pr.textContent = `${pct}%`;
    if (eta) eta.textContent = ui.gpsLive ? formatEta(g.remKm, speed) : 'Paused';
    if (coords) coords.textContent = `${g.lat}° N, ${g.lon}° E`;
    if (remEl) remEl.textContent = `${g.coveredKm} / ${g.totalKm} km`;
    if (floatCoords) floatCoords.textContent = `${g.lat}° N, ${g.lon}° E · ${ui.gpsLive ? `${speed} km/h` : 'Paused'} · ${pct}%`;

    const pctPill = document.querySelector(`[data-gps-pct="${truck.id}"]`);
    const barFill = document.querySelector(`[data-gps-bar="${truck.id}"]`);
    if (pctPill) pctPill.textContent = `${pct}%`;
    if (barFill) barFill.style.width = `${pct}%`;
  }

  function syncGpsLoop() {
    if (gpsInterval) {
      clearInterval(gpsInterval);
      gpsInterval = null;
    }
    const user = currentUser();
    if (!user || ui.route !== 'gps') return;

    if (ui.gpsMode === 'google') {
      const key = getGmapsKey();
      if (key) ensureGmapsSdkLoaded(key);
    }

    if (!ui.gpsLive) return;
    gpsInterval = setInterval(() => {
      const activeUser = currentUser();
      if (!activeUser || ui.route !== 'gps' || !ui.gpsLive) {
        clearInterval(gpsInterval);
        gpsInterval = null;
        return;
      }
      const list = gpsTrucksFor(activeUser);
      if (!list.length) return;
      list.forEach((tr, i) => {
        const cur = progressForTruck(tr, i);
        const next = cur >= 0.93 ? 0.08 : +(cur + 0.009).toFixed(4);
        gpsProgress[tr.id] = next;
      });
      const selIdx = Math.max(0, list.findIndex((t) => t.id === ui.gpsTruckId));
      const active = list[selIdx] || list[0];
      if (active) updateGpsDom(active, selIdx);
    }, 1100);
  }

  function gpsPage(user) {
    const trucks = gpsTrucksFor(user);
    if (!trucks.length) {
      return `
        <div class="page-head"><div>
          <div class="eyebrow">Fleet telemetry</div>
          <h1>Live GPS across India.</h1>
          <p class="page-desc">Add or browse a listed truck to inspect its real-time corridor position on the map.</p>
        </div></div>
        <div class="empty-state"><h3>No trucks on active corridors</h3><p>Listed trucks appear on the India map with live corridor telemetry.</p></div>`;
    }
    const selIdx = Math.max(0, trucks.findIndex((t) => t.id === ui.gpsTruckId));
    const active = trucks[selIdx] || trucks[0];
    ui.gpsTruckId = active.id;

    const g = gpsRouteGeometry(active, progressForTruck(active, selIdx));
    const speed = speedFor(selIdx, Date.now() / 1100);
    const pct = Math.round(g.t * 100);
    const pausedCls = ui.gpsLive ? '' : ' is-paused';
    const hasKey = Boolean(getGmapsKey());
    const vb = clampedVectorViewBox();
    const toyScale = +(1.12 / Math.pow(ui.gpsVecZoom || 1, 0.45)).toFixed(2);
    const vecToyHtml = `<g id="gpsToyTruck" transform="translate(${g.pos.x.toFixed(1)} ${g.pos.y.toFixed(1)})">
      <circle class="gps-radar-ring${pausedCls}" cx="0" cy="-2" r="15"/>
      <circle class="gps-radar-ring gps-radar-ring--2${pausedCls}" cx="0" cy="-2" r="15"/>
      ${toyTruckInnerSVG((g.facing * toyScale).toFixed(2), g.tilt, pausedCls)}
    </g>`;

    const bgCorridorSvg = BG_CORRIDORS.map(([fromK, toK]) => {
      const p = CITY_COORDS[fromK];
      const q = CITY_COORDS[toK];
      if (!p || !q) return '';
      return `<line class="gps-corridor" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`;
    }).join('');

    const majorCityKeys = ['ludhiana', 'delhi', 'jaipur', 'ahmedabad', 'mumbai', 'pune', 'nagpur', 'kolkata', 'hyderabad', 'bengaluru', 'chennai', 'chandigarh', 'indore', 'surat'];
    const cityDotsSvg = majorCityKeys.map((k) => {
      const c = CITY_COORDS[k];
      if (!c) return '';
      const isOrigin = c.label === g.a.label;
      const isDest = c.label === g.b.label;
      const activeNode = isOrigin || isDest;
      const dx = c.labelPos === 'left' ? -8 : c.labelPos === 'right' ? 8 : 0;
      const dy = c.labelPos === 'top' ? -9 : 3;
      const anchor = c.labelPos === 'left' ? 'end' : c.labelPos === 'right' ? 'start' : 'middle';
      return `<g class="${activeNode ? 'india-city--active' : ''}">
        ${activeNode ? `<circle class="india-city-ring" cx="${c.x}" cy="${c.y}" r="6.5"/>` : ''}
        <circle class="india-city-dot" cx="${c.x}" cy="${c.y}" r="${activeNode ? 3.2 : 2.3}"/>
        <text class="india-city-label" x="${(c.x + dx).toFixed(1)}" y="${(c.y + dy).toFixed(1)}" text-anchor="${anchor}">${esc(c.label)}</text>
      </g>`;
    }).join('');

    const zoomBadgeText = ui.gpsMode === 'google' ? `Z${ui.gpsZoom}` : `${ui.gpsVecZoom.toFixed(1)}×`;

    const mapStageBody = ui.gpsMode === 'google'
      ? `<div class="gmap-wrap">
          ${hasKey
            ? `<div id="gpsGmapCanvas" class="gmap-canvas" role="region" aria-label="Live Google Maps fleet tracking canvas"></div>`
            : `<iframe id="gpsGmapFrame" class="gmap-frame" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${googleEmbedUrl(active, g)}" title="Google Maps live tracking for ${esc(active.title)}"></iframe>`
          }
          <div class="gmap-float">
            <span class="gmap-float__toy" aria-hidden="true">
              <svg width="34" height="20" viewBox="-20 -18 42 24">
                <rect x="-17" y="-16" width="22" height="13.5" rx="3.2" fill="#ffffff" stroke="#ffffff" stroke-width="1.2"/>
                <text x="-6" y="-7.2" text-anchor="middle" font-family="Inter, sans-serif" font-size="6.4" font-weight="600" fill="#0a0a0a">JG</text>
                <path d="M 6.5,-13.5 H 14.5 C 17,-13.5 19,-11.2 19,-8.4 V -2.5 H 6.5 Z" fill="#ffffff"/>
                <path d="M 8.5,-11.7 H 13.8 C 15.6,-11.7 16.8,-10.2 17,-8.2 H 8.5 Z" fill="#0a0a0a"/>
                <circle cx="-9.5" cy="-1.6" r="3.6" fill="#0a0a0a" stroke="#ffffff" stroke-width="1.4"/>
                <circle cx="12.5" cy="-1.6" r="3.6" fill="#0a0a0a" stroke="#ffffff" stroke-width="1.4"/>
              </svg>
            </span>
            <div class="gmap-float__meta">
              <strong id="gpsFloatCoords">${g.lat}° N, ${g.lon}° E · ${ui.gpsLive ? `${speed} km/h` : 'Paused'} · ${pct}%</strong>
              <span>${hasKey ? 'Google Maps JS SDK · Custom route & toy truck' : `Google Maps (${ui.gpsEmbedView === 'route' ? 'Highway route' : 'Live truck pin'})`}</span>
            </div>
            <div class="gmap-float__btns">
              ${!hasKey ? `<button class="gmap-float__btn" type="button" data-action="gps-embed-view">${ui.gpsEmbedView === 'route' ? 'Live pin' : 'Route view'}</button>` : ''}
              <button class="gmap-float__btn" type="button" data-action="gps-recenter">Center</button>
              <button class="gmap-float__btn" type="button" data-action="gps-key-open">${hasKey ? 'API key' : 'Add key'}</button>
            </div>
          </div>
        </div>`
      : `<div class="india-map-wrap" id="indiaMapWrap">
          <svg class="india-map" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" role="img" aria-label="Zoomable map of India showing simulated live truck GPS location and route path">
            <path class="india-land" d="${INDIA_MAP_PATH}"/>
            ${bgCorridorSvg}
            <path class="gps-route-bg" d="${g.dFull}"/>
            <path id="gpsPathDone" class="gps-route-done" d="${g.dDone}"/>
            <path id="gpsPathLeft" class="gps-route-left${pausedCls}" d="${g.dLeft}"/>
            ${cityDotsSvg}
            ${vecToyHtml}
          </svg>
          <span class="gps-vec-hint">Scroll to zoom · Drag to pan</span>
        </div>`;

    return `
      <div class="page-head">
        <div>
          <div class="eyebrow">India corridor tracker</div>
          <h1>Live GPS tracking.</h1>
          <p class="page-desc">Track any fleet vehicle on real Google Maps or switch to the zoomable India Toy-Truck corridor view.</p>
        </div>
        ${user.role === 'customer' && !isKycApproved(user) ? `<div class="page-actions"><button class="btn btn--primary" type="button" data-action="nav" data-route="verification">${icon('idcard', 16)} Verify KYC to book</button></div>` : ''}
      </div>

      <section class="gps-layout">
        <div class="gps-map-card">
          <div class="gps-stage">
            <div class="gps-hud">
              <div class="gps-hud__info">
                <span class="gps-live-pill${pausedCls}">
                  <span class="gps-live-pill__dot"></span>
                  ${ui.gpsLive ? 'Live telemetry · India' : 'Tracking paused'}
                </span>
                <div class="gps-hud__title">${esc(active.title)}</div>
                <div class="gps-hud__route">
                  <span class="mono">${esc(active.rcNumber)}</span>
                  <span>·</span>
                  <span class="gps-route-inline">${esc(shortCity(active.fromCity))} ${icon('arrowRight', 13)} ${esc(shortCity(active.toCity))}</span>
                  <span>·</span>
                  <span>${esc(active.bodyType)}</span>
                </div>
              </div>
              <div class="gps-hud__actions">
                <button class="btn btn--outline btn--sm" type="button" data-action="gps-toggle">
                  ${ui.gpsLive ? 'Pause live feed' : 'Resume live feed'}
                </button>
              </div>
            </div>

            <div class="gps-toolbar">
              <div class="gps-seg" role="tablist" aria-label="Map view mode">
                <button class="gps-seg__btn${ui.gpsMode === 'google' ? ' is-active' : ''}" type="button" data-action="gps-mode" data-mode="google" role="tab" aria-selected="${ui.gpsMode === 'google'}">Google Maps</button>
                <button class="gps-seg__btn${ui.gpsMode === 'vector' ? ' is-active' : ''}" type="button" data-action="gps-mode" data-mode="vector" role="tab" aria-selected="${ui.gpsMode === 'vector'}">Toy-Truck Route</button>
              </div>
              <div class="gps-zoom-bar">
                <div class="gps-zoom-pill">
                  <button class="gps-zoom-btn" type="button" data-action="gps-zoom-out" aria-label="Zoom out">−</button>
                  <span class="gps-zoom-val" id="gpsZoomBadge">${zoomBadgeText}</span>
                  <button class="gps-zoom-btn" type="button" data-action="gps-zoom-in" aria-label="Zoom in">+</button>
                </div>
                <button class="btn btn--outline btn--sm" type="button" data-action="gps-fit">Fit route</button>
                <button class="btn btn--ghost btn--sm" type="button" data-action="gps-zoom-reset">Reset</button>
              </div>
            </div>

            ${mapStageBody}

            <div class="gps-legend" style="margin-top:8px;">
              <div class="gps-legend__items">
                <span class="gps-legend__item"><span class="gps-swatch"></span> Covered corridor</span>
                <span class="gps-legend__item"><span class="gps-swatch gps-swatch--dash"></span> Remaining route</span>
              </div>
              <span>${ui.gpsMode === 'google' ? 'Google Maps · Zoom &amp; pan enabled' : 'Vector India · 1×–5× zoom &amp; pan'}</span>
            </div>
          </div>

          <div class="gps-telemetry">
            <div class="gps-stat">
              <span>Live speed</span>
              <strong id="gpsSpeed">${ui.gpsLive ? speed : 0} km/h</strong>
              <small>${ui.gpsLive ? 'Cruising NH corridor' : 'Feed paused'}</small>
            </div>
            <div class="gps-stat">
              <span>Route progress</span>
              <strong id="gpsProgress">${pct}%</strong>
              <small id="gpsRemKm">${g.coveredKm} / ${g.totalKm} km</small>
            </div>
            <div class="gps-stat">
              <span>Est. arrival</span>
              <strong id="gpsEta">${ui.gpsLive ? formatEta(g.remKm, speed) : 'Paused'}</strong>
              <small>To ${esc(shortCity(active.toCity))}</small>
            </div>
            <div class="gps-stat">
              <span>Coordinates</span>
              <strong id="gpsCoords" class="mono">${g.lat}° N, ${g.lon}° E</strong>
              <small>${esc(shortCity(active.fromCity))} origin</small>
            </div>
          </div>
        </div>

        <aside class="gps-rail">
          <div class="gps-rail-head">
            <h3>Active fleet (${trucks.length})</h3>
            <span>Tap to track</span>
          </div>
          <div class="gps-list">
            ${trucks.map((t, i) => {
              const isAct = t.id === active.id;
              const p = Math.round(progressForTruck(t, i) * 100);
              const km = routeDistanceKm(cityCoord(t.fromCity), cityCoord(t.toCity));
              return `
                <button class="gps-item${isAct ? ' is-active' : ''}" type="button" data-action="gps-select" data-id="${esc(t.id)}">
                  <div class="gps-item__top">
                    <span class="gps-item__plate">${esc(t.rcNumber)}</span>
                    <span class="gps-item__pct" data-gps-pct="${esc(t.id)}">${p}%</span>
                  </div>
                  <div class="gps-item__title">${esc(t.title)}</div>
                  <div class="gps-item__route">${esc(shortCity(t.fromCity))} ${icon('arrowRight', 13)} ${esc(shortCity(t.toCity))}</div>
                  <div class="gps-item__bar"><span class="gps-item__fill" data-gps-bar="${esc(t.id)}" style="width:${p}%"></span></div>
                  <div class="gps-item__meta">
                    <span>${esc(t.bodyType)} · ${t.capacity}T</span>
                    <span>${km} km corridor</span>
                  </div>
                </button>`;
            }).join('')}
          </div>
        </aside>
      </section>`;
  }

  function extCtx() {
    return {
      state, ui, esc, fmtINR: fmtMoney, fmtDate, shortCity, icon, tagHTML,
      customers, pendingKycCount, notificationsFor, relTime: timeAgo, toast,
      openModal, navigate, commit, renderApp, currentUser, trucksOf,
      adminVerificationBody: adminVerificationPage,
      openDocModal: (src, title, sub) => openModal(`
        <div class="modal-card doc-modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
          <div class="doc-modal__bar">
            <div><strong>${esc(title)}</strong><span>${esc(sub || 'Demo document')}</span></div>
            <button type="button" class="icon-btn icon-btn--sm icon-btn--plain" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
          </div>
          <div class="doc-modal__img"><img src="${esc(src)}" alt="${esc(title)}"></div>
          <div class="doc-modal__foot">${icon('info', 14)}<span>Preview stored in browser session.</span></div>
        </div>`)
    };
  }

  function contentView(user) {
    if (window.JGRLViews) {
      const extHtml = window.JGRLViews.renderRoute(ui.route, user, extCtx());
      if (extHtml != null) return extHtml;
    }
    switch (ui.route) {
      case 'overview': return user.role === 'transporter' ? transporterOverview(user) : user.role === 'admin' ? adminOverview(user) : customerOverview(user);
      case 'browse': return customerBrowse(user);
      case 'my-bids': return customerBidsPage(user);
      case 'gps': return gpsPage(user);
      case 'verification': return user.role === 'customer' ? customerVerificationPage(user) : adminVerificationPage(user);
      case 'fleet': return transporterFleetPage(user);
      case 'add-truck': return transporterTruckFormPage(user);
      case 'requests': return transporterRequestsPage(user);
      case 'customers': return adminCustomersPage(user);
      case 'transporters': return adminTransportersPage(user);
      case 'bids': return adminBidsPage(user);
      default: return '';
    }
  }

  /* ==========================================================================
     SHARED VIEW PIECES
     ========================================================================== */
  function pageHead({ eyebrow, title, desc = '', actions = '' }) {
    return `<div class="page-head">
      <div class="page-head__main">
        <div class="eyebrow">${eyebrow}</div>
        <h1>${title}</h1>
        ${desc ? `<p class="page-desc">${desc}</p>` : ''}
      </div>
      ${actions ? `<div class="page-actions">${actions}</div>` : ''}
    </div>`;
  }

  function bidStatusTag(status) {
    if (status === 'pending') return tagHTML('Awaiting response', { variant: 'pending', dot: true });
    if (status === 'accepted') return tagHTML('Accepted', { variant: 'solid', iconName: 'check' });
    if (status === 'declined') return tagHTML('Not accepted', { variant: 'danger' });
    if (status === 'withdrawn') return tagHTML('Withdrawn', { variant: 'muted' });
    return tagHTML(status, { variant: 'muted' });
  }
  function truckStatusTag(truck) {
    return truck.status === 'booked' ? tagHTML('Booked', { variant: 'booked', iconName: 'lock' }) : tagHTML('Available', { variant: 'available', dot: true });
  }
  function declineReasonText(bid) {
    if (bid.declinedReason === 'other_truck_taken') return 'Closed because you confirmed another truck.';
    if (bid.declinedReason === 'transporter_declined') return 'The transporter passed on this bid.';
    return 'The transporter chose another bid for this truck.';
  }

  function featureTilesHTML() {
    const items = [
      ['search', 'Browse every truck', 'Full papers, photos, capacity and base fare — all before you bid.'],
      ['gavel', 'Bid your fare', 'Offer a fair price for the trip and revise it any time until it is accepted.'],
      ['checkCircle', 'Get assigned', 'When a transporter accepts, you earn Verified+ and Truck taken tags.']
    ];
    return `<div class="feature-grid">${items.map(([ic, t, p]) => `<div class="feature-tile"><div class="feature-tile__icon">${icon(ic, 16)}</div><strong>${esc(t)}</strong><p>${esc(p)}</p></div>`).join('')}</div>`;
  }

  function lockedPreviewHTML() {
    return `<div class="locked-preview">${[1, 2, 3].map(() => `<div class="locked-tile"><div class="locked-tile__img">${icon('lock', 20)}</div><div class="locked-tile__lines"><i></i><i></i><i></i></div></div>`).join('')}</div>`;
  }

  function stepperHTML(user) {
    const s = user.kycStatus;
    const steps = [
      { label: 'Account created', desc: 'Mobile or Google sign-in complete', state: 'done' },
      { label: 'Aadhaar & contact details', desc: s === 'not_submitted' ? 'Not submitted yet' : `Submitted ${fmtShortDate(user.kyc?.submittedAt)}`, state: s === 'not_submitted' ? 'active' : 'done' },
      { label: 'Admin review', desc: s === 'pending' ? 'With Amit for review' : s === 'approved' ? `Approved ${fmtShortDate(user.kyc?.approvedAt)}` : s === 'rejected' ? 'Sent back for a fix' : 'Starts after submission', state: s === 'pending' ? 'active' : s === 'approved' ? 'done' : s === 'rejected' ? 'rejected' : 'waiting' },
      { label: 'Trucks unlocked', desc: s === 'approved' ? 'The load board is open' : 'Unlocks after approval', state: s === 'approved' ? 'done' : 'waiting' }
    ];
    return `<ol class="stepper">${steps.map((step) => {
      const ic = step.state === 'done' ? 'check' : step.state === 'active' ? 'clock' : step.state === 'rejected' ? 'alert' : 'lock';
      return `<li class="step is-${step.state}"><span class="step__dot">${icon(ic, 11)}</span><strong>${esc(step.label)}</strong><span>${esc(step.desc)}</span></li>`;
    }).join('')}</ol>`;
  }

  function kycHeroHTML(user) {
    const s = user.kycStatus;
    let title, body, cta;
    if (s === 'pending') {
      title = 'Your documents are <em>with Amit.</em>';
      body = 'Your Aadhaar and contact details are being reviewed. Trucks, fares and bidding unlock the moment you’re approved.';
      cta = `<button type="button" class="btn btn--light" data-action="nav" data-route="verification">View application ${icon('arrowRight', 15)}</button>`;
    } else if (s === 'rejected') {
      title = 'A small fix, and <em>you’re set.</em>';
      body = `Your application was sent back: “${user.kyc?.reviewNote || 'please review your details'}”. Update your details and resubmit for another look.`;
      cta = `<button type="button" class="btn btn--light" data-action="nav" data-route="verification">Update &amp; resubmit ${icon('arrowRight', 15)}</button>`;
    } else {
      title = 'Trucks unlock after <em>one quick check.</em>';
      body = 'Share your Aadhaar details and an alternate mobile number. Amit reviews every application before the load board opens.';
      cta = `<button type="button" class="btn btn--light" data-action="nav" data-route="verification">Complete KYC ${icon('arrowRight', 15)}</button>`;
    }
    return `<section class="kyc-hero" aria-label="Verification status">
      <div>
        <div class="eyebrow">${icon('shield', 13)} KYC verification</div>
        <h2>${title}</h2>
        <p>${esc(body)}</p>
        <div class="btn-row">${cta}</div>
      </div>
      ${stepperHTML(user)}
    </section>`;
  }

  function approvalUnlocks() {
    return `<div class="stack">
      <div class="feature-tile"><div class="feature-tile__icon">${icon('search', 16)}</div><strong>See every listed truck</strong><p>Photos, capacity, route and all five papers on each listing.</p></div>
      <div class="feature-tile"><div class="feature-tile__icon">${icon('gavel', 16)}</div><strong>Place and revise bids</strong><p>Name your fare and pickup date. The transporter is notified instantly.</p></div>
      <div class="feature-tile"><div class="feature-tile__icon">${icon('checkCircle', 16)}</div><strong>Earn Verified+ and Truck taken</strong><p>When a transporter accepts your bid, both tags appear on your profile.</p></div>
    </div>`;
  }

  function lockedPageHTML(user, kind) {
    const isBrowse = kind === 'browse';
    return `${pageHead({
      eyebrow: `Customer workspace <span class="sep">/</span> ${esc(fmtDate(todayISO()))}`,
      title: isBrowse ? 'Trucks on the <em>board.</em>' : 'Your bids &amp; <em>bookings.</em>',
      desc: isBrowse ? 'Live listings open up once your KYC is approved by the admin.' : 'Bidding opens up once your KYC is approved by the admin.'
    })}
    ${kycHeroHTML(user)}
    <div class="section-bar">
      <div><h2>${isBrowse ? 'What’s waiting <em>behind the lock.</em>' : 'What approval <em>unlocks.</em>'}</h2><p>${isBrowse ? 'Approved customers see live listings, papers, fares and bids.' : 'Three things become available the moment you’re approved.'}</p></div>
    </div>
    ${isBrowse ? lockedPreviewHTML() : featureTilesHTML()}`;
  }

  function truckCardHTML(truck, user) {
    const owner = ownerOf(truck);
    const ownerName = owner?.companyName || owner?.name || 'Transporter';
    const booked = truck.status === 'booked';
    const accepted = booked ? acceptedBidForTruck(truck.id) : null;
    const mine = Boolean(accepted && accepted.userId === user.id);
    const pending = pendingBidByUser(truck.id, user.id);
    let actions = '';
    if (booked) {
      actions = mine
        ? `<button type="button" class="btn btn--primary btn--sm" data-action="nav" data-route="my-bids">View booking</button>`
        : `<button type="button" class="btn btn--outline btn--sm" disabled>Booked</button>`;
    } else if (pending) {
      actions = `<button type="button" class="btn btn--primary btn--sm" data-action="open-bid" data-id="${esc(truck.id)}">Revise bid ${icon('edit', 13)}</button>`;
    } else {
      actions = `<button type="button" class="btn btn--primary btn--sm" data-action="open-bid" data-id="${esc(truck.id)}">Place bid ${icon('arrowUpRight', 14)}</button>`;
    }
    return `<article class="truck-card">
      <div class="truck-media${booked ? ' truck-media--booked' : ''}">
        <button type="button" class="truck-media__btn" data-action="view-truck" data-id="${esc(truck.id)}" aria-label="View ${esc(truck.title)}">
          <img src="${esc(truck.images?.[0] || '')}" alt="${esc(truck.title)}" loading="lazy">
        </button>
        <div class="truck-media__tags">
          ${tagHTML(truck.bodyType, { variant: 'paper' })}
          ${booked ? tagHTML(mine ? 'Truck taken' : 'Booked', { variant: 'solid' }) : tagHTML('Available', { variant: 'paper', dot: true })}
        </div>
      </div>
      <div class="truck-body">
        <div class="truck-title-row">
          <button type="button" class="truck-title-btn" data-action="view-truck" data-id="${esc(truck.id)}"><h3>${esc(truck.title)}</h3></button>
          <span class="plate">${esc(truck.rcNumber || '')}</span>
        </div>
        <div class="truck-route">${icon('pin', 14)}<span>${esc(truck.fromCity)} <span aria-hidden="true">→</span> ${esc(truck.toCity)}</span></div>
        <div class="truck-specs">
          <div><span>Capacity</span><strong>${esc(truck.capacity)} T</strong></div>
          <div><span>Wheels</span><strong>${esc(truck.wheels)}</strong></div>
          <div><span>Pickup from</span><strong>${esc(fmtShortDate(truck.availableFrom))}</strong></div>
        </div>
        <div class="truck-owner">${avatarHTML(ownerName, 'xs', toneFor(owner?.id || truck.transporterId))}<span>${esc(ownerName)}</span></div>
        ${pending ? `<div class="bid-strip"><span>Your bid <strong>${fmtMoney(pending.amount)}</strong> · Awaiting response</span><button type="button" class="bid-strip__withdraw" data-action="withdraw-bid" data-id="${esc(pending.id)}">Withdraw</button></div>` : ''}
        <div class="truck-foot">
          <div class="fare"><span>Base fare</span><strong>${fmtMoney(truck.baseFare)}</strong></div>
          ${actions}
        </div>
      </div>
    </article>`;
  }

  function bookingCardHTML(bid, user) {
    const truck = findTruck(bid.truckId);
    const owner = ownerOf(truck);
    if (!truck || !owner) return '';
    const ownerName = owner.companyName || owner.name;
    return `<section class="booking-card" aria-label="Confirmed booking">
      <div>
        <div class="tag-row">
          ${tagHTML('Verified+', { iconName: 'sparkle' })}
          ${tagHTML('Truck taken', { iconName: 'truck' })}
          ${tagHTML(`Booking ${bookingRef(bid)}`, { iconName: 'check' })}
        </div>
        <h2>Truck taken. <em>It’s yours.</em></h2>
        <p class="booking-card__lead">Your bid for the <strong>${esc(truck.title)}</strong> was accepted by ${esc(ownerName)}. Pickup is set for ${esc(fmtDate(bid.pickupDate))} — they’ll be expecting you.</p>
        <div class="booking-meta">
          <div><span>Route</span><strong>${esc(truck.fromCity)} → ${esc(truck.toCity)}</strong></div>
          <div><span>Pickup date</span><strong>${esc(fmtDate(bid.pickupDate))}</strong></div>
          <div><span>Accepted bid</span><strong>${fmtMoney(bid.amount)}</strong></div>
          <div><span>Transporter</span><strong>${esc(ownerName)}</strong></div>
          <div><span>Contact</span><strong>${esc(fmtMobile(owner.phone))}</strong></div>
          <div><span>Vehicle</span><strong>${esc(truck.rcNumber || '—')}</strong></div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn--light btn--sm" data-action="nav" data-route="my-bids">View booking details ${icon('arrowRight', 14)}</button>
        </div>
      </div>
      <div class="booking-card__media">
        <img src="${esc(truck.images?.[0] || '')}" alt="${esc(truck.title)}">
        <div class="booking-card__stamp">
          ${tagHTML('Verified+', { iconName: 'sparkle' })}
          ${tagHTML('Truck taken', { iconName: 'truck' })}
        </div>
      </div>
    </section>`;
  }

  /* ==========================================================================
     OVERVIEWS
     ========================================================================== */
  function transporterOverview(user) {
    const fleet = trucksOf(user.id);
    const ids = new Set(fleet.map((t) => t.id));
    const myBids = state.bids.filter((b) => ids.has(b.truckId));
    const pending = myBids.filter((b) => b.status === 'pending').sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const accepted = myBids.filter((b) => b.status === 'accepted');
    const availableCount = fleet.filter((t) => t.status === 'available').length;
    const bookedCount = fleet.filter((t) => t.status === 'booked').length;
    const capacity = fleet.reduce((sum, t) => sum + (Number(t.capacity) || 0), 0);
    const baseTotal = fleet.reduce((sum, t) => sum + (Number(t.baseFare) || 0), 0);
    const acceptedValue = accepted.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);

    const requestRows = pending.slice(0, 4).map((bid) => {
      const bidder = findUser(bid.userId);
      const truck = findTruck(bid.truckId);
      if (!bidder || !truck) return '';
      return `<button type="button" class="row-btn" data-action="nav" data-route="requests">
        ${avatarHTML(bidder.name, '', toneFor(bidder.id))}
        <span class="row-btn__main">
          <span class="row-btn__title">${esc(bidder.name)} ${tagHTML('Approved', { variant: 'muted', iconName: 'check' })}</span>
          <span class="row-btn__meta">${esc(truck.title)} · ${esc(fmtShortDate(bid.pickupDate))} pickup · ${esc(timeAgo(bid.createdAt))}</span>
        </span>
        <span class="row-btn__side">
          <span class="row-btn__amount"><strong>${fmtMoney(bid.amount)}</strong><small>bid amount</small></span>
          ${icon('chevronRight', 15)}
        </span>
      </button>`;
    }).join('');

    const fleetRows = fleet.slice(0, 4).map((truck) => {
      const openCount = pendingBidsForTruck(truck.id).length;
      return `<button type="button" class="fleet-mini" data-action="nav" data-route="fleet">
        <img src="${esc(truck.images?.[0] || '')}" alt="">
        <span class="fleet-mini__main"><strong>${esc(truck.title)}</strong><span>${esc(truck.fromCity)} → ${esc(truck.toCity)}</span></span>
        <span class="fleet-mini__side">${truck.status === 'booked' ? tagHTML('Booked', { variant: 'solid' }) : tagHTML('Available', { variant: 'gray' })}<small>${openCount ? `${openCount} open bid${openCount === 1 ? '' : 's'}` : 'No open bids'}</small></span>
      </button>`;
    }).join('');

    return `${pageHead({
      eyebrow: `Transporter workspace <span class="sep">/</span> ${esc(fmtDate(todayISO()))}`,
      title: `${greeting()}, <em>${esc(shortName(user))}.</em>`,
      desc: 'Your fleet, live bids and today’s allocations — all in one place.',
      actions: `<button type="button" class="btn btn--outline" data-action="nav" data-route="requests">${icon('gavel', 15)} Requests${pending.length ? ` · ${pending.length}` : ''}</button>
        <button type="button" class="btn btn--primary" data-action="new-truck">${icon('plus', 16)} List a truck</button>`
    })}
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-card__top"><span>Listed trucks</span>${icon('truck', 17)}</div><div><div class="stat-card__value">${fleet.length}</div><div class="stat-card__sub">${fleet.length ? `${availableCount} available · ${bookedCount} booked` : 'List your first truck to get going'}</div></div></div>
      <div class="stat-card stat-card--dark"><div class="stat-card__top"><span>Open bids</span>${icon('gavel', 17)}</div><div><div class="stat-card__value">${pending.length}</div><div class="stat-card__sub">${pending.length ? `Across ${plural(new Set(pending.map((b) => b.truckId)).size, 'truck')}` : 'Nothing waiting on your call'}</div></div></div>
      <div class="stat-card"><div class="stat-card__top"><span>Trucks booked</span>${icon('checkCircle', 17)}</div><div><div class="stat-card__value">${accepted.length}</div><div class="stat-card__sub">${accepted.length ? `${compactMoney(acceptedValue)} in accepted bids` : 'No assignments yet'}</div></div></div>
      <div class="stat-card"><div class="stat-card__top"><span>Fleet capacity</span>${icon('route', 17)}</div><div><div class="stat-card__value">${capacity} T</div><div class="stat-card__sub">${fleet.length ? `${compactMoney(baseTotal)} combined base value` : 'Combined payload will appear here'}</div></div></div>
    </div>
    <div class="overview-grid">
      <section class="card card--pad">
        <div class="card-head">
          <div><div class="eyebrow">Needs your call</div><h2>Latest bid requests</h2></div>
          <button type="button" class="text-link" data-action="nav" data-route="requests">View all ${icon('arrowRight', 13)}</button>
        </div>
        ${requestRows ? `<div class="row-list">${requestRows}</div>` : `<div class="empty"><div class="empty__icon">${icon('gavel', 18)}</div><h3>No live bids yet</h3><p>When an approved customer bids on one of your trucks, they’ll show up here with their fare, pickup date and contact details.</p></div>`}
      </section>
      <section class="card card--pad">
        <div class="card-head">
          <div><div class="eyebrow">On the road</div><h2>Fleet at a glance</h2></div>
          <button type="button" class="text-link" data-action="nav" data-route="fleet">Manage fleet ${icon('arrowRight', 13)}</button>
        </div>
        ${fleetRows ? `<div class="row-list">${fleetRows}</div>` : `<div class="empty"><div class="empty__icon">${icon('truck', 18)}</div><h3>Your fleet is empty</h3><p>Add your first truck with its papers and photos. Approved customers can start bidding right away.</p><button type="button" class="btn btn--primary btn--sm" data-action="new-truck">${icon('plus', 14)} List a truck</button></div>`}
      </section>
    </div>`;
  }

  function customerOverview(user) {
    if (user.kycStatus !== 'approved') {
      const desc = user.kycStatus === 'pending'
        ? 'Your application is in. Amit will review it shortly — trucks unlock the moment you’re approved.'
        : user.kycStatus === 'rejected'
          ? 'Your application needs a quick fix before the load board opens.'
          : 'One quick verification stands between you and every truck on the board.';
      return `${pageHead({
        eyebrow: `Customer workspace <span class="sep">/</span> ${esc(fmtDate(todayISO()))}`,
        title: `${greeting()}, <em>${esc(shortName(user))}.</em>`,
        desc,
        actions: user.kycStatus === 'pending' ? '' : `<button type="button" class="btn btn--primary" data-action="nav" data-route="verification">${icon('idcard', 15)} Complete KYC</button>`
      })}
      ${kycHeroHTML(user)}
      ${user.kyc ? `<div class="overview-grid">
        <section class="card card--pad">
          <div class="card-head">
            <div><div class="eyebrow">Your submission</div><h2>Application snapshot</h2></div>
            ${tagHTML(user.kycStatus === 'pending' ? 'In review' : 'Needs a fix', { variant: user.kycStatus === 'pending' ? 'gray' : 'muted', iconName: user.kycStatus === 'pending' ? 'clock' : 'alert' })}
          </div>
          <dl class="detail-grid" style="margin-top:0;padding-top:0;border-top:0">
            <div><dt>Aadhaar number</dt><dd class="mono">${maskAadhaar(user.kyc.aadhaarNumber)}</dd></div>
            <div><dt>Alternate mobile</dt><dd>${esc(fmtMobile(user.kyc.altMobile))}</dd></div>
            <div class="span-2"><dt>Address</dt><dd>${esc(user.kyc.address)}, ${esc(user.kyc.city)}, ${esc(user.kyc.stateName)} ${esc(user.kyc.pincode)}</dd></div>
            <div><dt>Submitted</dt><dd>${esc(fmtDateTime(user.kyc.submittedAt))}</dd></div>
            <div><dt>Reviewed by</dt><dd>${user.kycStatus === 'pending' ? 'Amit · pending' : 'Amit'}</dd></div>
          </dl>
        </section>
        ${approvalUnlocks()}
      </div>` : `<div class="section-bar"><div><h2>What approval <em>unlocks.</em></h2><p>Three things become available the moment you’re approved.</p></div></div>${featureTilesHTML()}`}`;
    }

    const allTrucks = availableTrucks().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const myBids = state.bids.filter((b) => b.userId === user.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const pending = myBids.filter((b) => b.status === 'pending');
    const bookings = myBids.filter((b) => b.status === 'accepted');
    const booking = bookings[0] || null;
    const latestBids = myBids.slice(0, 3).map((bid) => {
      const truck = findTruck(bid.truckId);
      if (!truck) return '';
      return `<button type="button" class="fleet-mini" data-action="nav" data-route="my-bids">
        <img src="${esc(truck.images?.[0] || '')}" alt="">
        <span class="fleet-mini__main"><strong>${esc(truck.title)}</strong><span>${esc(truck.fromCity)} → ${esc(truck.toCity)} · ${esc(fmtShortDate(bid.pickupDate))}</span></span>
        <span class="fleet-mini__side"><strong style="font-size:13px">${fmtMoney(bid.amount)}</strong>${bidStatusTag(bid.status)}</span>
      </button>`;
    }).join('');

    const header = `${pageHead({
      eyebrow: `Customer workspace <span class="sep">/</span> ${esc(fmtDate(todayISO()))}`,
      title: `${greeting()}, <em>${esc(shortName(user))}.</em>`,
      desc: booking ? 'Your truck is locked in. Here’s everything you need for pickup day.' : 'Your Aadhaar is verified and the load board is open. Find a truck and name your fare.',
      actions: `<button type="button" class="btn btn--primary" data-action="nav" data-route="browse">Browse trucks ${icon('arrowRight', 16)}</button>`
    })}`;

    const hero = booking ? bookingCardHTML(booking, user) : `<section class="cta-panel">
      <div class="cta-panel__main">
        <div class="eyebrow" style="color:#a9a9a9">${icon('sparkle', 13)} The board is open</div>
        <h2>Your next load is <em>one bid away.</em></h2>
        <p>Browse verified trucks, check the papers and offer a fare that works for you. Transporters usually respond quickly.</p>
      </div>
      <button type="button" class="btn btn--light" data-action="nav" data-route="browse">Browse trucks ${icon('arrowRight', 15)}</button>
    </section>`;

    return `${header}
    ${hero}
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-card__top"><span>Live bids</span>${icon('gavel', 17)}</div><div><div class="stat-card__value">${pending.length}</div><div class="stat-card__sub">${pending.length ? 'Waiting on transporters' : 'No open bids right now'}</div></div></div>
      <div class="stat-card${booking ? ' stat-card--dark' : ''}"><div class="stat-card__top"><span>Confirmed bookings</span>${icon('checkCircle', 17)}</div><div><div class="stat-card__value">${bookings.length}</div><div class="stat-card__sub">${booking ? `Truck taken · ${fmtShortDate(booking.pickupDate)} pickup` : 'Accepted bids will appear here'}</div></div></div>
      <div class="stat-card"><div class="stat-card__top"><span>Trucks on the board</span>${icon('truck', 17)}</div><div><div class="stat-card__value">${allTrucks.length}</div><div class="stat-card__sub">Ready to bid right now</div></div></div>
      <div class="stat-card"><div class="stat-card__top"><span>Total bids placed</span>${icon('list', 17)}</div><div><div class="stat-card__value">${myBids.length}</div><div class="stat-card__sub">Across all trucks</div></div></div>
    </div>
    <div class="section-bar">
      <div><h2>Fresh on <em>the board.</em></h2><p>Recently listed trucks that are open for bids.</p></div>
      <button type="button" class="text-link" data-action="nav" data-route="browse">View all trucks ${icon('arrowRight', 13)}</button>
    </div>
    ${allTrucks.length ? `<div class="truck-grid">${allTrucks.slice(0, 3).map((t) => truckCardHTML(t, user)).join('')}</div>` : `<div class="empty"><div class="empty__icon">${icon('search', 18)}</div><h3>No trucks open right now</h3><p>Every listed truck is currently booked. Check back shortly or reset the demo data to start fresh.</p></div>`}
    ${latestBids ? `<div class="section-bar"><div><h2>Your latest bids</h2><p>Every offer you’ve made, newest first.</p></div><button type="button" class="text-link" data-action="nav" data-route="my-bids">View all bids ${icon('arrowRight', 13)}</button></div>
      <section class="card card--pad"><div class="row-list">${latestBids}</div></section>` : ''}`;
  }

  function adminOverview(user) {
    const pending = pendingKycUsers();
    const cust = customers();
    const trans = transporters();
    const trucks = listedTrucks();
    const recentBids = [...state.bids].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
    const queueRows = pending.slice(0, 3).map((u) => `<button type="button" class="row-btn" data-action="nav" data-route="verification">
      ${avatarHTML(u.name, '', toneFor(u.id))}
      <span class="row-btn__main"><span class="row-btn__title">${esc(u.name)} ${tagHTML('KYC in review', { variant: 'muted', iconName: 'clock' })}</span><span class="row-btn__meta">${esc(fmtMobile(u.phone))} · submitted ${esc(timeAgo(u.kyc?.submittedAt))}</span></span>
      <span class="row-btn__side"><span class="tag">Review ${icon('arrowRight', 11)}</span></span>
    </button>`).join('');
    const bidRows = recentBids.map((bid) => {
      const bidder = findUser(bid.userId);
      const truck = findTruck(bid.truckId);
      if (!bidder || !truck) return '';
      return `<button type="button" class="row-btn" data-action="nav" data-route="bids">
        ${avatarHTML(bidder.name, '', toneFor(bidder.id))}
        <span class="row-btn__main"><span class="row-btn__title">${esc(bidder.name)} → ${esc(truck.title)}</span><span class="row-btn__meta">${esc(ownerOf(truck)?.companyName || ownerOf(truck)?.name || '')} · ${esc(timeAgo(bid.createdAt))}</span></span>
        <span class="row-btn__side"><span class="row-btn__amount"><strong>${fmtMoney(bid.amount)}</strong></span>${bidStatusTag(bid.status)}</span>
      </button>`;
    }).join('');
    const approvedCount = cust.filter((u) => u.kycStatus === 'approved').length;
    const availableCount = trucks.filter((t) => t.status === 'available').length;
    return `${pageHead({
      eyebrow: `Admin console <span class="sep">/</span> ${esc(fmtDate(todayISO()))}`,
      title: `${greeting()}, <em>Amit.</em>`,
      desc: 'Keep the network verified, the fleet moving and every bid above board.',
      actions: `<button type="button" class="btn btn--primary" data-action="nav" data-route="verification">${icon('idcard', 15)} Review KYC${pending.length ? ` · ${pending.length}` : ''}</button>`
    })}
    <div class="stats-grid">
      <div class="stat-card stat-card--dark"><div class="stat-card__top"><span>Pending KYC</span>${icon('idcard', 17)}</div><div><div class="stat-card__value">${pending.length}</div><div class="stat-card__sub">${pending.length ? 'Waiting for your decision' : 'Queue is clear'}</div></div></div>
      <div class="stat-card"><div class="stat-card__top"><span>Approved customers</span>${icon('users', 17)}</div><div><div class="stat-card__value">${approvedCount}</div><div class="stat-card__sub">${cust.length} customers in total</div></div></div>
      <div class="stat-card"><div class="stat-card__top"><span>Transporters</span>${icon('building', 17)}</div><div><div class="stat-card__value">${trans.length}</div><div class="stat-card__sub">${trucks.length} trucks listed on the network</div></div></div>
      <div class="stat-card"><div class="stat-card__top"><span>Trucks on the board</span>${icon('truck', 17)}</div><div><div class="stat-card__value">${availableCount}</div><div class="stat-card__sub">${trucks.length - availableCount} currently booked</div></div></div>
    </div>
    <div class="overview-grid">
      <section class="card card--pad">
        <div class="card-head">
          <div><div class="eyebrow">Verification queue</div><h2>KYC approvals</h2></div>
          <button type="button" class="text-link" data-action="nav" data-route="verification">Open queue ${icon('arrowRight', 13)}</button>
        </div>
        ${queueRows ? `<div class="row-list">${queueRows}</div>` : `<div class="empty"><div class="empty__icon">${icon('checkCircle', 18)}</div><h3>Queue clear</h3><p>Every application has been reviewed. New submissions will appear here automatically.</p></div>`}
      </section>
      <section class="card card--pad">
        <div class="card-head">
          <div><div class="eyebrow">Network activity</div><h2>Latest bids</h2></div>
          <button type="button" class="text-link" data-action="nav" data-route="bids">All bids ${icon('arrowRight', 13)}</button>
        </div>
        ${bidRows ? `<div class="row-list">${bidRows}</div>` : `<div class="empty"><div class="empty__icon">${icon('gavel', 18)}</div><h3>No bids yet</h3><p>Bids placed by approved customers will show up here.</p></div>`}
      </section>
    </div>`;
  }

  /* ==========================================================================
     CUSTOMER — BROWSE, BIDS, VERIFICATION
     ========================================================================== */
  const STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Chandigarh', 'Jammu & Kashmir', 'Ladakh', 'Puducherry'];

  function browseOwnerName(truck) {
    const owner = ownerOf(truck);
    return owner?.companyName || owner?.name || 'Transporter';
  }

  function filteredBrowseTrucks() {
    const q = norm(ui.browse.q);
    const list = listedTrucks().filter((truck) => {
      if (ui.browse.type !== 'All' && truck.bodyType !== ui.browse.type) return false;
      if (!q) return true;
      const haystack = norm([truck.title, truck.fromCity, truck.toCity, truck.bodyType, truck.rcNumber, browseOwnerName(truck), truck.wheels].join(' '));
      return q.split(/\s+/).every((part) => haystack.includes(part));
    });
    const at = (d) => new Date(d).getTime() || 0;
    if (ui.browse.sort === 'price-low') list.sort((a, b) => a.baseFare - b.baseFare);
    else if (ui.browse.sort === 'price-high') list.sort((a, b) => b.baseFare - a.baseFare);
    else if (ui.browse.sort === 'newest') list.sort((a, b) => at(b.createdAt) - at(a.createdAt));
    else list.sort((a, b) => {
      const diff = (a.status === 'available' ? 0 : 1) - (b.status === 'available' ? 0 : 1);
      return diff !== 0 ? diff : at(b.createdAt) - at(a.createdAt);
    });
    return list;
  }

  function browseResultsHTML(user) {
    const list = filteredBrowseTrucks();
    const total = listedTrucks().length;
    const open = list.filter((t) => t.status === 'available').length;
    if (!list.length) {
      return `<div class="empty">
        <div class="empty__icon">${icon('search', 18)}</div>
        <h3>No trucks match that search</h3>
        <p>Try a different route or body type — or clear the filters to see all ${total} listed trucks.</p>
        <button type="button" class="btn btn--outline btn--sm" data-action="browse-clear">${icon('refresh', 14)} Clear filters</button>
      </div>`;
    }
    return `<div class="truck-grid">${list.map((t) => truckCardHTML(t, user)).join('')}</div>`;
  }

  function browseSummaryHTML(user) {
    const list = filteredBrowseTrucks();
    const open = list.filter((t) => t.status === 'available').length;
    const filtered = Boolean(ui.browse.q || ui.browse.type !== 'All');
    return `<span><strong>${list.length}</strong> ${filtered ? `of ${listedTrucks().length} ` : ''}listed truck${list.length === 1 ? '' : 's'} · ${open} open for bids</span>
      ${filtered ? `<button type="button" class="text-link" data-action="browse-clear">Clear filters ${icon('x', 12)}</button>` : `<span>Updated ${esc(fmtShortDate(todayISO()))}</span>`}`;
  }

  function renderBrowseResults() {
    const user = currentUser();
    if (!user || ui.route !== 'browse' || user.role !== 'customer' || user.kycStatus !== 'approved') return;
    const results = $('#browseResults');
    const summary = $('#browseSummary');
    if (results) results.innerHTML = browseResultsHTML(user);
    if (summary) summary.innerHTML = browseSummaryHTML(user);
    $$('#browseTypes .chip').forEach((chip) => chip.classList.toggle('is-active', chip.dataset.type === ui.browse.type));
  }

  function customerBrowse(user) {
    if (user.kycStatus !== 'approved') return lockedPageHTML(user, 'browse');
    const typeChips = ['All', ...BODY_TYPES].map((type) => `<button type="button" class="chip${ui.browse.type === type ? ' is-active' : ''}" data-action="browse-type" data-type="${esc(type)}">${esc(type)}</button>`).join('');
    const sortOptions = [['recommended', 'Recommended'], ['price-low', 'Base fare: low to high'], ['price-high', 'Base fare: high to low'], ['newest', 'Newest first']]
      .map(([value, label]) => `<option value="${value}" ${ui.browse.sort === value ? 'selected' : ''}>${label}</option>`).join('');
    return `${pageHead({
      eyebrow: `Customer workspace <span class="sep">/</span> Load board`,
      title: 'Trucks on the <em>board.</em>',
      desc: 'Every listing carries its papers, capacity and base fare. Place a bid and the transporter is notified instantly.',
      actions: `<button type="button" class="btn btn--outline" data-action="nav" data-route="my-bids">${icon('gavel', 15)} My bids &amp; bookings</button>`
    })}
    <div class="filter-card">
      <div class="search-box">${icon('search', 16)}<input class="input" id="browseSearch" type="search" placeholder="Search truck, route or body type…" value="${esc(ui.browse.q)}" aria-label="Search trucks" autocomplete="off"></div>
      <div class="filter-chips" id="browseTypes" role="group" aria-label="Filter by body type">${typeChips}</div>
      <select class="select select--sm" id="browseSort" aria-label="Sort trucks">${sortOptions}</select>
    </div>
    <div class="filter-result" id="browseSummary">${browseSummaryHTML(user)}</div>
    <div id="browseResults">${browseResultsHTML(user)}</div>`;
  }

  function bidItemHTML(bid, user) {
    const truck = findTruck(bid.truckId);
    const owner = ownerOf(truck);
    if (!truck || !owner) return '';
    const ownerName = owner.companyName || owner.name;
    const closed = bid.status === 'declined' || bid.status === 'withdrawn';
    const cls = bid.status === 'accepted' ? ' bid-item--accepted' : closed ? ' bid-item--muted' : '';
    let actions = '';
    if (bid.status === 'pending') {
      actions = `<button type="button" class="btn btn--ghost btn--sm" data-action="withdraw-bid" data-id="${esc(bid.id)}">Withdraw</button>
        <button type="button" class="btn btn--primary btn--sm" data-action="open-bid" data-id="${esc(truck.id)}">Revise bid ${icon('edit', 13)}</button>`;
    } else if (bid.status === 'accepted') {
      actions = `<button type="button" class="btn btn--outline btn--sm" data-action="view-truck" data-id="${esc(truck.id)}">View truck</button>
        <button type="button" class="btn btn--primary btn--sm" data-action="view-bid-detail" data-id="${esc(bid.id)}">Booking details</button>`;
    } else {
      actions = `<button type="button" class="btn btn--outline btn--sm" data-action="nav" data-route="browse">Browse trucks</button>`;
    }
    const meta = bid.status === 'accepted'
      ? `<span>${icon('calendar', 13)} Pickup ${esc(fmtDate(bid.pickupDate))}</span><span>${icon('building', 13)} ${esc(ownerName)}</span><span>${icon('checkCircle', 13)} Confirmed ${esc(timeAgo(bid.decidedAt || bid.updatedAt))}</span>`
      : `<span>${icon('calendar', 13)} Pickup ${esc(fmtDate(bid.pickupDate))}</span><span>${icon('building', 13)} ${esc(ownerName)}</span><span>${icon('clock', 13)} ${esc(timeAgo(bid.updatedAt || bid.createdAt))}</span>`;
    const note = closed
      ? `<div class="bid-item__note">${esc(declineReasonText(bid))}</div>`
      : bid.note ? `<div class="bid-item__note">${bid.status === 'accepted' ? 'Your note: ' : ''}${esc(bid.note)}</div>` : '';
    return `<article class="bid-item${cls}">
      <div class="bid-item__media"><img src="${esc(truck.images?.[0] || '')}" alt="${esc(truck.title)}" loading="lazy"></div>
      <div class="bid-item__main">
        <div class="bid-item__top">
          <div>
            <button type="button" class="truck-title-btn" data-action="view-truck" data-id="${esc(truck.id)}"><h3>${esc(truck.title)}</h3></button>
            <div class="bid-item__route">${esc(truck.fromCity)} → ${esc(truck.toCity)} · ${esc(truck.bodyType)} · ${esc(truck.capacity)} T</div>
          </div>
          ${bid.status === 'accepted' ? tagHTML('Truck taken', { variant: 'solid', iconName: 'truck' }) : bidStatusTag(bid.status)}
        </div>
        <div class="bid-item__meta">${meta}</div>
        ${note}
      </div>
      <div class="bid-item__side">
        <div class="bid-item__amount"><span>${bid.status === 'accepted' ? 'Accepted bid' : 'Your bid'}</span><strong>${fmtMoney(bid.amount)}</strong>${bid.status === 'accepted' ? `<small>Ref ${esc(bookingRef(bid))}</small>` : `<small>Base ${fmtMoney(truck.baseFare)}</small>`}</div>
        <div class="bid-item__actions">${actions}</div>
      </div>
    </article>`;
  }

  function customerBidsPage(user) {
    if (user.kycStatus !== 'approved') return lockedPageHTML(user, 'bids');
    const all = state.bids.filter((b) => b.userId === user.id).sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
    const accepted = all.filter((b) => b.status === 'accepted');
    const pending = all.filter((b) => b.status === 'pending');
    const closed = all.filter((b) => b.status === 'declined' || b.status === 'withdrawn');
    const head = `${pageHead({
      eyebrow: `Customer workspace <span class="sep">/</span> Bids &amp; bookings`,
      title: 'Your bids &amp; <em>bookings.</em>',
      desc: all.length ? 'Track every offer you’ve made. Accepted bids earn your Verified+ and Truck taken tags.' : 'Bids you place on trucks will appear here with the transporter’s decision.',
      actions: `<button type="button" class="btn btn--primary" data-action="nav" data-route="browse">Browse trucks ${icon('arrowRight', 16)}</button>`
    })}`;
    if (!all.length) {
      return `${head}<div class="empty">
        <div class="empty__icon">${icon('gavel', 18)}</div>
        <h3>No bids yet</h3>
        <p>Find a truck on the board, check its papers and place your first bid. It only takes a moment.</p>
        <button type="button" class="btn btn--primary btn--sm" data-action="nav" data-route="browse">Browse trucks ${icon('arrowRight', 14)}</button>
      </div>`;
    }
    const section = (label, sub, list) => list.length ? `<div class="section-bar"><div><h2>${label}</h2><p>${sub}</p></div></div><div class="bid-list">${list.map((b) => bidItemHTML(b, user)).join('')}</div>` : '';
    return `${head}
      ${accepted.length ? `<section class="booking-card" aria-label="Accepted booking summary">
        <div>
          <div class="tag-row">${tagHTML('Verified+', { iconName: 'sparkle' })}${tagHTML('Truck taken', { iconName: 'truck' })}${tagHTML(`${accepted.length} confirmed booking${accepted.length === 1 ? '' : 's'}`, { iconName: 'check' })}</div>
          <h2>Your truck is <em>locked in.</em></h2>
          <p class="booking-card__lead">Your bid was accepted. The transporter can see your name and contact details and is expecting you on pickup day.</p>
        </div>
        <div class="booking-card__media"><img src="${esc(findTruck(accepted[0].truckId)?.images?.[0] || '')}" alt=""><div class="booking-card__stamp">${tagHTML('Truck taken', { iconName: 'truck' })}</div></div>
      </section>` : ''}
      ${section('Waiting on transporters', 'These bids are with the transporter. Revise or withdraw any time before they respond.', pending)}
      ${section('Closed bids', 'Bids that were not accepted or that you withdrew.', closed)}`;
  }

  /* ---------- Customer verification (KYC) ---------- */
  function currentKycImage(user) {
    if (ui.kycImageTouched) return ui.kycFormImage || null;
    if (user?.kyc?.aadhaarImage && user.kycStatus === 'rejected') return user.kyc.aadhaarImage;
    return null;
  }

  function kycUploadSlotHTML(user) {
    const image = currentKycImage(user);
    if (image) {
      return `<div class="doc-preview"><img src="${esc(image)}" alt="Aadhaar document preview"></div>
        <div class="upload-row">
          <span class="field-hint">Looking good. You can replace or remove this photo before submitting.</span>
          <span class="btn-row">
            <button type="button" class="btn btn--outline btn--sm" data-action="pick-kyc">${icon('refresh', 14)} Replace photo</button>
            <button type="button" class="btn btn--ghost btn--sm" data-action="kyc-remove">${icon('trash', 14)} Remove</button>
          </span>
        </div>`;
    }
    return `<button type="button" class="dropzone" data-dropzone="kyc" data-action="pick-kyc">
        <span class="dropzone__icon">${icon('upload', 18)}</span>
        <strong>Upload Aadhaar photo</strong>
        <small>Click to browse or drop a JPG / PNG here. Resized on this device to save space.</small>
      </button>
      <div class="upload-row">
        <span class="field-hint">No photo handy? Generate a clearly marked demo Aadhaar from the details you entered.</span>
        <button type="button" class="btn btn--outline btn--sm" data-action="kyc-sample">${icon('sparkle', 14)} Use sample Aadhaar</button>
      </div>`;
  }

  function kycReadonlyHTML(user) {
    const k = user.kyc || {};
    const approved = user.kycStatus === 'approved';
    return `<div class="card card--pad">
      <div class="verify-status">
        <div class="status-orb${approved ? '' : ' status-orb--outline'}">${icon(approved ? 'shield' : 'clock', 24)}</div>
        <div class="verify-status__main">
          <div class="eyebrow">${approved ? 'Verified customer' : 'Application status'}</div>
          <h2>${approved ? 'You’re verified. <em>Trucks are unlocked.</em>' : 'Application is <em>with Amit.</em>'}</h2>
          <p>${approved ? `Approved on ${esc(fmtDate(k.approvedAt))} by Amit. Your Aadhaar and contact details are on file, so you can bid on any open truck.` : 'Your Aadhaar and contact details were received. Most applications are reviewed the same day — trucks, fares and bidding unlock the moment you’re approved.'}</p>
          <div class="tag-row">${userTagsHTML(user)}</div>
        </div>
      </div>
      <dl class="detail-grid">
        <div><dt>Aadhaar number</dt><dd class="mono">${maskAadhaar(k.aadhaarNumber)}</dd></div>
        <div><dt>Alternate mobile</dt><dd>${esc(fmtMobile(k.altMobile))}</dd></div>
        <div class="span-2"><dt>Address</dt><dd>${esc(k.address || '—')}, ${esc(k.city || '')}, ${esc(k.stateName || '')} ${esc(k.pincode || '')}</dd></div>
        <div><dt>Submitted</dt><dd>${esc(fmtDateTime(k.submittedAt))}</dd></div>
        <div><dt>Reviewed by</dt><dd>${approved ? `Amit · ${esc(fmtDate(k.approvedAt))}` : 'Amit · pending'}</dd></div>
      </dl>
      <div class="doc-view-row">
        <div class="doc-thumb-sm"><img src="${esc(k.aadhaarImage || '')}" alt="Submitted Aadhaar document"></div>
        <div class="doc-view-row__text"><strong>Aadhaar photo</strong><span>Stored only in this browser for the demo. Admins can open it full size.</span></div>
        <button type="button" class="btn btn--outline btn--sm" data-action="view-doc" data-user="${esc(user.id)}">${icon('eye', 14)} View document</button>
      </div>
    </div>`;
  }

  function kycTimelineHTML(user) {
    const k = user.kyc || {};
    const approved = user.kycStatus === 'approved';
    const rows = [
      ['check', 'Account created', fmtDateTime(user.createdAt)],
      ['idcard', 'Aadhaar & contact details submitted', fmtDateTime(k.submittedAt)],
      [approved ? 'shield' : 'clock', approved ? 'Approved by Amit' : 'With Amit for review', approved ? fmtDateTime(k.approvedAt) : 'Usually the same day'],
      [approved ? 'search' : 'lock', approved ? 'Trucks unlocked' : 'Trucks unlock after approval', approved ? 'Load board is open' : 'Waiting on approval']
    ];
    return `<ul class="timeline-mini">${rows.map(([ic, title, sub]) => `<li>${icon(ic, 15)}<span><strong style="color:var(--ink);font-weight:600">${esc(title)}</strong><br>${esc(sub)}</span></li>`).join('')}</ul>`;
  }

  function kycRailHTML(user) {
    const approved = user.kycStatus === 'approved';
    if (approved) {
      return `<aside class="card rail-card rail-card--dark">
          <h3>${icon('sparkle', 15)} Your customer tags</h3>
          <p>Every approved customer carries the Approved tag. Once a transporter accepts one of your bids, Verified+ and Truck taken are added automatically.</p>
          <div class="tag-row" style="margin-top:12px">${tagHTML('Approved', { iconName: 'check' })}${tagHTML('Verified+', { iconName: 'sparkle' })}${tagHTML('Truck taken', { iconName: 'truck' })}</div>
        </aside>
        <aside class="card rail-card">
          <h3>${icon('clock', 15)} Application timeline</h3>
          ${kycTimelineHTML(user)}
        </aside>`;
    }
    return `<aside class="card rail-card rail-card--dark">
        <h3>${icon('clock', 15)} While you wait</h3>
        <ul class="check-list">
          <li>${icon('check', 13)}<span>Keep an eye on notifications — approval lands there first.</span></li>
          <li>${icon('check', 13)}<span>Trucks, fares and bidding unlock automatically; nothing else to do.</span></li>
          <li>${icon('check', 13)}<span>Details look wrong? You can edit and resubmit if it’s sent back.</span></li>
        </ul>
      </aside>
      <aside class="card rail-card">
        <h3>${icon('clock', 15)} Application timeline</h3>
        ${kycTimelineHTML(user)}
      </aside>`;
  }

  function kycFormHTML(user) {
    const rejected = user.kycStatus === 'rejected';
    const k = rejected && user.kyc ? user.kyc : {};
    const prefill = {
      aadhaar: k.aadhaarNumber ? fmtAadhaar(k.aadhaarNumber) : '',
      alt: k.altMobile || '',
      address: k.address || '',
      city: k.city || '',
      stateName: k.stateName || '',
      pincode: k.pincode || ''
    };
    const stateOptions = ['<option value="">Select state</option>', ...STATES.map((s) => `<option value="${esc(s)}" ${prefill.stateName === s ? 'selected' : ''}>${esc(s)}</option>`)].join('');
    return `${rejected ? `<div class="review-banner">
        <div class="review-banner__icon">${icon('alert', 17)}</div>
        <div><strong>Amit asked for a small fix</strong><p>“${esc(user.kyc?.reviewNote || 'Please review your details and resubmit.')}” Update what’s needed and send it back for review.</p></div>
      </div>` : ''}
      <form class="form-layout" data-form="kyc" novalidate>
        <div class="form-main">
          <div class="form-error" data-form-error hidden></div>
          <section class="card form-card">
            <div class="form-section">
              <div class="section-head">
                <span class="section-num">01</span>
                <div><h2>Aadhaar details</h2><p>Exactly as printed on your Aadhaar card. We only use this for manual verification.</p></div>
              </div>
              <div class="form-grid">
                <div class="field field--full">
                  <label for="kycAadhaar">Aadhaar number <span class="req">Required</span></label>
                  <div class="input-group"><span class="input-group__prefix">${icon('idcard', 16)}</span><input id="kycAadhaar" name="aadhaar" type="text" inputmode="numeric" maxlength="14" autocomplete="off" placeholder="1234 5678 9012" value="${esc(prefill.aadhaar)}" data-format="aadhaar"></div>
                  <span class="field-hint">12 digits. This demo never sends it anywhere — it stays in your browser.</span>
                </div>
              </div>
            </div>
            <div class="form-section">
              <div class="section-head">
                <span class="section-num">02</span>
                <div><h2>Contact &amp; address</h2><p>An alternate number and your current address, so the transporter can reach you about pickups.</p></div>
              </div>
              <div class="form-grid">
                <div class="field">
                  <label for="kycAlt">Alternate mobile number <span class="req">Required</span></label>
                  <div class="input-group"><span class="input-group__prefix">+91</span><input id="kycAlt" name="alt" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="10-digit number" value="${esc(prefill.alt)}"></div>
                  ${user.phone ? `<span class="field-hint">Different from your sign-in number ${esc(fmtMobile(user.phone))}.</span>` : `<span class="field-hint">A number where the transporter can reach you.</span>`}
                </div>
                <div class="field"></div>
                <div class="field field--full">
                  <label for="kycAddress">Address line <span class="req">Required</span></label>
                  <input class="input" id="kycAddress" name="address" type="text" maxlength="120" autocomplete="street-address" placeholder="House / flat, street, area" value="${esc(prefill.address)}">
                </div>
                <div class="field">
                  <label for="kycCity">City <span class="req">Required</span></label>
                  <input class="input" id="kycCity" name="city" type="text" maxlength="48" autocomplete="address-level2" placeholder="e.g. Jaipur" value="${esc(prefill.city)}">
                </div>
                <div class="field">
                  <label for="kycState">State <span class="req">Required</span></label>
                  <select class="select" id="kycState" name="stateName">${stateOptions}</select>
                </div>
                <div class="field">
                  <label for="kycPincode">PIN code <span class="req">Required</span></label>
                  <input class="input" id="kycPincode" name="pincode" type="text" inputmode="numeric" maxlength="6" autocomplete="postal-code" placeholder="6 digits" value="${esc(prefill.pincode)}">
                </div>
              </div>
            </div>
            <div class="form-section">
              <div class="section-head">
                <span class="section-num">03</span>
                <div><h2>Aadhaar photo</h2><p>A clear photo of the front of your Aadhaar card. It is compressed on this device before saving.</p></div>
              </div>
              <input type="file" id="kycFile" accept="image/*" hidden>
              <div class="kyc-upload-slot" id="kycUploadSlot">${kycUploadSlotHTML(user)}</div>
            </div>
          </section>
          <div class="form-actions">
            <span class="field-hint">${rejected ? 'Resubmitting sends your application back to Amit.' : 'Submissions go straight to Amit’s verification queue.'}</span>
            <div class="form-actions__right">
              <button type="button" class="btn btn--ghost" data-action="nav" data-route="overview">Cancel</button>
              <button type="submit" class="btn btn--primary" data-autofocus>${icon('shield', 15)} ${rejected ? 'Resubmit for review' : 'Submit for verification'}</button>
            </div>
          </div>
        </div>
        <aside class="form-rail">
          <div class="card rail-card rail-card--dark">
            <h3>${icon('shield', 15)} Before you submit</h3>
            <ul class="check-list">
              <li>${icon('check', 13)}<span>Aadhaar number is 12 digits and matches the photo.</span></li>
              <li>${icon('check', 13)}<span>Alternate number is reachable and different from your sign-in number.</span></li>
              <li>${icon('check', 13)}<span>Address is current and complete.</span></li>
            </ul>
          </div>
          <div class="card rail-card">
            <h3>${icon('info', 15)} Why we ask</h3>
            <p>Aadhaar details, an alternate number and your address let Amit verify you before you bid on trucks. Transporters only see approved customers — so a verified badge works in your favour.</p>
          </div>
        </aside>
      </form>`;
  }

  function customerVerificationPage(user) {
    const s = user.kycStatus;
    const eyebrowText = 'Customer workspace <span class="sep">/</span> Verification';
    if (s === 'approved' || s === 'pending') {
      return `${pageHead({
        eyebrow: eyebrowText,
        title: s === 'approved' ? 'Your verification, <em>on file.</em>' : 'Verification <em>in review.</em>',
        desc: s === 'approved' ? 'Your KYC is approved. Here’s everything Amit reviewed — and the tags it unlocks.' : 'Your application is with Amit. You’ll get a notification the moment a decision is made.',
        actions: s === 'approved' ? `<button type="button" class="btn btn--primary" data-action="nav" data-route="browse">Browse trucks ${icon('arrowRight', 16)}</button>` : ''
      })}
      <div class="verify-layout">
        <div class="stack">${kycReadonlyHTML(user)}</div>
        <aside class="form-rail">${kycRailHTML(user)}</aside>
      </div>`;
    }
    return `${pageHead({
      eyebrow: eyebrowText,
      title: s === 'rejected' ? 'Fix a few details, <em>then resubmit.</em>' : 'One quick check, <em>then trucks.</em>',
      desc: 'Share your Aadhaar details, an alternate mobile number and your address. Amit reviews every application by hand before the load board opens.',
      actions: `<span class="status-orb${s === 'rejected' ? '' : ' status-orb--outline'}" style="width:44px;height:44px">${icon(s === 'rejected' ? 'alert' : 'idcard', 20)}</span>`
    })}
    ${kycFormHTML(user)}`;
  }

  /* ==========================================================================
     TRANSPORTER — FLEET, TRUCK FORM, REQUESTS
     ========================================================================== */
  function fleetCardHTML(truck, user) {
    const accepted = acceptedBidForTruck(truck.id);
    const pending = pendingBidsForTruck(truck.id);
    const acceptedUser = accepted ? findUser(accepted.userId) : null;
    const highest = pending.reduce((max, b) => Math.max(max, Number(b.amount) || 0), 0);
    const openCount = pending.length;
    let strip;
    if (accepted && acceptedUser) {
      strip = `<div class="assigned-strip">${icon('checkCircle', 15)}<span><strong>Truck taken by ${esc(acceptedUser.name)}</strong> · ${fmtMoney(accepted.amount)} · pickup ${esc(fmtShortDate(accepted.pickupDate))}</span></div>`;
    } else if (openCount) {
      strip = `<div class="assigned-strip">${icon('gavel', 15)}<span><strong>${plural(openCount, 'open bid')}</strong> · highest ${fmtMoney(highest)} · waiting for your call</span></div>`;
    } else {
      strip = `<div class="assigned-strip">${icon('eye', 15)}<span>Listed and visible to approved customers. No bids yet.</span></div>`;
    }
    return `<article class="fleet-card">
      <div class="fleet-card__media">
        <img src="${esc(truck.images?.[0] || '')}" alt="${esc(truck.title)}" loading="lazy">
        <div class="truck-media__tags">${tagHTML(truck.bodyType, { variant: 'paper' })}${truckStatusTag(truck)}</div>
      </div>
      <div class="fleet-body">
        <div class="fleet-title">
          <div><h3>${esc(truck.title)}</h3><p>${esc(truck.fromCity)} → ${esc(truck.toCity)}</p></div>
          <span class="plate">${esc(truck.rcNumber || '')}</span>
        </div>
        <div class="fleet-spec-row">
          <span class="spec-pill">${icon('route', 12)} ${esc(truck.bodyType)}</span>
          <span class="spec-pill">${esc(truck.capacity)} T · ${esc(truck.wheels)}</span>
          <span class="spec-pill">${icon('calendar', 12)} ${esc(fmtShortDate(truck.availableFrom))}</span>
        </div>
        ${strip}
        <div class="fleet-metrics">
          <span>Base fare <strong>${fmtMoney(truck.baseFare)}</strong></span>
          <span>${openCount ? `<strong>${openCount}</strong> open bid${openCount === 1 ? '' : 's'}` : accepted ? 'Booking confirmed' : '0 bids'}</span>
        </div>
        <div class="fleet-actions">
          <button type="button" class="btn btn--outline btn--sm" data-action="edit-truck" data-id="${esc(truck.id)}">${icon('edit', 14)} Edit</button>
          <button type="button" class="btn btn--primary btn--sm" data-action="nav" data-route="requests">${icon('gavel', 14)} Requests${openCount ? ` · ${openCount}` : ''}</button>
          <button type="button" class="icon-btn" data-action="delete-truck" data-id="${esc(truck.id)}" aria-label="Remove ${esc(truck.title)}" title="${truck.status === 'booked' ? 'Booked trucks can’t be removed' : 'Remove truck'}" ${truck.status === 'booked' ? 'disabled' : ''}>${icon('trash', 15)}</button>
        </div>
      </div>
    </article>`;
  }

  function transporterFleetPage(user) {
    const fleet = [...trucksOf(user.id)].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const availableCount = fleet.filter((t) => t.status === 'available').length;
    const bookedCount = fleet.filter((t) => t.status === 'booked').length;
    const openBids = fleet.reduce((sum, t) => sum + pendingBidsForTruck(t.id).length, 0);
    return `${pageHead({
      eyebrow: `Transporter workspace <span class="sep">/</span> Fleet`,
      title: 'Your fleet, <em>on the road.</em>',
      desc: 'Every truck you’ve listed, its papers and the bids attached to it.',
      actions: `<button type="button" class="btn btn--primary" data-action="new-truck">${icon('plus', 16)} List a truck</button>`
    })}
    ${fleet.length ? `<div class="filter-result"><span><strong>${fleet.length}</strong> truck${fleet.length === 1 ? '' : 's'} · ${availableCount} available · ${bookedCount} booked · ${openBids} open bid${openBids === 1 ? '' : 's'}</span><span>Base fares shown ex-GST</span></div>
      <div class="fleet-grid">${fleet.map((t) => fleetCardHTML(t, user)).join('')}</div>`
      : `<div class="empty">
        <div class="empty__icon">${icon('truck', 18)}</div>
        <h3>No trucks listed yet</h3>
        <p>Add your first truck with its RC, permits, insurance and photos. Approved customers can start bidding the moment it goes live.</p>
        <button type="button" class="btn btn--primary btn--sm" data-action="new-truck">${icon('plus', 14)} List your first truck</button>
      </div>`}`;
  }

  function truckFormValues(truck) {
    if (!truck) {
      return {
        title: '', bodyType: 'Open Body', capacity: '', wheels: '10-wheeler', baseFare: '',
        availableFrom: daysFromNow(1), fromCity: '', toCity: '', notes: '', features: [],
        rcNumber: '', pucNumber: '', pucExpiry: '', insuranceNumber: '', insuranceExpiry: '',
        permitNumber: '', permitExpiry: '', fitnessNumber: '', fitnessExpiry: ''
      };
    }
    const copy = { ...truck };
    copy.features = Array.isArray(truck.features) ? [...truck.features] : [];
    return copy;
  }

  function truckPhotoGridHTML() {
    const imgs = ui.truckFormImages;
    const canAdd = imgs.length < MAX_TRUCK_PHOTOS;
    return imgs.map((src, index) => `<div class="photo-tile">
        <img src="${esc(src)}" alt="Truck photo ${index + 1}">
        ${index === 0 ? '<span class="photo-tile__cover">Cover</span>' : ''}
        <button type="button" class="photo-tile__x" data-action="truck-photo-remove" data-index="${index}" aria-label="Remove photo ${index + 1}">${icon('x', 13)}</button>
      </div>`).join('')
      + (canAdd ? `<button type="button" class="photo-tile photo-tile--add" data-action="truck-photo-add">${icon('plus', 18)}<span>Add photo</span></button>` : '');
  }

  function renderTruckPhotoGrid() {
    const grid = $('#truckPhotoGrid');
    if (grid) grid.innerHTML = truckPhotoGridHTML();
    const count = $('#truckPhotoCount');
    if (count) count.textContent = `${ui.truckFormImages.length} of ${MAX_TRUCK_PHOTOS} photos · first photo is the cover`;
    const sampleBtn = $('#truckSampleBtn');
    if (sampleBtn) {
      const remaining = MAX_TRUCK_PHOTOS - ui.truckFormImages.length;
      const unused = SAMPLE_PHOTOS.some((p) => !ui.truckFormImages.includes(p));
      sampleBtn.disabled = remaining <= 0 || !unused;
    }
  }

  function transporterTruckFormPage(user) {
    const editing = ui.editingTruckId ? findTruck(ui.editingTruckId) : null;
    const owned = editing && editing.transporterId === user.id;
    const truck = owned ? editing : null;
    if (ui.editingTruckId && !owned) { ui.editingTruckId = null; ui.truckFormImages = []; }
    const v = truckFormValues(truck);
    const bodyOptions = BODY_TYPES.map((b) => `<option value="${esc(b)}" ${v.bodyType === b ? 'selected' : ''}>${esc(b)}</option>`).join('');
    const wheelOptions = WHEELS.map((w) => `<option value="${esc(w)}" ${v.wheels === w ? 'selected' : ''}>${esc(w)}</option>`).join('');
    const featureChecks = FEATURES.map((f) => `<label class="check-chip"><input type="checkbox" name="features" value="${esc(f)}" ${v.features.includes(f) ? 'checked' : ''}><span>${icon('check', 12)}${esc(f)}</span></label>`).join('');

    return `${pageHead({
      eyebrow: `Transporter workspace <span class="sep">/</span> Fleet <span class="sep">/</span> ${truck ? 'Edit listing' : 'New listing'}`,
      title: truck ? 'Edit your <em>listing.</em>' : 'List a truck. <em>Get bids.</em>',
      desc: truck ? 'Update the trip, papers or photos. Changes go live the moment you save.' : 'Add the truck, its papers and a few photos. It goes live on the load board straight away for approved customers.',
      actions: `<button type="button" class="btn btn--outline" data-action="nav" data-route="fleet">${icon('arrowLeft', 15)} Back to fleet</button>`
    })}
    <form class="form-layout" data-form="truck" data-id="${truck ? esc(truck.id) : ''}" novalidate>
      <div class="form-main">
        <div class="form-error" data-form-error hidden></div>
        <section class="card form-card">
          <div class="form-section">
            <div class="section-head">
              <span class="section-num">01</span>
              <div><h2>Truck &amp; trip</h2><p>What customers see first: the vehicle, route, capacity and base fare.</p></div>
            </div>
            <div class="form-grid">
              <div class="field">
                <label for="truckTitle">Truck make &amp; model <span class="req">Required</span></label>
                <input class="input" id="truckTitle" name="title" type="text" maxlength="48" placeholder="e.g. Ashok Leyland 3520" value="${esc(v.title)}" data-autofocus>
              </div>
              <div class="field">
                <label for="truckBody">Body type <span class="req">Required</span></label>
                <select class="select" id="truckBody" name="bodyType">${bodyOptions}</select>
              </div>
              <div class="field">
                <label for="truckCapacity">Capacity in tonnes <span class="req">Required</span></label>
                <div class="input-group"><input id="truckCapacity" name="capacity" type="number" inputmode="decimal" min="1" max="60" step="0.5" placeholder="e.g. 25" value="${esc(v.capacity)}"><span class="input-group__prefix" style="border-left:1px solid var(--line);border-right:0">T</span></div>
              </div>
              <div class="field">
                <label for="truckWheels">Wheels <span class="req">Required</span></label>
                <select class="select" id="truckWheels" name="wheels">${wheelOptions}</select>
              </div>
              <div class="field">
                <label for="truckFrom">From <span class="req">Required</span></label>
                <input class="input" id="truckFrom" name="fromCity" type="text" maxlength="48" placeholder="e.g. Ludhiana, Punjab" value="${esc(v.fromCity)}">
              </div>
              <div class="field">
                <label for="truckTo">To <span class="req">Required</span></label>
                <input class="input" id="truckTo" name="toCity" type="text" maxlength="48" placeholder="e.g. Jaipur, Rajasthan" value="${esc(v.toCity)}">
              </div>
              <div class="field">
                <label for="truckFare">Base fare <span class="req">Required</span></label>
                <div class="input-group"><span class="input-group__prefix">₹</span><input id="truckFare" name="baseFare" type="number" inputmode="numeric" min="1000" max="1000000" step="500" placeholder="e.g. 38000" value="${esc(v.baseFare)}"></div>
                <span class="field-hint">The starting point customers see. They can bid above or below it.</span>
              </div>
              <div class="field">
                <label for="truckAvailable">Available from <span class="req">Required</span></label>
                <input class="input" id="truckAvailable" name="availableFrom" type="date" min="${todayISO()}" value="${esc(v.availableFrom)}">
              </div>
              <div class="field field--full">
                <label for="truckNotes">Notes for customers <span class="optional">Optional</span></label>
                <textarea class="textarea" id="truckNotes" name="notes" maxlength="400" rows="3" placeholder="Loading help, route experience, tarpaulin cover, driver habits…">${esc(v.notes)}</textarea>
              </div>
            </div>
          </div>
          <div class="form-section">
            <div class="section-head">
              <span class="section-num">02</span>
              <div><h2>Papers &amp; compliance</h2><p>RC, pollution, insurance, permit and fitness. Expired papers aren’t accepted.</p></div>
            </div>
            <div class="form-grid">
              <div class="field field--full">
                <label for="truckRc">RC number <span class="req">Required</span></label>
                <input class="input mono" id="truckRc" name="rcNumber" type="text" maxlength="24" placeholder="e.g. PB 10 AB 3520" value="${esc(v.rcNumber)}" style="text-transform:uppercase">
              </div>
              <div class="field">
                <label for="truckPuc">Pollution certificate (PUC) number <span class="req">Required</span></label>
                <input class="input" id="truckPuc" name="pucNumber" type="text" maxlength="32" placeholder="Certificate number" value="${esc(v.pucNumber)}">
              </div>
              <div class="field">
                <label for="truckPucExp">PUC valid until <span class="req">Required</span></label>
                <input class="input" id="truckPucExp" name="pucExpiry" type="date" min="${todayISO()}" value="${esc(v.pucExpiry)}">
              </div>
              <div class="field">
                <label for="truckIns">Insurance policy number <span class="req">Required</span></label>
                <input class="input" id="truckIns" name="insuranceNumber" type="text" maxlength="32" placeholder="Policy number" value="${esc(v.insuranceNumber)}">
              </div>
              <div class="field">
                <label for="truckInsExp">Insurance valid until <span class="req">Required</span></label>
                <input class="input" id="truckInsExp" name="insuranceExpiry" type="date" min="${todayISO()}" value="${esc(v.insuranceExpiry)}">
              </div>
              <div class="field">
                <label for="truckPermit">National permit number <span class="req">Required</span></label>
                <input class="input" id="truckPermit" name="permitNumber" type="text" maxlength="32" placeholder="Permit number" value="${esc(v.permitNumber)}">
              </div>
              <div class="field">
                <label for="truckPermitExp">Permit valid until <span class="req">Required</span></label>
                <input class="input" id="truckPermitExp" name="permitExpiry" type="date" min="${todayISO()}" value="${esc(v.permitExpiry)}">
              </div>
              <div class="field">
                <label for="truckFitness">Fitness certificate number <span class="req">Required</span></label>
                <input class="input" id="truckFitness" name="fitnessNumber" type="text" maxlength="32" placeholder="Fitness number" value="${esc(v.fitnessNumber)}">
              </div>
              <div class="field">
                <label for="truckFitnessExp">Fitness valid until <span class="req">Required</span></label>
                <input class="input" id="truckFitnessExp" name="fitnessExpiry" type="date" min="${todayISO()}" value="${esc(v.fitnessExpiry)}">
              </div>
            </div>
          </div>
          <div class="form-section">
            <div class="section-head">
              <span class="section-num">03</span>
              <div><h2>Photos</h2><p>At least one photo. The first one becomes the cover on your listing. Up to ${MAX_TRUCK_PHOTOS}, compressed on this device.</p></div>
            </div>
            <input type="file" id="truckFiles" accept="image/*" multiple hidden>
            <div class="field-row"><span class="field-hint" id="truckPhotoCount"></span></div>
            <div class="photo-grid" id="truckPhotoGrid">${truckPhotoGridHTML()}</div>
            <div class="upload-row">
              <span class="field-hint">No photos yet? Add a set of demo truck photos from the site library.</span>
              <button type="button" class="btn btn--outline btn--sm" id="truckSampleBtn" data-action="truck-photo-sample">${icon('sparkle', 14)} Add sample photos</button>
            </div>
          </div>
          <div class="form-section">
            <div class="section-head">
              <span class="section-num">04</span>
              <div><h2>Features</h2><p>Helpful extras included with the truck.</p></div>
            </div>
            <div class="check-grid">${featureChecks}</div>
          </div>
        </section>
        <div class="form-actions">
          <span class="field-hint">${truck ? 'Saving updates the live listing immediately.' : 'Your listing goes live right after saving.'}</span>
          <div class="form-actions__right">
            <button type="button" class="btn btn--ghost" data-action="nav" data-route="fleet">Cancel</button>
            <button type="submit" class="btn btn--primary">${truck ? `${icon('check', 15)} Save changes` : `${icon('plus', 15)} List truck`}</button>
          </div>
        </div>
      </div>
      <aside class="form-rail">
        <div class="card rail-card rail-card--dark">
          <h3>${icon('shield', 15)} A complete listing gets bids</h3>
          <ul class="check-list">
            <li>${icon('check', 13)}<span>All five papers present and not expired.</span></li>
            <li>${icon('check', 13)}<span>A realistic base fare for the route.</span></li>
            <li>${icon('check', 13)}<span>At least one clear, well-lit photo.</span></li>
          </ul>
        </div>
        <div class="card rail-card">
          <h3>${icon('eye', 15)} What customers see</h3>
          <ul class="rail-list">
            <li><b>01</b><span>Photos, make, body type, capacity and wheels.</span></li>
            <li><b>02</b><span>Route, pickup date and base fare.</span></li>
            <li><b>03</b><span>RC number and every paper’s number and expiry.</span></li>
            <li><b>04</b><span>Your name, company and contact number — only to approved customers.</span></li>
          </ul>
        </div>
      </aside>
    </form>`;
  }

  function requestCardHTML(bid) {
    const bidder = findUser(bid.userId);
    const truck = findTruck(bid.truckId);
    if (!bidder || !truck) return '';
    const kyc = bidder.kyc || {};
    const diff = Number(bid.amount) - Number(truck.baseFare);
    const diffText = diff === 0 ? 'Matches base fare' : diff > 0 ? `${fmtMoney(diff)} above base` : `${fmtMoney(Math.abs(diff))} below base`;
    const bidderTags = `${tagHTML('Approved', { variant: 'solid', iconName: 'check' })}${hasTakenTruck(bidder.id) ? tagHTML('Verified+', { variant: 'verified', iconName: 'sparkle' }) : ''}`;
    return `<article class="request-card">
      <div class="request-head">
        <div class="request-bidder">
          ${avatarHTML(bidder.name, 'lg', toneFor(bidder.id))}
          <div class="request-bidder__main">
            <div class="request-bidder__name"><button type="button" data-action="view-bidder" data-id="${esc(bidder.id)}">${esc(bidder.name)}</button>${bidderTags}</div>
            <div class="request-bidder__meta">
              <span>${icon('phone', 12)} ${esc(fmtMobile(bidder.phone || kyc.altMobile))}</span>
              ${bidder.city ? `<span>${icon('pin', 12)} ${esc(bidder.city)}</span>` : ''}
              <span>${icon('clock', 12)} Bid ${esc(timeAgo(bid.createdAt))}</span>
            </div>
          </div>
        </div>
        <div class="request-amount"><span>Bid amount</span><strong>${fmtMoney(bid.amount)}</strong><small>${diffText}</small></div>
      </div>
      <div class="request-truck">
        <img src="${esc(truck.images?.[0] || '')}" alt="">
        <div class="request-truck__main"><strong>${esc(truck.title)}</strong><span>${esc(truck.fromCity)} → ${esc(truck.toCity)} · Base ${fmtMoney(truck.baseFare)}</span></div>
        <span class="request-truck__plate">${esc(truck.rcNumber || '')}</span>
      </div>
      <div class="request-details">
        <div><span>Pickup date</span><strong>${esc(fmtDate(bid.pickupDate))}</strong></div>
        <div><span>Customer mobile</span><strong>${esc(fmtMobile(bidder.phone || '—'))}</strong></div>
        <div><span>Alternate mobile</span><strong>${esc(fmtMobile(kyc.altMobile))}</strong></div>
      </div>
      ${bid.note ? `<div class="request-note"><strong>Customer note:</strong> ${esc(bid.note)}</div>` : ''}
      <div class="request-actions">
        <span class="request-actions__hint">${icon('info', 14)} Accepting declines every other open bid on this truck.</span>
        <div class="request-actions__btns">
          <button type="button" class="btn btn--outline btn--sm" data-action="decline-bid" data-id="${esc(bid.id)}">Decline</button>
          <button type="button" class="btn btn--primary btn--sm" data-action="accept-bid" data-id="${esc(bid.id)}">${icon('check', 14)} Accept &amp; take truck</button>
        </div>
      </div>
    </article>`;
  }

  function decidedRequestHTML(bid, truck) {
    const bidder = findUser(bid.userId);
    if (!bidder) return '';
    const accepted = bid.status === 'accepted';
    let sub;
    if (accepted) sub = `${truck ? truck.title : 'Truck'} · pickup ${fmtDate(bid.pickupDate)} · Ref ${bookingRef(bid)}`;
    else if (bid.status === 'withdrawn') sub = `${truck ? truck.title : 'Truck'} · withdrawn by the customer`;
    else sub = `${truck ? truck.title : 'Truck'} · declined${bid.declineNote ? ` · “${bid.declineNote}”` : ''}`;
    return `<div class="request-decided${accepted ? ' request-decided--accepted' : ''}">
      <div class="request-decided__main">
        ${avatarHTML(bidder.name, 'sm', toneFor(bidder.id))}
        <div><strong>${esc(bidder.name)}${accepted ? ' · truck taken' : ''}</strong><span>${esc(sub)}</span></div>
      </div>
      <div class="request-decided__side">
        <span class="request-decided__amt">${fmtMoney(bid.amount)}</span>
        ${bidStatusTag(bid.status)}
        <button type="button" class="btn btn--outline btn--xs" data-action="view-bid-detail" data-id="${esc(bid.id)}">Details</button>
      </div>
    </div>`;
  }

  function transporterRequestsPage(user) {
    const fleet = trucksOf(user.id);
    const ids = new Set(fleet.map((t) => t.id));
    const all = state.bids.filter((b) => ids.has(b.truckId));
    const sortNew = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);
    const pending = all.filter((b) => b.status === 'pending').sort(sortNew);
    const accepted = all.filter((b) => b.status === 'accepted').sort((a, b) => new Date(b.decidedAt || b.updatedAt) - new Date(a.decidedAt || a.updatedAt));
    const closed = all.filter((b) => b.status === 'declined' || b.status === 'withdrawn').sort((a, b) => new Date(b.updatedAt || b.decidedAt) - new Date(a.updatedAt || a.decidedAt));
    const head = `${pageHead({
      eyebrow: `Transporter workspace <span class="sep">/</span> Bids &amp; requests`,
      title: 'Bids on <em>your trucks.</em>',
      desc: 'Approved customers name their fare and pickup date; you choose who gets the truck. Bidders’ names, contact details and verification are below.',
      actions: `<button type="button" class="btn btn--outline" data-action="nav" data-route="fleet">${icon('truck', 15)} Manage fleet</button><button type="button" class="btn btn--primary" data-action="new-truck">${icon('plus', 16)} List a truck</button>`
    })}`;
    if (!all.length) {
      return `${head}<div class="empty">
        <div class="empty__icon">${icon('gavel', 18)}</div>
        <h3>No bids yet</h3>
        <p>When an approved customer bids on one of your trucks, you’ll see their name, contact details, fare and pickup date right here — and get a notification.</p>
        ${fleet.length ? '' : `<button type="button" class="btn btn--primary btn--sm" data-action="new-truck">${icon('plus', 14)} List a truck</button>`}
      </div>`;
    }
    return `${head}
      <div class="section-bar" style="margin-top:0">
        <div><h2>Needs your call ${pending.length ? `<span class="tag tag--solid" style="vertical-align:middle;margin-left:4px">${pending.length} open</span>` : ''}</h2><p>Accept one bidder and the truck is marked as taken for them.</p></div>
      </div>
      ${pending.length ? pending.map(requestCardHTML).join('') : `<div class="empty-compact">${icon('checkCircle', 15)} No bids waiting on you right now. New bids will appear here and in your notifications.</div>`}
      ${accepted.length ? `<div class="section-bar"><div><h2>Confirmed bookings</h2><p>Trucks you’ve assigned and the customers who took them.</p></div></div>${accepted.map((b) => decidedRequestHTML(b, findTruck(b.truckId))).join('')}` : ''}
      ${closed.length ? `<div class="section-bar"><div><h2>Closed requests</h2><p>Bids you declined, and bids closed when another customer was chosen.</p></div></div>${closed.map((b) => decidedRequestHTML(b, findTruck(b.truckId))).join('')}` : ''}`;
  }

  /* ==========================================================================
     ADMIN — KYC QUEUE, CUSTOMERS, TRANSPORTERS, BIDS
     ========================================================================== */
  function kycFilterTabs(counts, active) {
    const tabs = [
      ['pending', 'Pending', counts.pending],
      ['approved', 'Approved', counts.approved],
      ['rejected', 'Sent back', counts.rejected]
    ];
    return `<div class="tab-row" role="tablist" aria-label="Filter KYC applications">${tabs.map(([key, label, count]) => `<button type="button" class="tab-pill${active === key ? ' is-active' : ''}" data-action="kyc-filter" data-filter="${key}" role="tab" aria-selected="${active === key}">${esc(label)} <em>${count}</em></button>`).join('')}</div>`;
  }

  function adminKycCardHTML(u) {
    const k = u.kyc || {};
    const pending = u.kycStatus === 'pending';
    const approved = u.kycStatus === 'approved';
    const statusTag = approved
      ? tagHTML('Approved', { variant: 'solid', iconName: 'check' })
      : pending ? tagHTML('KYC in review', { iconName: 'clock' }) : tagHTML('Sent back', { variant: 'muted', iconName: 'alert' });
    let note, actions;
    if (pending) {
      note = `${icon('clock', 13)} Approving unlocks the load board for ${esc(shortName(u))}.`;
      actions = `<button type="button" class="btn btn--outline btn--sm" data-action="reject-kyc" data-id="${esc(u.id)}">${icon('x', 14)} Decline &amp; send back</button>
        <button type="button" class="btn btn--primary btn--sm" data-action="approve-kyc" data-id="${esc(u.id)}">${icon('check', 14)} Approve customer</button>`;
    } else if (approved) {
      note = `${icon('info', 13)} Approved ${esc(timeAgo(k.approvedAt))} by Amit.`;
      actions = `<button type="button" class="btn btn--ghost btn--sm" data-action="reject-kyc" data-id="${esc(u.id)}">Send back for a fix</button>
        <button type="button" class="btn btn--outline btn--sm" data-action="view-customer" data-id="${esc(u.id)}">View profile</button>`;
    } else {
      note = `${icon('info', 13)} Sent back ${esc(timeAgo(k.reviewedAt || k.submittedAt))}. Waiting on the customer.`;
      actions = `<button type="button" class="btn btn--outline btn--sm" data-action="view-customer" data-id="${esc(u.id)}">View profile</button>
        <button type="button" class="btn btn--primary btn--sm" data-action="approve-kyc" data-id="${esc(u.id)}">${icon('check', 14)} Approve anyway</button>`;
    }
    const decision = approved ? `Approved · ${fmtDate(k.approvedAt)}` : `Sent back · ${fmtDate(k.reviewedAt || k.submittedAt)}`;
    return `<article class="kyc-card${pending ? '' : ' kyc-card--decided'}">
      <div class="kyc-doc">
        <button type="button" class="kyc-doc__thumb" data-action="view-doc" data-user="${esc(u.id)}" aria-label="View ${esc(u.name)}’s Aadhaar photo">
          <img src="${esc(k.aadhaarImage || '')}" alt="Aadhaar photo submitted by ${esc(u.name)}">
        </button>
        <div class="kyc-doc__meta"><span>${icon('file', 12)} Aadhaar · ${u.source === 'google' ? 'Google' : 'Mobile'}</span><span>${esc(fmtShortDate(k.submittedAt))}</span></div>
      </div>
      <div class="kyc-body">
        <div class="kyc-body__head">
          <div>
            <div class="eyebrow">${pending ? 'Awaiting your review' : approved ? 'Verified customer' : 'Returned for correction'}</div>
            <h3>${esc(u.name)}</h3>
          </div>
          <div class="tag-row">${statusTag}${hasTakenTruck(u.id) ? tagHTML('Verified+', { variant: 'verified', iconName: 'sparkle' }) : ''}</div>
        </div>
        <dl class="detail-grid">
          <div><dt>Aadhaar number</dt><dd class="mono">${esc(fmtAadhaar(k.aadhaarNumber))}</dd></div>
          <div><dt>Account mobile</dt><dd>${esc(fmtMobile(u.phone || '—'))}</dd></div>
          <div><dt>Alternate mobile</dt><dd>${esc(fmtMobile(k.altMobile))}</dd></div>
          <div><dt>Email</dt><dd>${esc(u.email || '—')}</dd></div>
          <div class="span-2"><dt>Address</dt><dd>${esc(k.address || '—')}, ${esc(k.city || '')}, ${esc(k.stateName || '')} ${esc(k.pincode || '')}</dd></div>
          <div><dt>Submitted</dt><dd>${esc(fmtDateTime(k.submittedAt))}</dd></div>
          <div><dt>${pending ? 'Sign-up method' : 'Decision'}</dt><dd>${pending ? (u.source === 'google' ? 'Google sign-in' : 'Mobile OTP') : esc(decision)}</dd></div>
          ${!pending && k.reviewNote ? `<div class="span-2"><dt>Note sent to customer</dt><dd>“${esc(k.reviewNote)}”</dd></div>` : ''}
        </dl>
        <div class="kyc-actions">
          <span class="kyc-actions__note">${note}</span>
          ${actions}
        </div>
      </div>
    </article>`;
  }

  function adminVerificationPage(user) {
    const pending = pendingKycUsers().sort((a, b) => new Date(a.kyc?.submittedAt || a.createdAt) - new Date(b.kyc?.submittedAt || b.createdAt));
    const approved = customers().filter((u) => u.kycStatus === 'approved').sort((a, b) => new Date(b.kyc?.approvedAt || 0) - new Date(a.kyc?.approvedAt || 0));
    const rejected = customers().filter((u) => u.kycStatus === 'rejected').sort((a, b) => new Date(b.kyc?.reviewedAt || 0) - new Date(a.kyc?.reviewedAt || 0));
    const counts = { pending: pending.length, approved: approved.length, rejected: rejected.length };
    const filter = ['pending', 'approved', 'rejected'].includes(ui.kycFilter) ? ui.kycFilter : 'pending';
    const lists = {
      pending: { list: pending, emptyIcon: 'checkCircle', emptyTitle: 'Queue clear', emptyText: 'Every customer application has been reviewed. New submissions from the sign-up form will land here automatically.' },
      approved: { list: approved, emptyIcon: 'shield', emptyTitle: 'No approved customers yet', emptyText: 'Approved customers will be listed here with their documents and decision date.' },
      rejected: { list: rejected, emptyIcon: 'alert', emptyTitle: 'Nothing sent back', emptyText: 'Applications that need a correction from the customer will appear here.' }
    };
    const current = lists[filter];
    const listHTML = current.list.length
      ? `<div class="kyc-list">${current.list.map(adminKycCardHTML).join('')}</div>`
      : `<div class="empty"><div class="empty__icon">${icon(current.emptyIcon, 18)}</div><h3>${esc(current.emptyTitle)}</h3><p>${esc(current.emptyText)}</p></div>`;
    return `${pageHead({
      eyebrow: `Admin console <span class="sep">/</span> KYC approvals`,
      title: 'Verify customers, <em>protect the board.</em>',
      desc: 'Customers submit Aadhaar, an alternate mobile number and address. Approving unlocks trucks and bidding for them; sending back asks for a fix.',
      actions: `<button type="button" class="btn btn--outline" data-action="nav" data-route="customers">${icon('users', 15)} All customers</button>`
    })}
    ${kycFilterTabs(counts, filter)}
    ${listHTML}`;
  }

  function adminCustomersPage(user) {
    const all = customers();
    const filters = [
      { key: 'all', label: 'All', list: all },
      { key: 'approved', label: 'Approved', list: all.filter((u) => u.kycStatus === 'approved') },
      { key: 'pending', label: 'In review', list: all.filter((u) => u.kycStatus === 'pending') },
      { key: 'attention', label: 'Needs action', list: all.filter((u) => u.kycStatus === 'rejected' || u.kycStatus === 'not_submitted') }
    ];
    const active = filters.find((f) => f.key === ui.custFilter) || filters[0];
    const pendingCount = pendingKycCount();
    const rows = active.list.map((u) => {
      const k = u.kyc || {};
      const bids = state.bids.filter((b) => b.userId === u.id);
      const accepted = bids.filter((b) => b.status === 'accepted').length;
      return `<tr>
        <td><div class="cell-main">${avatarHTML(u.name, 'sm', toneFor(u.id))}<div><strong>${esc(u.name)}</strong><span>${esc(u.email || 'No email on file')}</span></div></div></td>
        <td data-label="Contact"><div>${esc(fmtMobile(u.phone || '—'))}<span class="cell-sub">${k.altMobile ? `Alt ${esc(fmtMobile(k.altMobile))}` : 'No alternate number'}</span></div></td>
        <td data-label="City & joined"><div>${esc(u.city || '—')}<span class="cell-sub">Joined ${esc(fmtShortDate(u.createdAt))}</span></div></td>
        <td data-label="Aadhaar">${k.aadhaarNumber ? `<span class="cell-mono">${esc(maskAadhaar(k.aadhaarNumber))}</span>` : '<span class="cell-sub">Not submitted</span>'}</td>
        <td data-label="KYC & tags"><div class="tag-row">${userTagsHTML(u)}</div></td>
        <td data-label="Bids"><div><strong>${bids.length}</strong><span class="cell-sub">${accepted ? `${accepted} accepted` : 'None accepted'}</span></div></td>
        <td class="cell-action"><button type="button" class="btn btn--outline btn--xs" data-action="view-customer" data-id="${esc(u.id)}">Open</button></td>
      </tr>`;
    }).join('');
    const tableHTML = active.list.length
      ? `<div class="table-card"><div class="table-scroll"><table class="data-table data-table--cards" style="min-width:860px">
          <thead><tr><th>Customer</th><th>Contact</th><th>City &amp; joined</th><th>Aadhaar</th><th>KYC &amp; tags</th><th>Bids</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div></div>`
      : `<div class="empty"><div class="empty__icon">${icon('users', 18)}</div><h3>No customers in this view</h3><p>Try another filter — new sign-ups appear here the moment they create an account.</p></div>`;
    return `${pageHead({
      eyebrow: `Admin console <span class="sep">/</span> Customers`,
      title: 'Every customer, <em>accounted for.</em>',
      desc: 'A single register of customers, their verification tags and bidding history.',
      actions: `<button type="button" class="btn btn--primary" data-action="nav" data-route="verification">${icon('idcard', 15)} Review KYC${pendingCount ? ` · ${pendingCount}` : ''}</button>`
    })}
    <div class="tab-row" role="tablist" aria-label="Filter customers">${filters.map((f) => `<button type="button" class="tab-pill${active.key === f.key ? ' is-active' : ''}" data-action="cust-filter" data-filter="${f.key}">${esc(f.label)} <em>${f.list.length}</em></button>`).join('')}</div>
    ${tableHTML}`;
  }

  function adminTransportersPage(user) {
    const list = transporters();
    const cards = list.map((u) => {
      const fleet = trucksOf(u.id);
      const fleetIds = new Set(fleet.map((t) => t.id));
      const allBids = state.bids.filter((b) => fleetIds.has(b.truckId));
      const pending = allBids.filter((b) => b.status === 'pending').length;
      const accepted = allBids.filter((b) => b.status === 'accepted').length;
      return `<article class="transporter-card">
        <div class="transporter-card__head">
          ${avatarHTML(u.name, 'lg', toneFor(u.id))}
          <div style="flex:1;min-width:0">
            <h3>${esc(u.name)}</h3>
            <p>${esc(u.companyName || 'Independent transporter')} · ${esc(u.city || 'India')}</p>
          </div>
          ${tagHTML('Transporter', { variant: 'gray', iconName: 'truck' })}
        </div>
        <div class="transporter-card__contact">
          <span>${icon('phone', 13)} ${esc(fmtMobile(u.phone || '—'))}</span>
          <span>${icon('mail', 13)} ${esc(u.email || 'No email on file')}</span>
        </div>
        <div class="transporter-stats">
          <div><span>Trucks</span><strong>${fleet.length}</strong></div>
          <div><span>Open bids</span><strong>${pending}</strong></div>
          <div><span>Bookings</span><strong>${accepted}</strong></div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn--outline btn--sm" data-action="view-transporter" data-id="${esc(u.id)}" style="flex:1">${icon('eye', 14)} View fleet</button>
          <button type="button" class="btn btn--ghost btn--sm" data-action="view-bids-transporter" data-id="${esc(u.id)}">Bids ${allBids.length ? `· ${allBids.length}` : ''}</button>
        </div>
      </article>`;
    }).join('');
    return `${pageHead({
      eyebrow: `Admin console <span class="sep">/</span> Transporters`,
      title: 'The fleet owners, <em>in one place.</em>',
      desc: 'Transporter accounts are active as soon as they sign up. Open a fleet to see trucks, papers and bids.'
    })}
    ${list.length ? `<div class="filter-result"><span><strong>${list.length}</strong> transporter${list.length === 1 ? '' : 's'} · ${plural(state.trucks.length, 'truck')} across the network</span></div><div class="transporter-grid">${cards}</div>` : `<div class="empty"><div class="empty__icon">${icon('building', 18)}</div><h3>No transporters yet</h3><p>Transporter accounts created through sign-up will appear here.</p></div>`}`;
  }

  function adminBidsPage(user) {
    const filters = [
      { key: 'all', label: 'All', list: state.bids },
      { key: 'pending', label: 'Pending', list: state.bids.filter((b) => b.status === 'pending') },
      { key: 'accepted', label: 'Accepted', list: state.bids.filter((b) => b.status === 'accepted') },
      { key: 'declined', label: 'Declined', list: state.bids.filter((b) => b.status === 'declined') },
      { key: 'withdrawn', label: 'Withdrawn', list: state.bids.filter((b) => b.status === 'withdrawn') }
    ];
    const active = filters.find((f) => f.key === ui.bidFilter) || filters[0];
    const sorted = [...active.list].sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
    const rows = sorted.map((bid) => {
      const bidder = findUser(bid.userId);
      const truck = findTruck(bid.truckId);
      if (!bidder || !truck) return '';
      const owner = ownerOf(truck);
      return `<tr>
        <td><div class="cell-main">${avatarHTML(bidder.name, 'sm', toneFor(bidder.id))}<div><strong>${esc(bidder.name)}</strong><span>${esc(fmtMobile(bidder.phone || bidder.kyc?.altMobile))}</span></div></div></td>
        <td data-label="Truck"><div><strong style="font-weight:600">${esc(truck.title)}</strong><span class="cell-sub">${esc(truck.rcNumber || '')}</span></div></td>
        <td data-label="Route"><div>${esc(owner?.companyName || owner?.name || '—')}<span class="cell-sub">${esc(truck.fromCity)} → ${esc(truck.toCity)}</span></div></td>
        <td data-label="Amount"><div><span class="cell-money">${fmtMoney(bid.amount)}</span><span class="cell-sub">Base ${fmtMoney(truck.baseFare)}</span></div></td>
        <td data-label="Pickup">${esc(fmtShortDate(bid.pickupDate))}</td>
        <td data-label="Status">${bidStatusTag(bid.status)}</td>
        <td data-label="Updated"><span class="cell-sub" style="margin-top:0">${esc(timeAgo(bid.updatedAt || bid.createdAt))}</span></td>
        <td class="cell-action"><button type="button" class="btn btn--outline btn--xs" data-action="view-bid-detail" data-id="${esc(bid.id)}">Open</button></td>
      </tr>`;
    }).join('');
    const table = sorted.length
      ? `<div class="table-card"><div class="table-scroll"><table class="data-table data-table--cards" style="min-width:940px">
          <thead><tr><th>Bidder</th><th>Truck</th><th>Transporter &amp; route</th><th>Amount</th><th>Pickup</th><th>Status</th><th>Updated</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div></div>`
      : `<div class="empty"><div class="empty__icon">${icon('gavel', 18)}</div><h3>No bids in this view</h3><p>Try another filter. New bids from approved customers show up here instantly.</p></div>`;
    return `${pageHead({
      eyebrow: `Admin console <span class="sep">/</span> Bids`,
      title: 'Every bid, <em>above board.</em>',
      desc: 'Read-only view of every offer on the network — who bid, on which truck, for how much, and what the transporter decided.'
    })}
    <div class="tab-row" role="tablist" aria-label="Filter bids">${filters.map((f) => `<button type="button" class="tab-pill${active.key === f.key ? ' is-active' : ''}" data-action="bid-filter" data-filter="${f.key}">${esc(f.label)} <em>${f.list.length}</em></button>`).join('')}</div>
    ${table}`;
  }

  /* ==========================================================================
     MODALS
     ========================================================================== */
  function openTruckModal(truckId) {
    const user = currentUser();
    const truck = findTruck(truckId);
    if (!user || !truck || !truck.listed) return;
    if (user.role === 'customer' && user.kycStatus !== 'approved') { toast('Trucks unlock after your KYC is approved.', 'alert'); return; }
    const owner = ownerOf(truck);
    const ownerName = owner?.companyName || owner?.name || 'Transporter';
    const images = truck.images?.length ? truck.images : ['assets/hero.jpg'];
    const booked = truck.status === 'booked';
    const accepted = booked ? acceptedBidForTruck(truck.id) : null;
    const mine = Boolean(accepted && user.role === 'customer' && accepted.userId === user.id);
    const pending = user.role === 'customer' ? pendingBidByUser(truck.id, user.id) : null;
    const papers = [
      ['RC number', truck.rcNumber, ''],
      ['Pollution certificate', truck.pucNumber, truck.pucExpiry],
      ['Insurance', truck.insuranceNumber, truck.insuranceExpiry],
      ['National permit', truck.permitNumber, truck.permitExpiry],
      ['Fitness certificate', truck.fitnessNumber, truck.fitnessExpiry]
    ];
    const paperHTML = papers.map(([label, number, expiry]) => `<div class="paper-item">
        <span class="paper-item__check">${icon('check', 11)}</span>
        <div><strong>${esc(label)}</strong><span>${esc(number || '—')}${expiry ? ` · valid till ${esc(fmtDate(expiry))}` : ''}</span></div>
      </div>`).join('');
    const featureHTML = (truck.features || []).map((f) => `<span class="spec-pill">${icon('check', 11)} ${esc(f)}</span>`).join('');
    const thumbs = images.length > 1 ? `<div class="detail-gallery">${images.map((src, i) => `<button type="button" class="gallery-thumb${i === 0 ? ' is-active' : ''}" data-action="gallery-set" data-src="${esc(src)}" aria-label="Show photo ${i + 1}"><img src="${esc(src)}" alt=""></button>`).join('')}</div>` : '';

    let actions = '';
    let noteText = '';
    if (user.role === 'customer') {
      if (booked && mine) {
        actions = `<button type="button" class="btn btn--primary" data-action="nav" data-route="my-bids">View booking ${icon('arrowRight', 15)}</button>`;
        noteText = 'Your bid was accepted — this truck is marked as taken for you.';
      } else if (booked) {
        actions = `<button type="button" class="btn btn--outline" disabled>${icon('lock', 14)} Booked by another customer</button>`;
        noteText = 'This truck has already been taken. Browse the board for other open trucks.';
      } else if (pending) {
        actions = `<button type="button" class="btn btn--ghost" data-action="withdraw-bid" data-id="${esc(pending.id)}">Withdraw</button>
          <button type="button" class="btn btn--primary" data-action="open-bid" data-id="${esc(truck.id)}">Revise bid ${icon('edit', 14)}</button>`;
        noteText = `You have an open bid of ${fmtMoney(pending.amount)} awaiting the transporter’s response.`;
      } else {
        actions = `<button type="button" class="btn btn--primary" data-action="open-bid" data-id="${esc(truck.id)}">Place bid ${icon('arrowUpRight', 15)}</button>`;
        noteText = 'The transporter is notified the moment you bid.';
      }
    } else if (user.role === 'transporter' && truck.transporterId === user.id) {
      actions = `<button type="button" class="btn btn--primary" data-action="edit-truck" data-id="${esc(truck.id)}">${icon('edit', 15)} Edit listing</button>`;
      noteText = 'This is how approved customers see your truck.';
    }

    openModal(`
      <div class="modal-card modal-card--wide" role="dialog" aria-modal="true" aria-label="${esc(truck.title)}">
        <button type="button" class="icon-btn icon-btn--sm modal-close" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        <div class="modal-cover">
          <img id="truckMainImg" src="${esc(images[0])}" alt="${esc(truck.title)}">
          <div class="modal-cover__tags">
            ${tagHTML(truck.bodyType, { variant: 'paper' })}
            ${booked ? tagHTML(mine ? 'Truck taken' : 'Booked', { variant: 'solid' }) : tagHTML('Available', { variant: 'paper', dot: true })}
            ${truck.features?.includes('GPS tracking') ? tagHTML('GPS tracking', { variant: 'paper', iconName: 'pin' }) : ''}
          </div>
        </div>
        <div class="modal-pad">
          <div class="detail-top">
            <div>
              <h2>${esc(truck.title)}</h2>
              <div class="detail-route">${icon('pin', 15)}<span>${esc(truck.fromCity)} <span aria-hidden="true">→</span> ${esc(truck.toCity)}</span></div>
            </div>
            <span class="plate" style="margin-top:4px">${esc(truck.rcNumber || '')}</span>
          </div>
          ${thumbs}
          <div class="detail-specs">
            <div class="detail-spec"><span>Capacity</span><strong>${esc(truck.capacity)} T</strong></div>
            <div class="detail-spec"><span>Wheels</span><strong>${esc(truck.wheels)}</strong></div>
            <div class="detail-spec"><span>Available from</span><strong>${esc(fmtDate(truck.availableFrom))}</strong></div>
            <div class="detail-spec"><span>Body type</span><strong>${esc(truck.bodyType)}</strong></div>
          </div>
          <div class="detail-section">
            <h4>${icon('file', 14)} Papers &amp; compliance</h4>
            <div class="paper-list">${paperHTML}</div>
          </div>
          ${featureHTML ? `<div class="detail-section"><h4>${icon('sparkle', 14)} Included with this truck</h4><div class="field-row" style="justify-content:flex-start"><div class="check-grid">${featureHTML}</div></div></div>` : ''}
          ${truck.notes ? `<div class="detail-section"><h4>${icon('info', 14)} From the transporter</h4><div class="detail-note">${esc(truck.notes)}</div></div>` : ''}
          <div class="detail-section">
            <h4>${icon('building', 14)} Transporter</h4>
            <div class="detail-owner">
              ${avatarHTML(owner?.name || 'T', '', toneFor(owner?.id || 't'))}
              <div style="flex:1;min-width:0"><strong>${esc(ownerName)}</strong><span>${esc(owner?.name || '')}${owner?.phone ? ` · ${esc(fmtMobile(owner.phone))}` : ''}${user.role === 'transporter' ? '' : owner?.email ? ` · ${esc(owner.email)}` : ''}</span></div>
              ${tagHTML('Transporter', { variant: 'muted', iconName: 'truck' })}
            </div>
          </div>
          <div class="detail-foot">
            <div class="fare"><span>Base fare</span><strong>${fmtMoney(truck.baseFare)}</strong><div class="detail-foot__note">${esc(noteText)}</div></div>
            <div class="btn-row">${actions}</div>
          </div>
        </div>
      </div>`);
  }

  function openBidModal(truckId) {
    const user = currentUser();
    const truck = findTruck(truckId);
    if (!user || user.role !== 'customer' || user.kycStatus !== 'approved') { toast('Only approved customers can bid on trucks.', 'alert'); return; }
    if (!truck || truck.status !== 'available') { toast('This truck has already been taken.', 'alert'); return; }
    const owner = ownerOf(truck);
    const existing = pendingBidByUser(truck.id, user.id);
    const minDate = todayISO();
    const defaultDate = existing ? existing.pickupDate : (truck.availableFrom >= minDate ? truck.availableFrom : daysFromNow(1));
    const amount = existing ? existing.amount : truck.baseFare;
    const quick = [...new Set([Math.max(1000, truck.baseFare - 1000), truck.baseFare, truck.baseFare + 1000])];
    const quickHTML = quick.map((v) => `<button type="button" class="chip" data-action="bid-set" data-value="${v}">${fmtMoney(v)}</button>`).join('');
    openModal(`
      <div class="modal-card modal-card--md modal-pad" role="dialog" aria-modal="true" aria-label="${existing ? 'Revise bid' : 'Place a bid'}">
        <button type="button" class="icon-btn icon-btn--sm icon-btn--plain modal-close" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        <div class="modal-head" style="margin-bottom:12px">
          <div>
            <div class="eyebrow">${existing ? 'Revise bid' : 'Place a bid'}</div>
            <h2>${existing ? 'Revise your <em>bid.</em>' : 'Name your <em>fare.</em>'}</h2>
            <p class="modal-sub">${existing ? `Your open bid is ${fmtMoney(existing.amount)}. Update it and ${esc(shortName(owner))} is notified straight away.` : 'Offer a fare and a pickup date. The transporter sees your name, verification tags and contact details.'}</p>
          </div>
        </div>
        <form data-form="bid" data-truck="${esc(truck.id)}" novalidate>
          <div class="bid-truck">
            <img src="${esc(truck.images?.[0] || '')}" alt="">
            <div class="bid-truck__main"><strong>${esc(truck.title)}</strong><span>${esc(truck.fromCity)} → ${esc(truck.toCity)} · ${esc(truck.bodyType)}</span></div>
            <div class="bid-truck__fare"><span>Base fare</span><strong>${fmtMoney(truck.baseFare)}</strong></div>
          </div>
          <div class="field bid-amount">
            <label for="bidAmount">Your bid amount <span class="req">Required</span></label>
            <div class="input-group"><span class="input-group__prefix">₹</span><input id="bidAmount" name="amount" type="text" inputmode="numeric" maxlength="8" autocomplete="off" value="${esc(amount)}" data-autofocus></div>
            <div class="field-row">
              <span class="field-hint">Any amount from ₹1,000. Bids above or below base are allowed.</span>
              <span class="check-grid">${quickHTML}</span>
            </div>
          </div>
          <div class="form-grid" style="margin-top:14px;grid-template-columns:minmax(0,1fr)">
            <div class="field">
              <label for="bidPickup">Pickup date <span class="req">Required</span></label>
              <input class="input" id="bidPickup" name="pickupDate" type="date" min="${minDate}" value="${esc(defaultDate)}">
              <span class="field-hint">Truck is available from ${esc(fmtDate(truck.availableFrom))}.</span>
            </div>
            <div class="field">
              <label for="bidNote">Note for the transporter <span class="optional">Optional</span></label>
              <textarea class="textarea" id="bidNote" name="note" maxlength="240" rows="3" placeholder="Load type, loading help, timing…">${esc(existing?.note || '')}</textarea>
            </div>
          </div>
          <div class="form-error" data-form-error hidden></div>
          <div class="bid-tip">${icon('info', 14)}<span>${existing ? 'Revising keeps your original place in the request list and alerts the transporter again.' : 'You can revise or withdraw this bid any time until the transporter accepts it.'}</span></div>
          <div class="modal-foot">
            <button type="button" class="btn btn--ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn btn--primary">${icon('gavel', 15)} ${existing ? 'Update bid' : 'Submit bid'}</button>
          </div>
        </form>
      </div>`);
  }

  function openConfirmAccept(bidId) {
    const bid = state.bids.find((b) => b.id === bidId);
    if (!bid || bid.status !== 'pending') return;
    const bidder = findUser(bid.userId);
    const truck = findTruck(bid.truckId);
    if (!bidder || !truck) return;
    const others = pendingBidsForTruck(truck.id).filter((b) => b.id !== bid.id).length;
    openConfirm({
      title: `Take ${bidder.name}’s bid?`,
      body: others
        ? `Accepting marks ${truck.title} as taken for ${bidder.name}. ${plural(others, 'other open bid')} on this truck will be declined automatically and those customers notified.`
        : `Accepting marks ${truck.title} as taken for ${bidder.name}. ${bidder.name} earns Verified+ and Truck taken tags straight away.`,
      summary: [
        ['Customer', `${bidder.name} · ${bidder.city || 'Approved'}`],
        ['Truck', `${truck.title} · ${truck.rcNumber || ''}`],
        ['Bid amount', `${fmtMoney(bid.amount)} (base ${fmtMoney(truck.baseFare)})`],
        ['Pickup date', fmtDate(bid.pickupDate)]
      ],
      confirmLabel: 'Accept & take truck',
      iconName: 'check',
      onConfirm: () => acceptBid(bidId)
    });
  }

  function openDeclineModal(bidId) {
    const bid = state.bids.find((b) => b.id === bidId);
    if (!bid || bid.status !== 'pending') return;
    const bidder = findUser(bid.userId);
    const truck = findTruck(bid.truckId);
    if (!bidder || !truck) return;
    openModal(`
      <div class="modal-card modal-card--sm confirm-card" role="dialog" aria-modal="true" aria-label="Decline bid">
        <button type="button" class="icon-btn icon-btn--sm icon-btn--plain modal-close" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        <div class="confirm-icon">${icon('x', 20)}</div>
        <h2>Decline ${esc(bidder.name)}’s bid?</h2>
        <p>Their ${fmtMoney(bid.amount)} bid on ${esc(truck.title)} will be closed and they’ll be notified. The truck stays available for other bids.</p>
        <form data-form="decline-bid" data-id="${esc(bid.id)}" novalidate>
          <div class="field" style="margin-top:14px">
            <label for="declineNote">Reason for the customer <span class="optional">Optional</span></label>
            <textarea class="textarea" id="declineNote" name="note" maxlength="160" rows="3" placeholder="e.g. Pickup date doesn’t work for this truck." data-autofocus></textarea>
          </div>
          <div class="form-error" data-form-error hidden></div>
          <div class="modal-foot">
            <button type="button" class="btn btn--ghost" data-action="close-modal">Keep bid open</button>
            <button type="submit" class="btn btn--primary">Decline bid</button>
          </div>
        </form>
      </div>`);
  }

  function openRejectKycModal(userId) {
    const admin = currentUser();
    const u = findUser(userId);
    if (!admin || admin.role !== 'admin' || !u || u.role !== 'customer' || !u.kyc) return;
    const approved = u.kycStatus === 'approved';
    openModal(`
      <div class="modal-card modal-card--sm confirm-card" role="dialog" aria-modal="true" aria-label="Send KYC back">
        <button type="button" class="icon-btn icon-btn--sm icon-btn--plain modal-close" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        <div class="confirm-icon">${icon('alert', 20)}</div>
        <h2>${approved ? 'Send this approval back?' : 'Send application back?'}</h2>
        <p>${approved ? `${esc(u.name)} will lose access to the load board until they resubmit.` : `${esc(u.name)} will see your note and can fix the details and resubmit.`} A short, specific note helps.</p>
        <form data-form="reject-kyc" data-id="${esc(u.id)}" novalidate>
          <div class="field" style="margin-top:14px">
            <label for="rejectNote">Note for ${esc(shortName(u))} <span class="req">Required</span></label>
            <textarea class="textarea" id="rejectNote" name="note" maxlength="200" rows="3" placeholder="e.g. Aadhaar photo is blurred — please upload a clearer picture." data-autofocus></textarea>
          </div>
          <div class="form-error" data-form-error hidden></div>
          <div class="modal-foot">
            <button type="button" class="btn btn--ghost" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn btn--primary">${approved ? 'Send back for a fix' : 'Send note & decline'}</button>
          </div>
        </form>
      </div>`);
  }

  function openBidderModal(userId) {
    const viewer = currentUser();
    const u = findUser(userId);
    if (!viewer || !u || u.role !== 'customer') return;
    if (viewer.role === 'transporter' && !state.bids.some((b) => b.userId === u.id && trucksOf(viewer.id).some((t) => t.id === b.truckId))) return;
    if (viewer.role === 'customer' && viewer.id !== u.id) return;
    const k = u.kyc || {};
    const allowedIds = viewer.role === 'transporter' ? new Set(trucksOf(viewer.id).map((t) => t.id)) : null;
    const bids = state.bids
      .filter((b) => b.userId === u.id && (!allowedIds || allowedIds.has(b.truckId)))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const bidRows = bids.length ? bids.map((b) => {
      const truck = findTruck(b.truckId);
      return `<div class="bid-history-row">
        <div class="bid-history-row__main"><strong>${esc(truck?.title || 'Truck')}</strong><span>${esc(truck ? `${truck.fromCity} → ${truck.toCity}` : '')} · ${esc(timeAgo(b.createdAt))}</span></div>
        <div class="bid-history-row__side"><strong>${fmtMoney(b.amount)}</strong><div style="margin-top:4px">${bidStatusTag(b.status)}</div></div>
      </div>`;
    }).join('') : `<div class="empty-compact" style="margin-top:10px">No bids ${viewer.role === 'transporter' ? 'on your trucks' : 'placed'} yet.</div>`;
    const phone = digitsOnly(u.phone || k.altMobile || '');
    openModal(`
      <div class="modal-card modal-card--md modal-pad" role="dialog" aria-modal="true" aria-label="${esc(u.name)} profile">
        <button type="button" class="icon-btn icon-btn--sm icon-btn--plain modal-close" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        <div class="profile-head">
          ${avatarHTML(u.name, 'xl', toneFor(u.id))}
          <div>
            <div class="eyebrow">Customer profile</div>
            <h2>${esc(u.name)}</h2>
            <p>${esc(k.city ? `${k.city}, ${k.stateName}` : (u.city || 'India'))} · with the network since ${esc(fmtShortDate(u.createdAt))}</p>
            <div class="tag-row">${userTagsHTML(u)}</div>
          </div>
        </div>
        <dl class="detail-grid">
          <div><dt>Mobile</dt><dd>${esc(fmtMobile(u.phone || '—'))}</dd></div>
          <div><dt>Alternate mobile</dt><dd>${esc(fmtMobile(k.altMobile))}</dd></div>
          <div><dt>Email</dt><dd>${esc(u.email || '—')}</dd></div>
          <div><dt>Aadhaar</dt><dd class="mono">Verified · ${maskAadhaar(k.aadhaarNumber)}</dd></div>
          <div class="span-2"><dt>Address on file</dt><dd>${k.address ? `${esc(k.address)}, ${esc(k.city)}, ${esc(k.stateName)} ${esc(k.pincode)}` : '—'}</dd></div>
          <div><dt>KYC approved</dt><dd>${k.approvedAt ? esc(fmtDate(k.approvedAt)) : '—'}</dd></div>
          <div><dt>Bids ${viewer.role === 'transporter' ? 'on your trucks' : 'placed'}</dt><dd>${bids.length}</dd></div>
        </dl>
        <div class="detail-section">
          <h4>${icon('gavel', 14)} Bid history</h4>
          ${bidRows}
        </div>
        <div class="modal-foot">
          ${phone ? `<a class="btn btn--outline" href="tel:+91${esc(phone)}">${icon('phone', 14)} Call ${esc(shortName(u))}</a>` : ''}
          <button type="button" class="btn btn--primary" data-action="close-modal">Close</button>
        </div>
      </div>`);
  }

  function openCustomerModal(userId) {
    const viewer = currentUser();
    const u = findUser(userId);
    if (!viewer || viewer.role !== 'admin' || !u || u.role !== 'customer') return;
    const k = u.kyc || {};
    const bids = state.bids.filter((b) => b.userId === u.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const bidRows = bids.length ? bids.slice(0, 5).map((b) => {
      const truck = findTruck(b.truckId);
      return `<div class="bid-history-row">
        <div class="bid-history-row__main"><strong>${esc(truck?.title || 'Truck')}</strong><span>${esc(truck ? `${truck.fromCity} → ${truck.toCity}` : '')} · ${esc(timeAgo(b.createdAt))}</span></div>
        <div class="bid-history-row__side"><strong>${fmtMoney(b.amount)}</strong><div style="margin-top:4px">${bidStatusTag(b.status)}</div></div>
      </div>`;
    }).join('') : `<div class="empty-compact" style="margin-top:10px">No bids placed yet.</div>`;
    const docRow = k.aadhaarImage
      ? `<div class="doc-view-row">
          <div class="doc-thumb-sm"><img src="${esc(k.aadhaarImage)}" alt="Aadhaar photo"></div>
          <div class="doc-view-row__text"><strong>Aadhaar photo</strong><span>Uploaded ${esc(fmtDateTime(k.submittedAt))} · ${u.source === 'google' ? 'Google' : 'Mobile OTP'} sign-up</span></div>
          <button type="button" class="btn btn--outline btn--sm" data-action="view-doc" data-user="${esc(u.id)}">${icon('eye', 14)} View document</button>
        </div>`
      : `<div class="empty-compact" style="margin-top:16px">No KYC documents submitted yet. This customer can’t see trucks until they submit and are approved.</div>`;
    openModal(`
      <div class="modal-card modal-card--md modal-pad" role="dialog" aria-modal="true" aria-label="${esc(u.name)} profile">
        <button type="button" class="icon-btn icon-btn--sm icon-btn--plain modal-close" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        <div class="profile-head">
          ${avatarHTML(u.name, 'xl', toneFor(u.id))}
          <div>
            <div class="eyebrow">Customer profile</div>
            <h2>${esc(u.name)}</h2>
            <p>${esc(u.email || 'No email')} · ${esc(fmtMobile(u.phone || '—'))}</p>
            <div class="tag-row">${userTagsHTML(u)}</div>
          </div>
        </div>
        <dl class="detail-grid">
          <div><dt>Account mobile</dt><dd>${esc(fmtMobile(u.phone || '—'))}</dd></div>
          <div><dt>Alternate mobile</dt><dd>${esc(fmtMobile(k.altMobile))}</dd></div>
          <div><dt>Aadhaar number</dt><dd class="mono">${k.aadhaarNumber ? esc(fmtAadhaar(k.aadhaarNumber)) : 'Not submitted'}</dd></div>
          <div><dt>Sign-up</dt><dd>${u.source === 'google' ? 'Google sign-in' : 'Mobile OTP'} · ${esc(fmtShortDate(u.createdAt))}</dd></div>
          <div class="span-2"><dt>Address on file</dt><dd>${k.address ? `${esc(k.address)}, ${esc(k.city)}, ${esc(k.stateName)} ${esc(k.pincode)}` : '—'}</dd></div>
          ${k.submittedAt ? `<div><dt>Submitted</dt><dd>${esc(fmtDateTime(k.submittedAt))}</dd></div>` : ''}
          <div><dt>KYC decision</dt><dd>${u.kycStatus === 'approved' ? `Approved · ${esc(fmtDate(k.approvedAt))}` : u.kycStatus === 'pending' ? 'Pending review' : u.kycStatus === 'rejected' ? `Sent back · ${esc(fmtDate(k.reviewedAt || k.submittedAt))}` : 'Not submitted'}</dd></div>
          ${k.reviewNote ? `<div class="span-2"><dt>Note sent</dt><dd>“${esc(k.reviewNote)}”</dd></div>` : ''}
        </dl>
        ${docRow}
        <div class="detail-section">
          <h4>${icon('gavel', 14)} Bids · ${bids.length}</h4>
          ${bidRows}
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn--ghost" data-action="close-modal">Close</button>
          ${u.kycStatus === 'pending' ? `<button type="button" class="btn btn--primary" data-action="nav" data-route="verification">${icon('idcard', 15)} Review KYC</button>` : ''}
        </div>
      </div>`);
  }

  function openTransporterModal(userId) {
    const viewer = currentUser();
    const u = findUser(userId);
    if (!viewer || viewer.role !== 'admin' || !u || u.role !== 'transporter') return;
    const fleet = trucksOf(u.id);
    const fleetRows = fleet.length ? fleet.map((t) => {
      const pending = pendingBidsForTruck(t.id).length;
      const accepted = acceptedBidForTruck(t.id);
      const acceptedUser = accepted ? findUser(accepted.userId) : null;
      return `<div class="modal-fleet-row">
        <img src="${esc(t.images?.[0] || '')}" alt="">
        <div class="modal-fleet-row__main"><strong>${esc(t.title)}</strong><span>${esc(t.fromCity)} → ${esc(t.toCity)} · ${esc(t.rcNumber || '')}</span></div>
        <div class="modal-fleet-row__side"><strong>${fmtMoney(t.baseFare)}</strong><span>${accepted && acceptedUser ? `Taken by ${esc(shortName(acceptedUser))}` : pending ? `${plural(pending, 'open bid')}` : 'No bids'}</span></div>
      </div>`;
    }).join('') : `<div class="empty-compact" style="margin-top:10px">This transporter hasn’t listed any trucks yet.</div>`;
    openModal(`
      <div class="modal-card modal-card--md modal-pad" role="dialog" aria-modal="true" aria-label="${esc(u.name)} fleet">
        <button type="button" class="icon-btn icon-btn--sm icon-btn--plain modal-close" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        <div class="profile-head">
          ${avatarHTML(u.name, 'xl', toneFor(u.id))}
          <div>
            <div class="eyebrow">Transporter profile</div>
            <h2>${esc(u.name)}</h2>
            <p>${esc(u.companyName || 'Independent transporter')} · ${esc(u.city || 'India')}</p>
            <div class="tag-row">${tagHTML('Transporter', { variant: 'gray', iconName: 'truck' })}${tagHTML('Active', { variant: 'solid', dot: true })}</div>
          </div>
        </div>
        <dl class="detail-grid">
          <div><dt>Mobile</dt><dd>${esc(fmtMobile(u.phone || '—'))}</dd></div>
          <div><dt>Email</dt><dd>${esc(u.email || '—')}</dd></div>
          <div><dt>Joined</dt><dd>${esc(fmtDate(u.createdAt))}</dd></div>
          <div><dt>Sign-up</dt><dd>${u.source === 'google' ? 'Google sign-in' : 'Mobile OTP'}</dd></div>
        </dl>
        <div class="detail-section">
          <h4>${icon('truck', 14)} Fleet · ${fleet.length} truck${fleet.length === 1 ? '' : 's'}</h4>
          ${fleetRows}
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn--primary" data-action="close-modal">Close</button>
        </div>
      </div>`);
  }

  function openTransporterBidsModal(userId) {
    const viewer = currentUser();
    const u = findUser(userId);
    if (!viewer || viewer.role !== 'admin' || !u || u.role !== 'transporter') return;
    const ids = new Set(trucksOf(u.id).map((t) => t.id));
    const bids = state.bids.filter((b) => ids.has(b.truckId)).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const rows = bids.length ? bids.map((b) => {
      const bidder = findUser(b.userId);
      const truck = findTruck(b.truckId);
      return `<div class="bid-history-row">
        <div class="bid-history-row__main"><strong>${esc(bidder?.name || 'Customer')} → ${esc(truck?.title || 'Truck')}</strong><span>${esc(truck ? `${truck.fromCity} → ${truck.toCity}` : '')} · pickup ${esc(fmtShortDate(b.pickupDate))} · ${esc(timeAgo(b.createdAt))}</span></div>
        <div class="bid-history-row__side"><strong>${fmtMoney(b.amount)}</strong><div style="margin-top:4px">${bidStatusTag(b.status)}</div></div>
      </div>`;
    }).join('') : `<div class="empty-compact" style="margin-top:10px">No bids on this transporter’s trucks yet.</div>`;
    openModal(`
      <div class="modal-card modal-card--md modal-pad" role="dialog" aria-modal="true" aria-label="${esc(u.name)} bids">
        <button type="button" class="icon-btn icon-btn--sm icon-btn--plain modal-close" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        <div class="modal-head">
          <div><div class="eyebrow">Bids · ${esc(u.companyName || u.name)}</div><h2>${esc(u.name)}’s bids.</h2><p class="modal-sub">Every offer placed on this transporter’s trucks.</p></div>
        </div>
        ${rows}
        <div class="modal-foot"><button type="button" class="btn btn--primary" data-action="close-modal">Close</button></div>
      </div>`);
  }

  function openDocModal(userId) {
    const viewer = currentUser();
    const u = findUser(userId);
    if (!viewer || !u) return;
    const isSelf = viewer.id === u.id;
    const isAdmin = viewer.role === 'admin';
    const isAssignedTransporter = viewer.role === 'transporter' && state.bids.some((b) => b.userId === u.id && b.status === 'accepted' && trucksOf(viewer.id).some((t) => t.id === b.truckId));
    if (!isAdmin && !isSelf && !isAssignedTransporter) { toast('You can’t open this document.', 'alert'); return; }
    const k = u.kyc || {};
    if (!k.aadhaarImage) { toast('No document on file.', 'alert'); return; }
    openModal(`
      <div class="modal-card doc-modal" role="dialog" aria-modal="true" aria-label="Aadhaar document">
        <div class="doc-modal__bar">
          <div><strong>Aadhaar photo · ${esc(u.name)}</strong><span>${k.submittedAt ? `Submitted ${esc(fmtDateTime(k.submittedAt))}` : 'On file'} · demo document, not a real ID</span></div>
          <button type="button" class="icon-btn icon-btn--sm icon-btn--plain" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        </div>
        <div class="doc-modal__img"><img src="${esc(k.aadhaarImage)}" alt="Aadhaar document of ${esc(u.name)}"></div>
        <div class="doc-modal__foot">${icon('info', 14)}<span>Shown in greyscale to match the demo theme. In this front-end demo the document lives only in this browser’s local storage.</span></div>
      </div>`);
  }

  function openBidDetailModal(bidId) {
    const viewer = currentUser();
    const bid = state.bids.find((b) => b.id === bidId);
    if (!viewer || !bid) return;
    const bidder = findUser(bid.userId);
    const truck = findTruck(bid.truckId);
    const owner = ownerOf(truck);
    if (!bidder || !truck || !owner) return;
    const allowed = viewer.role === 'admin' || viewer.id === bidder.id || (viewer.role === 'transporter' && truck.transporterId === viewer.id);
    if (!allowed) return;
    const rows = [
      ['Status', ''],
      ['Bidder', `${bidder.name}${bidder.phone ? ` · ${fmtMobile(bidder.phone)}` : ''}`],
      ['Transporter', `${owner.companyName || owner.name}`],
      ['Truck', `${truck.title} · ${truck.rcNumber || ''}`],
      ['Route', `${truck.fromCity} → ${truck.toCity}`],
      ['Bid amount', `${fmtMoney(bid.amount)} · base ${fmtMoney(truck.baseFare)}`],
      ['Pickup date', fmtDate(bid.pickupDate)],
      ['Placed', fmtDateTime(bid.createdAt)],
      ['Last updated', fmtDateTime(bid.updatedAt || bid.createdAt)]
    ];
    if (bid.status === 'accepted') rows.push(['Booking ref', bookingRef(bid)], ['Confirmed', fmtDateTime(bid.decidedAt || bid.updatedAt)]);
    if (bid.status === 'declined') rows.push(['Declined', fmtDateTime(bid.decidedAt || bid.updatedAt)], ['Outcome', declineReasonText(bid)]);
    if (bid.status === 'withdrawn') rows.push(['Withdrawn', fmtDateTime(bid.decidedAt || bid.updatedAt)]);
    const summaryRows = rows.map(([k, v]) => k === 'Status'
      ? `<div class="confirm-summary__row"><span>Status</span><span>${bidStatusTag(bid.status)}</span></div>`
      : `<div class="confirm-summary__row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('');
    openModal(`
      <div class="modal-card modal-card--sm modal-pad" role="dialog" aria-modal="true" aria-label="Bid details">
        <button type="button" class="icon-btn icon-btn--sm icon-btn--plain modal-close" data-action="close-modal" aria-label="Close">${icon('x', 16)}</button>
        <div class="modal-head" style="margin-bottom:12px">
          <div><div class="eyebrow">Bid details</div><h2>${esc(truck.title)}</h2><p class="modal-sub">${esc(truck.fromCity)} → ${esc(truck.toCity)}</p></div>
        </div>
        <div class="confirm-summary" style="margin-top:0">${summaryRows}</div>
        ${bid.note ? `<div class="detail-note" style="margin-top:12px"><strong>Customer note:</strong> ${esc(bid.note)}</div>` : ''}
        <div class="modal-foot"><button type="button" class="btn btn--primary" data-action="close-modal">Close</button></div>
      </div>`);
  }

  /* ==========================================================================
     BUSINESS ACTIONS
     ========================================================================== */
  function submitBid(form) {
    const user = currentUser();
    clearFormError(form);
    if (!user || user.role !== 'customer' || user.kycStatus !== 'approved') { closeModal(); renderApp(); return; }
    const truck = findTruck(form.dataset.truck);
    if (!truck || truck.status !== 'available' || !truck.listed) {
      closeModal(); renderApp(); toast('This truck has already been taken.', 'alert'); return;
    }
    const rawAmount = digitsOnly(fieldValue(form, 'amount'));
    const amount = rawAmount ? Number(rawAmount) : NaN;
    const pickupDate = fieldValue(form, 'pickupDate');
    const note = fieldValue(form, 'note').slice(0, 240);
    const existing = pendingBidByUser(truck.id, user.id);
    if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount < 1000 || amount > 10000000) {
      return setFormError(form, 'Enter a bid amount between ₹1,000 and ₹1,00,00,000.', ['amount']);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pickupDate) || Number.isNaN(new Date(`${pickupDate}T00:00:00`).getTime())) {
      return setFormError(form, 'Choose a pickup date.', ['pickupDate']);
    }
    if (pickupDate < todayISO()) return setFormError(form, 'Pickup date can’t be in the past.', ['pickupDate']);
    const owner = ownerOf(truck);
    const now = nowISO();
    const revising = Boolean(existing && existing.status === 'pending');
    const ok = commit((draft) => {
      if (revising) {
        const target = draft.bids.find((b) => b.id === existing.id);
        target.amount = amount; target.pickupDate = pickupDate; target.note = note; target.updatedAt = now;
        notifyIn(draft, truck.transporterId, { type: 'bid', title: `Bid revised by ${user.name}`, body: `${fmtMoney(amount)} for ${truck.title} · ${truck.fromCity} → ${truck.toCity}`, link: 'requests' });
      } else {
        draft.bids.push({
          id: uid('b'), truckId: truck.id, userId: user.id, amount, pickupDate, note, status: 'pending',
          createdAt: now, updatedAt: now, decidedAt: null, declinedReason: null, declineNote: ''
        });
        notifyIn(draft, truck.transporterId, { type: 'bid', title: `New bid from ${user.name}`, body: `${fmtMoney(amount)} for ${truck.title} · ${truck.fromCity} → ${truck.toCity}`, link: 'requests' });
        notifyIn(draft, user.id, { type: 'bid', title: 'Bid submitted', body: `${fmtMoney(amount)} for ${truck.title} is awaiting ${owner?.name || 'the transporter'}’s response.`, link: 'my-bids', read: true });
        notifyAdminsIn(draft, { type: 'bid', title: 'New bid on the network', body: `${user.name} bid ${fmtMoney(amount)} on ${truck.title}.`, link: 'bids' });
      }
    });
    if (!ok) return;
    closeModal();
    renderApp();
    toast(revising ? 'Bid updated. The transporter has been notified.' : `Bid placed at ${fmtMoney(amount)}. ${owner?.name || 'The transporter'} has been notified.`);
  }

  function withdrawBid(bidId) {
    const user = currentUser();
    const bid = state.bids.find((b) => b.id === bidId);
    if (!user || !bid || bid.userId !== user.id || bid.status !== 'pending') return;
    const truck = findTruck(bid.truckId);
    const now = nowISO();
    const ok = commit((draft) => {
      const target = draft.bids.find((b) => b.id === bidId);
      target.status = 'withdrawn'; target.decidedAt = now; target.updatedAt = now; target.declinedReason = null;
      if (truck) notifyIn(draft, truck.transporterId, { type: 'bid', title: `Bid withdrawn by ${user.name}`, body: `The ${fmtMoney(bid.amount)} bid on ${truck.title} was withdrawn by the customer.`, link: 'requests' });
    });
    if (!ok) return;
    closeModal();
    renderApp();
    toast('Bid withdrawn.');
  }

  function openWithdrawConfirm(bidId) {
    const bid = state.bids.find((b) => b.id === bidId);
    if (!bid || bid.status !== 'pending') return;
    const truck = findTruck(bid.truckId);
    openConfirm({
      title: 'Withdraw this bid?',
      body: `Your ${fmtMoney(bid.amount)} bid for ${truck ? truck.title : 'this truck'} will leave the transporter’s request list. You can always place a fresh bid later if the truck is still open.`,
      confirmLabel: 'Withdraw bid',
      iconName: 'x',
      onConfirm: () => withdrawBid(bidId)
    });
  }

  function acceptBid(bidId) {
    const user = currentUser();
    const bid = state.bids.find((b) => b.id === bidId);
    const truck = bid ? findTruck(bid.truckId) : null;
    if (!user || user.role !== 'transporter' || !bid || !truck || truck.transporterId !== user.id || bid.status !== 'pending' || truck.status !== 'available') {
      closeModal(); return;
    }
    const bidder = findUser(bid.userId);
    const ownerName = user.companyName || user.name;
    const now = nowISO();
    const ok = commit((draft) => {
      const t = draft.trucks.find((x) => x.id === truck.id);
      const b = draft.bids.find((x) => x.id === bid.id);
      b.status = 'accepted'; b.decidedAt = now; b.updatedAt = now; b.declinedReason = null;
      t.status = 'booked'; t.acceptedBidId = b.id;
      draft.bids.filter((x) => x.truckId === truck.id && x.id !== bid.id && x.status === 'pending').forEach((other) => {
        other.status = 'declined'; other.declinedReason = 'another_bid'; other.decidedAt = now; other.updatedAt = now;
        notifyIn(draft, other.userId, { type: 'bid', title: 'Bid not accepted', body: `${ownerName} chose another bid for ${truck.title}. Your ${fmtMoney(other.amount)} bid was closed.`, link: 'my-bids' });
      });
      notifyIn(draft, bid.userId, { type: 'booking', title: 'Truck taken — booking confirmed', body: `Your ${fmtMoney(bid.amount)} bid for ${truck.title} was accepted by ${ownerName}. Pickup on ${fmtDate(bid.pickupDate)}.`, link: 'my-bids' });
      notifyIn(draft, user.id, { type: 'booking', title: `You assigned ${truck.title}`, body: `${bidder?.name || 'The customer'}’s bid of ${fmtMoney(bid.amount)} was accepted. Pickup on ${fmtDate(bid.pickupDate)}.`, link: 'requests', read: true });
      notifyAdminsIn(draft, { type: 'booking', title: 'Booking confirmed', body: `${bidder?.name || 'A customer'} booked ${truck.title} from ${ownerName} for ${fmtMoney(bid.amount)}.`, link: 'bids' });
    });
    if (!ok) return;
    closeModal();
    renderApp();
    toast(`${bidder?.name || 'Customer'}’s bid accepted — ${truck.title} is marked as taken.`);
  }

  function submitDecline(form) {
    const user = currentUser();
    clearFormError(form);
    const bid = state.bids.find((b) => b.id === form.dataset.id);
    const truck = bid ? findTruck(bid.truckId) : null;
    if (!user || user.role !== 'transporter' || !bid || !truck || truck.transporterId !== user.id || bid.status !== 'pending') { closeModal(); return; }
    const note = fieldValue(form, 'note').slice(0, 160);
    const ownerName = user.companyName || user.name;
    const now = nowISO();
    const ok = commit((draft) => {
      const target = draft.bids.find((b) => b.id === bid.id);
      target.status = 'declined'; target.declinedReason = 'transporter_declined'; target.declineNote = note;
      target.decidedAt = now; target.updatedAt = now;
      notifyIn(draft, bid.userId, { type: 'bid', title: 'Bid not accepted', body: `${ownerName} didn’t accept your ${fmtMoney(bid.amount)} bid for ${truck.title}.${note ? ` Note: “${note}”` : ''}`, link: 'my-bids' });
    });
    if (!ok) return;
    closeModal();
    renderApp();
    toast('Bid declined. The customer has been notified.');
  }

  function approveKyc(userId) {
    const admin = currentUser();
    const u = findUser(userId);
    if (!admin || admin.role !== 'admin' || !u || u.role !== 'customer' || !u.kyc || u.kycStatus === 'approved') { closeModal(); return; }
    const now = nowISO();
    const ok = commit((draft) => {
      const t = draft.users.find((x) => x.id === userId);
      t.kycStatus = 'approved'; t.kyc.approvedAt = now; t.kyc.approvedBy = 'Amit'; t.kyc.reviewNote = '';
      if (t.kyc.city && t.kyc.stateName) t.city = `${t.kyc.city}, ${t.kyc.stateName}`;
      notifyIn(draft, t.id, { type: 'kyc', title: 'KYC approved', body: 'Amit verified your documents. Trucks and bidding are now unlocked.', link: 'browse' });
    });
    if (!ok) return;
    closeModal();
    renderApp();
    toast(`${u.name} approved. Their load board is now unlocked.`);
  }

  function submitRejectKyc(form) {
    const admin = currentUser();
    clearFormError(form);
    const u = findUser(form.dataset.id);
    if (!admin || admin.role !== 'admin' || !u || u.role !== 'customer' || !u.kyc) { closeModal(); return; }
    const note = fieldValue(form, 'note').slice(0, 200);
    if (note.length < 4) return setFormError(form, 'Add a short note so the customer knows what to fix.', ['note']);
    const wasApproved = u.kycStatus === 'approved';
    const now = nowISO();
    const ok = commit((draft) => {
      const t = draft.users.find((x) => x.id === u.id);
      t.kycStatus = 'rejected'; t.kyc.reviewNote = note; t.kyc.reviewedAt = now; t.kyc.approvedAt = null; t.kyc.approvedBy = null;
      notifyIn(draft, t.id, { type: 'kyc', title: 'KYC needs a small fix', body: `Amit reviewed your application: “${note}”. Update your details and resubmit.`, link: 'verification' });
    });
    if (!ok) return;
    closeModal();
    renderApp();
    toast(wasApproved ? `${u.name}’s approval was sent back.` : 'Application sent back with your note.');
  }

  function submitKyc(form) {
    const user = currentUser();
    clearFormError(form);
    if (!user || user.role !== 'customer') return;
    const aadhaar = digitsOnly(fieldValue(form, 'aadhaar'));
    const alt = digitsOnly(fieldValue(form, 'alt'));
    const address = fieldValue(form, 'address');
    const city = fieldValue(form, 'city');
    const stateName = fieldValue(form, 'stateName');
    const pincode = digitsOnly(fieldValue(form, 'pincode'));
    const image = currentKycImage(user);
    const errs = [];
    if (!/^[2-9]\d{11}$/.test(aadhaar)) errs.push({ names: ['aadhaar'], msg: 'Enter a valid 12-digit Aadhaar number (it can’t start with 0 or 1).' });
    if (!validMobile(alt)) errs.push({ names: ['alt'], msg: 'Enter a valid 10-digit alternate mobile number starting with 6–9.' });
    else if (user.phone && alt === user.phone) errs.push({ names: ['alt'], msg: 'Alternate mobile must be different from your sign-in number.' });
    if (address.length < 5) errs.push({ names: ['address'], msg: 'Enter your address — house or flat, street and area.' });
    if (city.length < 2) errs.push({ names: ['city'], msg: 'Enter your city.' });
    if (!STATES.includes(stateName)) errs.push({ names: ['stateName'], msg: 'Select your state.' });
    if (!/^\d{6}$/.test(pincode)) errs.push({ names: ['pincode'], msg: 'Enter a valid 6-digit PIN code.' });
    if (!image) errs.push({ names: [], msg: 'Add an Aadhaar photo — upload one or use the sample.' });
    if (errs.length) return setFormError(form, errs[0].msg, errs.flatMap((e) => e.names));
    const now = nowISO();
    ui.kycFormImage = null;
    ui.kycImageTouched = false;
    ui._scrollTop = true;
    const ok = commit((draft) => {
      const t = draft.users.find((x) => x.id === user.id);
      t.kyc = {
        aadhaarNumber: aadhaar, aadhaarImage: image, altMobile: alt, address, city, stateName, pincode,
        submittedAt: now, approvedAt: null, approvedBy: null, reviewedAt: null, reviewNote: ''
      };
      t.kycStatus = 'pending';
      t.city = `${city}, ${stateName}`;
      notifyAdminsIn(draft, { type: 'kyc', title: 'New KYC submission', body: `${user.name} submitted Aadhaar and contact details for review.`, link: 'verification' });
      notifyIn(draft, user.id, { type: 'kyc', title: 'KYC submitted', body: 'Amit will review your documents shortly. Trucks unlock after approval.', link: 'verification', read: true });
    });
    if (!ok) { ui._scrollTop = false; return; }
    toast('KYC submitted. Amit will review it shortly.');
  }

  function submitTruckForm(form) {
    const user = currentUser();
    clearFormError(form);
    if (!user || user.role !== 'transporter') return;
    const editingId = form.dataset.id || '';
    const existing = editingId ? findTruck(editingId) : null;
    if (existing && existing.transporterId !== user.id) return;

    const v = {
      title: fieldValue(form, 'title'),
      bodyType: fieldValue(form, 'bodyType'),
      capacityRaw: fieldValue(form, 'capacity'),
      wheels: fieldValue(form, 'wheels'),
      baseFareRaw: digitsOnly(fieldValue(form, 'baseFare')),
      availableFrom: fieldValue(form, 'availableFrom'),
      fromCity: fieldValue(form, 'fromCity'),
      toCity: fieldValue(form, 'toCity'),
      notes: fieldValue(form, 'notes').slice(0, 400),
      rcNumber: fieldValue(form, 'rcNumber').toUpperCase(),
      pucNumber: fieldValue(form, 'pucNumber'),
      pucExpiry: fieldValue(form, 'pucExpiry'),
      insuranceNumber: fieldValue(form, 'insuranceNumber'),
      insuranceExpiry: fieldValue(form, 'insuranceExpiry'),
      permitNumber: fieldValue(form, 'permitNumber'),
      permitExpiry: fieldValue(form, 'permitExpiry'),
      fitnessNumber: fieldValue(form, 'fitnessNumber'),
      fitnessExpiry: fieldValue(form, 'fitnessExpiry'),
      features: $$('input[name="features"]:checked', form).map((el) => el.value)
    };
    const errs = [];
    const today = todayISO();
    const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T00:00:00`).getTime());
    if (v.title.length < 2) errs.push({ names: ['title'], msg: 'Add the truck make and model.' });
    if (!BODY_TYPES.includes(v.bodyType)) errs.push({ names: ['bodyType'], msg: 'Choose a body type.' });
    const capacity = Number(v.capacityRaw);
    if (!v.capacityRaw || !Number.isFinite(capacity) || capacity < 1 || capacity > 60) errs.push({ names: ['capacity'], msg: 'Enter a capacity between 1 and 60 tonnes.' });
    if (!WHEELS.includes(v.wheels)) errs.push({ names: ['wheels'], msg: 'Choose the number of wheels.' });
    const baseFare = Number(v.baseFareRaw);
    if (!v.baseFareRaw || !Number.isInteger(baseFare) || baseFare < 1000 || baseFare > 1000000) errs.push({ names: ['baseFare'], msg: 'Enter a base fare between ₹1,000 and ₹10,00,000.' });
    if (!validDate(v.availableFrom)) errs.push({ names: ['availableFrom'], msg: 'Pick an available-from date.' });
    else if (v.availableFrom < today) errs.push({ names: ['availableFrom'], msg: 'Available-from date can’t be in the past.' });
    if (v.fromCity.length < 2) errs.push({ names: ['fromCity'], msg: 'Enter the starting city.' });
    if (v.toCity.length < 2) errs.push({ names: ['toCity'], msg: 'Enter the destination city.' });
    else if (norm(v.fromCity) === norm(v.toCity)) errs.push({ names: ['toCity'], msg: 'Destination should be different from the starting city.' });
    if (v.rcNumber.length < 4) errs.push({ names: ['rcNumber'], msg: 'Enter the RC number.' });
    const paperChecks = [
      ['pucNumber', 'pucExpiry', 'PUC number', 'PUC expiry'],
      ['insuranceNumber', 'insuranceExpiry', 'insurance policy number', 'insurance expiry'],
      ['permitNumber', 'permitExpiry', 'permit number', 'permit expiry'],
      ['fitnessNumber', 'fitnessExpiry', 'fitness certificate number', 'fitness expiry']
    ];
    paperChecks.forEach(([numKey, expKey, numLabel, expLabel]) => {
      if (v[numKey].length < 4) errs.push({ names: [numKey], msg: `Enter the ${numLabel}.` });
      if (!validDate(v[expKey])) errs.push({ names: [expKey], msg: `Pick the ${expLabel} date.` });
      else if (v[expKey] < today) errs.push({ names: [expKey], msg: `The ${numLabel.replace(' number', '')} has expired. Update it before saving.` });
    });
    if (!ui.truckFormImages.length) errs.push({ names: [], msg: 'Add at least one truck photo before saving.' });
    if (errs.length) return setFormError(form, errs[0].msg, errs.flatMap((e) => e.names));

    const payload = {
      title: v.title, bodyType: v.bodyType, capacity, wheels: v.wheels, fromCity: v.fromCity, toCity: v.toCity,
      baseFare, availableFrom: v.availableFrom, images: [...ui.truckFormImages], rcNumber: v.rcNumber,
      pucNumber: v.pucNumber, pucExpiry: v.pucExpiry, insuranceNumber: v.insuranceNumber, insuranceExpiry: v.insuranceExpiry,
      permitNumber: v.permitNumber, permitExpiry: v.permitExpiry, fitnessNumber: v.fitnessNumber, fitnessExpiry: v.fitnessExpiry,
      features: v.features, notes: v.notes
    };
    const now = nowISO();
    const wasEditing = Boolean(existing);
    const ok = commit((draft) => {
      if (existing) {
        const idx = draft.trucks.findIndex((t) => t.id === existing.id);
        if (idx >= 0) draft.trucks[idx] = { ...draft.trucks[idx], ...payload };
        return;
      }
      draft.trucks.push({ id: uid('t'), transporterId: user.id, ...payload, listed: true, status: 'available', acceptedBidId: null, createdAt: now });
      notifyAdminsIn(draft, { type: 'truck', title: 'New truck listed', body: `${user.name} listed ${v.title} · ${v.fromCity} → ${v.toCity}.`, link: 'transporters' });
      draft.users.filter((u) => u.role === 'customer' && u.kycStatus === 'approved').forEach((c) => {
        notifyIn(draft, c.id, { type: 'truck', title: 'New truck on the board', body: `${v.title} · ${v.fromCity} → ${v.toCity} · base ${fmtMoney(baseFare)}.`, link: 'browse' });
      });
    });
    if (!ok) return;
    ui.editingTruckId = null;
    ui.truckFormImages = [];
    navigate('fleet');
    toast(wasEditing ? 'Listing updated.' : `${v.title} is live on the load board.`);
  }

  function deleteTruck(truckId) {
    const user = currentUser();
    const truck = findTruck(truckId);
    if (!user || user.role !== 'transporter' || !truck || truck.transporterId !== user.id || truck.status === 'booked') return;
    const ok = commit((draft) => {
      draft.bids.filter((b) => b.truckId === truckId && b.status === 'pending').forEach((b) => {
        notifyIn(draft, b.userId, { type: 'truck', title: 'Truck removed from the board', body: `${truck.title} was taken off the board by the transporter. Your ${fmtMoney(b.amount)} bid was closed.`, link: 'my-bids' });
      });
      draft.bids = draft.bids.filter((b) => b.truckId !== truckId);
      draft.trucks = draft.trucks.filter((t) => t.id !== truckId);
    });
    if (!ok) return;
    closeModal();
    renderApp();
    toast(`${truck.title} removed from your fleet.`);
  }

  function openDeleteTruckConfirm(truckId) {
    const user = currentUser();
    const truck = findTruck(truckId);
    if (!user || !truck || truck.transporterId !== user.id) return;
    if (truck.status === 'booked') { toast('Booked trucks can’t be removed.', 'alert'); return; }
    const pending = pendingBidsForTruck(truckId).length;
    openConfirm({
      title: `Remove ${truck.title}?`,
      body: pending
        ? `It will be taken off the load board and ${plural(pending, 'open bid')} on it will be closed, with the customers notified.`
        : 'It will be taken off the load board immediately. This can’t be undone.',
      summary: [
        ['Truck', `${truck.title} · ${truck.rcNumber || ''}`],
        ['Route', `${truck.fromCity} → ${truck.toCity}`]
      ],
      confirmLabel: 'Remove truck',
      iconName: 'trash',
      onConfirm: () => deleteTruck(truckId)
    });
  }

  /* ---------- Uploads & sample helpers ---------- */
  async function handleKycUpload(file) {
    if (!file) return;
    try {
      const dataUrl = await compressImage(file, { maxEdge: 1100, quality: 0.7 });
      ui.kycFormImage = dataUrl;
      ui.kycImageTouched = true;
      const user = currentUser();
      const slot = $('#kycUploadSlot');
      if (slot && user) slot.innerHTML = kycUploadSlotHTML(user);
      const form = $('form[data-form="kyc"]');
      if (form) clearFormError(form);
      toast('Aadhaar photo added.');
    } catch (error) {
      toast(error.message || 'Could not read that image.', 'alert');
    }
  }

  function handleKycRemove() {
    ui.kycFormImage = null;
    ui.kycImageTouched = true;
    const user = currentUser();
    const slot = $('#kycUploadSlot');
    if (slot && user) slot.innerHTML = kycUploadSlotHTML(user);
  }

  function handleKycSample() {
    const user = currentUser();
    const form = $('form[data-form="kyc"]');
    if (!user || !form) return;
    const aadhaar = digitsOnly(fieldValue(form, 'aadhaar'));
    const address = fieldValue(form, 'address') || 'Address not entered yet';
    const city = fieldValue(form, 'city') || 'City';
    const stateName = fieldValue(form, 'stateName') || 'State';
    const pincode = fieldValue(form, 'pincode');
    ui.kycFormImage = demoAadhaar(
      user.name,
      /^\d{12}$/.test(aadhaar) ? aadhaar : '000000000000',
      `${address}, ${city}, ${stateName}${pincode ? ` ${pincode}` : ''}`
    );
    ui.kycImageTouched = true;
    const slot = $('#kycUploadSlot');
    if (slot) slot.innerHTML = kycUploadSlotHTML(user);
    clearFormError(form);
    toast('Sample Aadhaar added — clearly marked as a demo.');
  }

  async function handleTruckUploads(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const remaining = MAX_TRUCK_PHOTOS - ui.truckFormImages.length;
    if (remaining <= 0) { toast(`You can add up to ${MAX_TRUCK_PHOTOS} photos per truck.`, 'alert'); return; }
    const accepted = files.slice(0, remaining);
    let added = 0;
    for (const file of accepted) {
      try {
        const dataUrl = await compressImage(file, { maxEdge: 1200, quality: 0.72 });
        if (ui.truckFormImages.length < MAX_TRUCK_PHOTOS) { ui.truckFormImages.push(dataUrl); added += 1; }
      } catch (error) {
        toast(error.message || 'Could not read that image.', 'alert');
      }
    }
    if (added) {
      renderTruckPhotoGrid();
      const form = $('form[data-form="truck"]');
      if (form) clearFormError(form);
      toast(added === 1 ? 'Photo added.' : `${added} photos added.`);
    }
    if (files.length > remaining) toast(`The limit is ${MAX_TRUCK_PHOTOS} photos per truck — only ${remaining} could be added.`, 'alert');
  }

  function handleTruckSample() {
    const remaining = MAX_TRUCK_PHOTOS - ui.truckFormImages.length;
    if (remaining <= 0) return;
    const picks = SAMPLE_PHOTOS.filter((p) => !ui.truckFormImages.includes(p)).slice(0, remaining);
    if (!picks.length) { toast('All sample photos are already added.', 'alert'); return; }
    ui.truckFormImages.push(...picks);
    renderTruckPhotoGrid();
    const form = $('form[data-form="truck"]');
    if (form) clearFormError(form);
    toast(`${plural(picks.length, 'sample photo')} added.`);
  }

  /* ==========================================================================
     EVENTS
     ========================================================================== */
  function toggleSidebar() {
    const shell = $('#shell');
    if (!shell) return;
    ui.sidebarOpen = !ui.sidebarOpen;
    shell.classList.toggle('sidebar-open', ui.sidebarOpen);
    document.body.style.overflow = ui.sidebarOpen ? 'hidden' : '';
  }

  function handleClick(event) {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    if (action === 'modal-backdrop') {
      if (event.target === el) closeModal();
      return;
    }
    if (el.disabled) return;

    switch (action) {
      case 'nav': navigate(el.dataset.route || 'overview'); break;
      case 'gps-select':
        ui.gpsTruckId = el.dataset.id || null;
        renderApp();
        break;
      case 'gps-toggle':
        ui.gpsLive = !ui.gpsLive;
        renderApp();
        break;
      case 'gps-mode':
        ui.gpsMode = el.dataset.mode === 'vector' ? 'vector' : 'google';
        renderApp();
        break;
      case 'gps-embed-view':
        ui.gpsEmbedView = ui.gpsEmbedView === 'route' ? 'pin' : 'route';
        renderApp();
        break;
      case 'gps-recenter': {
        const user = currentUser();
        const list = user ? gpsTrucksFor(user) : [];
        const idx = Math.max(0, list.findIndex((t) => t.id === ui.gpsTruckId));
        const active = list[idx] || list[0];
        if (!active) break;
        if (ui.gpsMode === 'vector') {
          ui.gpsVecZoom = Math.max(2, ui.gpsVecZoom);
          const geom = gpsRouteGeometry(active, progressForTruck(active, idx));
          const vb = clampedVectorViewBox(ui.gpsVecZoom, geom.pos.x - 280 / ui.gpsVecZoom, geom.pos.y - 300 / ui.gpsVecZoom);
          applyVectorZoom();
          break;
        }
        if (getGmapsKey() && gmapsSdk.status === 'ready' && gmapsSdk.map) {
          const pts = googleSdkLatLngPoints(active, progressForTruck(active, idx));
          gmapsSdk.map.panTo(pts.cur);
          gmapsSdk.map.setZoom(ui.gpsZoom);
        } else {
          ui.gpsEmbedView = 'pin';
          renderApp();
        }
        break;
      }
      case 'gps-zoom-in':
      case 'gps-zoom-out': {
        const delta = action === 'gps-zoom-in' ? 1 : -1;
        if (ui.gpsMode === 'google') {
          ui.gpsZoom = Math.max(4, Math.min(16, ui.gpsZoom + delta));
          const badge = $('#gpsZoomBadge');
          if (badge) badge.textContent = `Z${ui.gpsZoom}`;
          if (getGmapsKey() && gmapsSdk.status === 'ready' && gmapsSdk.map) {
            gmapsSdk.map.setZoom(ui.gpsZoom);
          } else {
            const frame = $('#gpsGmapFrame');
            const user = currentUser();
            const list = user ? gpsTrucksFor(user) : [];
            const idx = Math.max(0, list.findIndex((t) => t.id === ui.gpsTruckId));
            const active = list[idx] || list[0];
            if (frame && active) frame.src = googleEmbedUrl(active, gpsRouteGeometry(active, progressForTruck(active, idx)));
          }
        } else {
          const oldVb = clampedVectorViewBox();
          const factor = delta > 0 ? 1.32 : 1 / 1.32;
          const nextZ = Math.max(1, Math.min(5, +(oldVb.w ? (560 / oldVb.w) * factor : 1).toFixed(2)));
          const newW = 560 / nextZ;
          const newH = 600 / nextZ;
          const cx = oldVb.x + oldVb.w / 2;
          const cy = oldVb.y + oldVb.h / 2;
          clampedVectorViewBox(nextZ, cx - newW / 2, cy - newH / 2);
          applyVectorZoom();
        }
        break;
      }
      case 'gps-fit': {
        const user = currentUser();
        const list = user ? gpsTrucksFor(user) : [];
        const idx = Math.max(0, list.findIndex((t) => t.id === ui.gpsTruckId));
        const active = list[idx] || list[0];
        if (!active) break;
        if (ui.gpsMode === 'google') {
          if (getGmapsKey() && gmapsSdk.status === 'ready' && gmapsSdk.map && window.google?.maps) {
            const pts = googleSdkLatLngPoints(active, progressForTruck(active, idx));
            const bounds = new window.google.maps.LatLngBounds();
            bounds.extend({ lat: pts.a.lat, lng: pts.a.lon });
            bounds.extend({ lat: pts.b.lat, lng: pts.b.lon });
            gmapsSdk.map.fitBounds(bounds, 56);
          } else {
            ui.gpsEmbedView = 'route';
            ui.gpsZoom = 6;
            renderApp();
          }
        } else {
          fitVectorRoute(gpsRouteGeometry(active, progressForTruck(active, idx)));
        }
        break;
      }
      case 'gps-zoom-reset':
        ui.gpsZoom = 7;
        ui.gpsEmbedView = 'pin';
        ui.gpsVecZoom = 1;
        ui.gpsVecX = 0;
        ui.gpsVecY = 0;
        renderApp();
        break;
      case 'gps-key-open':
        openGmapsKeyModal();
        break;
      case 'gps-key-clear':
        setGmapsKey('');
        gmapsSdk.map = null;
        gmapsSdk.status = 'idle';
        closeModal();
        toast('Switched to keyless Google Maps embed.');
        renderApp();
        break;
      case 'toggle-sidebar': toggleSidebar(); break;
      case 'close-sidebar': closeSidebar(); break;
      case 'open-notifs':
        if (ui.notifOpen) closeNotifLayer(true); else openNotifPanel();
        break;
      case 'close-notifs': closeNotifLayer(true); break;
      case 'notif-go': {
        const route = el.dataset.route;
        closeNotifLayer(true);
        if (route) navigate(route);
        break;
      }
      case 'logout': closeNotifLayer(false); logout(); break;
      case 'switch-account':
        if (el.dataset.id) switchAccount(el.dataset.id); else openAccountSwitcher();
        break;
      case 'reset-demo':
        openConfirm({
          title: 'Reset the demo?',
          body: 'All accounts, trucks, bids, uploads and notifications in this browser go back to the original demo data. You’ll be signed out.',
          confirmLabel: 'Reset demo data',
          iconName: 'refresh',
          onConfirm: () => resetDemo()
        });
        break;
      case 'demo-login': signInAs(el.dataset.id); break;
      case 'auth-restart':
        closeModal();
        ui.auth = freshAuth();
        ui._focus = '#authPhone';
        ui._scrollTop = true;
        renderApp();
        break;
      case 'otp-fill': {
        const input = $('#otpCode');
        if (input) {
          input.value = DEMO_OTP;
          const form = input.closest('form');
          if (form) clearFormError(form);
          input.focus();
        }
        break;
      }
      case 'open-google': openGoogleModal(); break;
      case 'google-pick': {
        const u = state.users.find((x) => norm(x.email) === norm(el.dataset.email || ''));
        closeModal();
        if (u) { signInAs(u); break; }
        ui.auth = { ...freshAuth(), step: 'onboarding', mode: 'google', email: el.dataset.email || '' };
        ui._focus = '#onbName';
        ui._scrollTop = true;
        renderApp();
        break;
      }
      case 'google-other':
        closeModal();
        ui.auth = { ...freshAuth(), step: 'onboarding', mode: 'google' };
        ui._focus = '#onbName';
        ui._scrollTop = true;
        renderApp();
        break;
      case 'close-modal': closeModal(); break;
      case 'confirm-yes': {
        const fn = pendingConfirm;
        closeModal();
        if (fn) fn();
        break;
      }
      case 'credits': openCreditsModal(); break;
      case 'browse-type':
        ui.browse.type = el.dataset.type || 'All';
        renderBrowseResults();
        break;
      case 'browse-clear':
        ui.browse = { q: '', type: 'All', sort: 'recommended' };
        ui._focus = '#browseSearch';
        renderApp();
        break;
      case 'new-truck':
        closeModal();
        ui.editingTruckId = null;
        ui.truckFormImages = [];
        navigate('add-truck');
        break;
      case 'edit-truck': {
        const user = currentUser();
        const truck = findTruck(el.dataset.id || '');
        if (truck && user && user.role === 'transporter' && truck.transporterId === user.id) {
          ui.editingTruckId = truck.id;
          ui.truckFormImages = [...(truck.images || [])];
          navigate('add-truck', { keepForm: true });
        }
        break;
      }
      case 'delete-truck': openDeleteTruckConfirm(el.dataset.id || ''); break;
      case 'truck-photo-add': { const input = $('#truckFiles'); if (input) input.click(); break; }
      case 'truck-photo-remove': {
        const index = Number(el.dataset.index);
        if (Number.isInteger(index) && index >= 0 && index < ui.truckFormImages.length) {
          ui.truckFormImages.splice(index, 1);
          renderTruckPhotoGrid();
        }
        break;
      }
      case 'truck-photo-sample': handleTruckSample(); break;
      case 'pick-kyc': { const input = $('#kycFile'); if (input) input.click(); break; }
      case 'kyc-remove': handleKycRemove(); break;
      case 'kyc-sample': handleKycSample(); break;
      case 'kyc-filter': ui.kycFilter = el.dataset.filter || 'pending'; renderApp(); break;
      case 'cust-filter': ui.custFilter = el.dataset.filter || 'all'; renderApp(); break;
      case 'bid-filter': ui.bidFilter = el.dataset.filter || 'all'; renderApp(); break;
      case 'approve-kyc': {
        const u = findUser(el.dataset.id || '');
        if (u && u.role === 'customer' && u.kyc) {
          openConfirm({
            title: `Approve ${u.name}?`,
            body: 'Trucks and bidding unlock immediately. The customer receives an Approved tag and a notification.',
            summary: [
              ['Customer', u.name],
              ['Mobile', fmtMobile(u.phone || u.kyc.altMobile || '—')],
              ['Aadhaar', maskAadhaar(u.kyc.aadhaarNumber || '')]
            ],
            confirmLabel: 'Approve customer',
            iconName: 'shield',
            onConfirm: () => approveKyc(u.id)
          });
        }
        break;
      }
      case 'reject-kyc': openRejectKycModal(el.dataset.id || ''); break;
      case 'view-doc': openDocModal(el.dataset.user || ''); break;
      case 'view-bidder': openBidderModal(el.dataset.id || ''); break;
      case 'view-customer': openCustomerModal(el.dataset.id || ''); break;
      case 'view-transporter': openTransporterModal(el.dataset.id || ''); break;
      case 'view-bids-transporter': openTransporterBidsModal(el.dataset.id || ''); break;
      case 'view-bid-detail': openBidDetailModal(el.dataset.id || ''); break;
      case 'view-truck': openTruckModal(el.dataset.id || ''); break;
      case 'gallery-set': {
        const card = el.closest('.modal-card');
        const img = card ? $('#truckMainImg', card) : null;
        if (img && el.dataset.src) img.src = el.dataset.src;
        if (card) $$('.gallery-thumb', card).forEach((thumb) => thumb.classList.toggle('is-active', thumb === el));
        break;
      }
      case 'open-bid': closeModal(); openBidModal(el.dataset.id || ''); break;
      case 'bid-set': {
        const form = el.closest('form');
        const input = form ? form.querySelector('[name="amount"]') : null;
        if (form && input) {
          input.value = el.dataset.value || '';
          clearFormError(form);
          input.focus();
        }
        break;
      }
      case 'withdraw-bid': openWithdrawConfirm(el.dataset.id || ''); break;
      case 'accept-bid': openConfirmAccept(el.dataset.id || ''); break;
      case 'decline-bid': openDeclineModal(el.dataset.id || ''); break;
      case 'mark-all-read': {
        const user = currentUser();
        if (user) {
          commit((d) => { d.notifications.filter((n) => n.userId === user.id).forEach((n) => { n.read = true; }); });
          toast('All notifications marked read.');
        }
        break;
      }
      default:
        if (window.JGRLViews) window.JGRLViews.handleAction(action, el, extCtx());
        break;
    }
  }

  function handleSubmit(event) {
    const form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();
    const kind = form.dataset.form;
    if (kind === 'auth-mobile' || kind === 'auth-otp' || kind === 'auth-onboarding') handleAuthSubmit(form);
    else if (kind === 'kyc') submitKyc(form);
    else if (kind === 'truck') submitTruckForm(form);
    else if (kind === 'bid') submitBid(form);
    else if (kind === 'decline-bid') submitDecline(form);
    else if (kind === 'reject-kyc') submitRejectKyc(form);
    else if (kind === 'gmaps-key') {
      const key = fieldValue(form, 'key');
      setGmapsKey(key);
      gmapsSdk.map = null;
      gmapsSdk.status = 'idle';
      closeModal();
      toast(key ? 'Google Maps API key saved.' : 'Using keyless Google Maps embed.');
      renderApp();
    } else if (window.JGRLViews) {
      window.JGRLViews.handleSubmit(kind, form, extCtx());
    }
  }

  function handleInput(event) {
    const t = event.target;
    if (!(t instanceof Element)) return;
    if (t.id === 'browseSearch') {
      ui.browse.q = t.value;
      renderBrowseResults();
      return;
    }
    if (t.id === 'biltySearchInput' && window.JGRLViews) {
      window.JGRLViews.uiExt.biltyQ = t.value;
      ui._focus = '#biltySearchInput';
      renderApp();
      return;
    }
    const invalidWrap = t.closest('.is-invalid');
    if (invalidWrap) invalidWrap.classList.remove('is-invalid');
    if (t.id === 'authPhone') {
      const v = digitsOnly(t.value).slice(0, 10);
      if (t.value !== v) t.value = v;
    } else if (t.id === 'otpCode') {
      const v = digitsOnly(t.value).slice(0, 6);
      if (t.value !== v) t.value = v;
    } else if (t.dataset.format === 'aadhaar') {
      const v = fmtAadhaar(t.value);
      if (t.value !== v) t.value = v;
    } else if (t.id === 'kycAlt') {
      const v = digitsOnly(t.value).slice(0, 10);
      if (t.value !== v) t.value = v;
    } else if (t.id === 'kycPincode') {
      const v = digitsOnly(t.value).slice(0, 6);
      if (t.value !== v) t.value = v;
    } else if (t.name === 'amount' && t.closest('form[data-form="bid"]')) {
      const v = digitsOnly(t.value).slice(0, 8);
      if (t.value !== v) t.value = v;
    }
  }

  function handleChange(event) {
    const t = event.target;
    if (!(t instanceof Element)) return;
    if (t.id === 'browseSort') {
      ui.browse.sort = t.value || 'recommended';
      renderBrowseResults();
      return;
    }
    if (t.id === 'kycFile') {
      const file = t.files && t.files[0];
      t.value = '';
      handleKycUpload(file);
      return;
    }
    if (t.id === 'truckFiles') {
      const files = t.files ? Array.from(t.files) : [];
      t.value = '';
      handleTruckUploads(files);
      return;
    }
    if (t.name === 'role' && t.closest('form[data-form="auth-onboarding"]')) {
      const companyField = $('#companyField');
      if (companyField) companyField.hidden = t.value !== 'transporter';
    }
  }

  function handleKeydown(event) {
    if (event.key !== 'Escape') return;
    const overlay = $('#overlay-root');
    if (overlay && overlay.children.length) { closeModal(); return; }
    if (ui.notifOpen) { closeNotifLayer(true); return; }
    if (ui.sidebarOpen) closeSidebar();
  }

  function handleDragOver(event) {
    if (!(event.target instanceof Element)) return;
    const zone = event.target.closest('[data-dropzone]');
    if (!zone) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    zone.classList.add('is-dragover');
  }

  function handleDragLeave(event) {
    if (!(event.target instanceof Element)) return;
    const zone = event.target.closest('[data-dropzone]');
    if (!zone) return;
    if (!zone.contains(event.relatedTarget)) zone.classList.remove('is-dragover');
  }

  function handleDrop(event) {
    if (!(event.target instanceof Element)) return;
    const zone = event.target.closest('[data-dropzone]');
    if (!zone) return;
    event.preventDefault();
    zone.classList.remove('is-dragover');
    const files = event.dataTransfer && event.dataTransfer.files;
    if (!files || !files.length) return;
    if (zone.dataset.dropzone === 'kyc') handleKycUpload(files[0]);
  }

  function handleStorage(event) {
    if (event.key === STORAGE_KEY && event.newValue) {
      try {
        const parsed = JSON.parse(event.newValue);
        if (parsed && parsed.version === 1 && Array.isArray(parsed.users)) state = parsed;
      } catch (error) { /* ignore */ }
    }
  }

  function handleVectorWheel(event) {
    if (!(event.target instanceof Element)) return;
    const wrap = event.target.closest('#indiaMapWrap');
    if (!wrap) return;
    const svg = wrap.querySelector('.india-map');
    if (!svg) return;
    event.preventDefault();
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const rx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const oldVb = clampedVectorViewBox();
    const factor = event.deltaY < 0 ? 1.18 : 1 / 1.18;
    const nextZ = Math.max(1, Math.min(5, +(ui.gpsVecZoom * factor).toFixed(2)));
    const newW = 560 / nextZ;
    const newH = 600 / nextZ;
    const focusX = oldVb.x + rx * oldVb.w;
    const focusY = oldVb.y + ry * oldVb.h;
    clampedVectorViewBox(nextZ, focusX - rx * newW, focusY - ry * newH);
    applyVectorZoom();
  }

  function handleVectorPointerDown(event) {
    if (event.button !== 0 || !(event.target instanceof Element)) return;
    const wrap = event.target.closest('#indiaMapWrap');
    if (!wrap) return;
    const svg = wrap.querySelector('.india-map');
    if (!svg) return;
    const vb = clampedVectorViewBox();
    vecDrag = {
      wrap,
      rect: svg.getBoundingClientRect(),
      startX: event.clientX,
      startY: event.clientY,
      origX: vb.x,
      origY: vb.y,
      w: vb.w,
      h: vb.h
    };
    wrap.classList.add('is-dragging');
  }

  function handleVectorPointerMove(event) {
    if (!vecDrag || !vecDrag.rect.width || !vecDrag.rect.height) return;
    const dx = ((event.clientX - vecDrag.startX) / vecDrag.rect.width) * vecDrag.w;
    const dy = ((event.clientY - vecDrag.startY) / vecDrag.rect.height) * vecDrag.h;
    clampedVectorViewBox(ui.gpsVecZoom, vecDrag.origX - dx, vecDrag.origY - dy);
    applyVectorZoom();
  }

  function handleVectorPointerUp() {
    if (!vecDrag) return;
    vecDrag.wrap.classList.remove('is-dragging');
    vecDrag = null;
  }

  function init() {
    renderApp();
    document.addEventListener('click', handleClick);
    document.addEventListener('submit', handleSubmit);
    document.addEventListener('input', handleInput);
    document.addEventListener('change', handleChange);
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('dragover', handleDragOver);
    document.addEventListener('dragleave', handleDragLeave);
    document.addEventListener('drop', handleDrop);
    document.addEventListener('wheel', handleVectorWheel, { passive: false });
    document.addEventListener('pointerdown', handleVectorPointerDown);
    document.addEventListener('pointermove', handleVectorPointerMove);
    document.addEventListener('pointerup', handleVectorPointerUp);
    document.addEventListener('pointercancel', handleVectorPointerUp);
    window.addEventListener('storage', handleStorage);
  }

  init();











})();
