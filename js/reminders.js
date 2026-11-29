// Doz hatırlatıcıları telefonun takvimine eklenir.
// Neden takvim: tarayıcıdaki bir web uygulaması kapalıyken güvenilir bildirim gönderemez,
// ama takvim alarmı telefon kilitliyken de çalar ve ekran okuyucuyla okunur.
// İki yol sunulur: .ics dosyası (iPhone ve çoğu takvim) ve Google Takvim bağlantısı (Android).

import { slotName } from './tr.js';

const pad = (n) => String(n).padStart(2, '0');
// Saat dilimi yazılmaz ("floating" saat): takvim, telefonun kendi saat dilimini kullanır
const localStamp = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const utcStamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** RFC 5545: satırlar 75 baytı geçmez; Türkçe karakterler çok baytlı olduğu için bayt sayarak katla */
function fold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = [];
  let cur = '', limit = 75;
  for (const ch of line) {
    if (enc.encode(cur + ch).length > limit) { out.push(cur); cur = ''; limit = 74; }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

function firstOccurrence(hhmm, now) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(now); d.setHours(h, m, 0, 0);
  if (d < now) d.setDate(d.getDate() + 1);
  return d;
}

const titleFor = (med, hhmm) => `İlaç: ${med.nickname || med.name} (${slotName(hhmm)} dozu)`;
const detailsFor = (med) => [med.name, med.note ? `Not: ${med.note}` : '', 'İlaçSes ile eklendi. Kutuyu okutup "Aldım" düğmesine basmayı unutma.'].filter(Boolean).join('\n');

export function buildIcs(med, now = new Date()) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//IlacSes//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const t of med.times) {
    const start = firstOccurrence(t, now);
    lines.push(
      'BEGIN:VEVENT',
      `UID:ilacses-${med.gtin}-${t.replace(':', '')}@ilacses`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART:${localStamp(start)}`,
      'DURATION:PT10M',
      'RRULE:FREQ=DAILY',
      `SUMMARY:${esc(titleFor(med, t))}`,
      `DESCRIPTION:${esc(detailsFor(med))}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(titleFor(med, t))}`, 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Her doz saati için bir Google Takvim bağlantısı (her gün tekrarlanan etkinlik) */
export function googleCalendarLinks(med, now = new Date()) {
  return med.times.map((t) => {
    const start = firstOccurrence(t, now);
    const end = new Date(start.getTime() + 10 * 60000);
    const q = new URLSearchParams({
      action: 'TEMPLATE', text: titleFor(med, t), details: detailsFor(med),
      dates: `${localStamp(start)}/${localStamp(end)}`, recur: 'RRULE:FREQ=DAILY',
    });
    return { time: t, slot: slotName(t), url: `https://calendar.google.com/calendar/render?${q}` };
  });
}

/** .ics dosyasını paylaşım menüsüyle açar (takvim uygulaması seçilebilir); olmazsa indirir */
export async function shareOrDownloadIcs(med) {
  const ics = buildIcs(med);
  const name = `ilac-hatirlatici-${(med.nickname || med.name).toLocaleLowerCase('tr-TR').replace(/[^a-z0-9çğıöşü]+/g, '-').slice(0, 40)}.ics`;
  const file = typeof File !== 'undefined' ? new File([ics], name, { type: 'text/calendar' }) : null;
  if (file && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'İlaç hatırlatıcısı' }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'downloaded';
}

/** Tarama sonucunu bir yakına gönderilecek düz metne çevirir */
export function resultShareText(ev, parsed, now = new Date()) {
  const lines = [`İlaçSes: ${ev.title}${ev.subtitle ? ` (${ev.subtitle})` : ''}`];
  for (const f of ev.facts) if (f.label !== 'Parti no') lines.push(`${f.label}: ${f.value}`);
  if (parsed.batch) lines.push(`Parti no: ${parsed.batch}`);
  lines.push(`Okutulma: ${now.toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`);
  return lines.join('\n');
}

export async function shareText(text) {
  if (navigator.share) {
    try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  return 'whatsapp';
}
