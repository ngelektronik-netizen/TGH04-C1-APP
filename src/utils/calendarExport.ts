import { TeamEvent } from '../types/football';

export function downloadEventIcs(event: TeamEvent) {
  // Format date and time for ICS (UTC or local)
  const cleanDate = event.date.replace(/-/g, '');
  const cleanTime = (event.time || '14:00').replace(':', '') + '00';
  const cleanEndTime = (event.endTime || '16:00').replace(':', '') + '00';

  const startIso = `${cleanDate}T${cleanTime}`;
  const endIso = `${cleanDate}T${cleanEndTime}`;

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TGH04 C1-Jugend Fußball//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:tgh04-${event.id}@tgh04.de`,
    `DTSTAMP:${cleanDate}T000000Z`,
    `DTSTART:${startIso}`,
    `DTEND:${endIso}`,
    `SUMMARY:TGH 04: ${event.title}`,
    `DESCRIPTION:${event.notes || ''} Treffpunkt: ${event.meetingTime || 'Pünktlich'}`,
    `LOCATION:${event.location}, ${event.address}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `TGH04_${event.type}_${event.date}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
