import React, { useState } from 'react';
import { TeamEvent, EventType } from '../types/football';
import { X, Calendar } from 'lucide-react';

interface TerminModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (events: Omit<TeamEvent, 'id' | 'attendees' | 'carpools'>[]) => void;
}

export const TerminModal: React.FC<TerminModalProps> = ({ isOpen, onClose, onSave }) => {
  const [isSeriesMode, setIsSeriesMode] = useState(false);
  const [type, setType] = useState<EventType>('training');
  const [title, setTitle] = useState('Mannschaftstraining');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState('18:30');
  const [endTime, setEndTime] = useState('20:00');
  const [meetingTime, setMeetingTime] = useState('18:15');
  const [location, setLocation] = useState('Kuno-Hendrichs-Sportanlage (Kunstrasen)');
  const [address, setAddress] = useState('Sportplatzweg 6a, 51399 Burscheid-Hilgen');
  const [isHome, setIsHome] = useState(true);
  const [opponent, setOpponent] = useState('');
  const [competition, setCompetition] = useState('C-Junioren Meisterschaft Niederrhein');
  const [jerseyColor, setJerseyColor] = useState('Trainingsshirt Rot');
  const [notes, setNotes] = useState('');

  // Series settings
  // 2 = Dienstag, 4 = Donnerstag, 5 = Freitag (Standard-Trainingszeiten)
  const [seriesDays, setSeriesDays] = useState<number[]>([2, 4, 5]);
  const [seriesDurationWeeks, setSeriesDurationWeeks] = useState<number>(8);
  const [seriesError, setSeriesError] = useState<string | null>(null);

  if (!isOpen) return null;

  const toggleSeriesDay = (day: number) => {
    setSeriesError(null);
    setSeriesDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const generateSeriesDates = (): string[] => {
    const dates: string[] = [];
    const startDate = new Date(date + 'T12:00:00');
    const totalDays = seriesDurationWeeks * 7;

    for (let i = 0; i < totalDays; i++) {
      const cur = new Date(startDate);
      cur.setDate(startDate.getDate() + i);
      const dayOfWeek = cur.getDay(); // 0 = So, 1 = Mo, 2 = Di, 3 = Mi, 4 = Do, 5 = Fr, 6 = Sa
      if (seriesDays.includes(dayOfWeek)) {
        dates.push(cur.toISOString().split('T')[0]);
      }
    }
    return dates;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (!isSeriesMode) {
      // Single event
      onSave([
        {
          title: title.trim(),
          type,
          date,
          time,
          endTime,
          meetingTime,
          location,
          address,
          isHome: type === 'spiel' ? isHome : undefined,
          opponent: type === 'spiel' ? opponent : undefined,
          competition: type === 'spiel' ? competition : undefined,
          jerseyColor,
          notes,
        },
      ]);
    } else {
      // Series events
      const seriesDates = generateSeriesDates();
      if (seriesDates.length === 0) {
        setSeriesError('Bitte wähle mindestens einen Wochentag für die Serie aus.');
        return;
      }
      setSeriesError(null);

      const eventsToSave = seriesDates.map((d) => ({
        title: title.trim(),
        type,
        date: d,
        time,
        endTime,
        meetingTime,
        location,
        address,
        isHome: type === 'spiel' ? isHome : undefined,
        opponent: type === 'spiel' ? opponent : undefined,
        competition: type === 'spiel' ? competition : undefined,
        jerseyColor,
        notes,
      }));

      onSave(eventsToSave);
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 max-w-lg w-full my-8 space-y-5 shadow-2xl relative">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-red-600" />
            <h2 className="text-lg font-black text-slate-900">Neuen Termin anlegen</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Modus: Einzeltermin vs. Serientermin */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
            <label className="block font-bold text-slate-800 text-xs">
              Termin-Rhythmus auswählen:
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsSeriesMode(false)}
                className={`py-2 px-3 rounded-xl font-bold text-xs border transition-all ${
                  !isSeriesMode
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                📅 Einzeltermin (Einmalig)
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSeriesMode(true);
                  setType('training');
                  setTitle('Mannschaftstraining');
                }}
                className={`py-2 px-3 rounded-xl font-bold text-xs border transition-all ${
                  isSeriesMode
                    ? 'bg-red-600 text-white border-red-600 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                🔁 Serientermin (Wiederkehrend)
              </button>
            </div>

            {isSeriesMode && (
              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                <div>
                  <span className="block font-bold text-slate-700 mb-1">
                    Wochentage für die Serie (z.B. Di, Do & Fr):
                  </span>
                  <div className="grid grid-cols-7 gap-1">
                    {[
                      { day: 1, label: 'Mo' },
                      { day: 2, label: 'Di' },
                      { day: 3, label: 'Mi' },
                      { day: 4, label: 'Do' },
                      { day: 5, label: 'Fr' },
                      { day: 6, label: 'Sa' },
                      { day: 0, label: 'So' },
                    ].map((d) => {
                      const isSelected = seriesDays.includes(d.day);
                      return (
                        <button
                          key={d.day}
                          type="button"
                          onClick={() => toggleSeriesDay(d.day)}
                          className={`py-1.5 text-center font-bold text-xs rounded-lg transition-all border ${
                            isSelected
                              ? 'bg-red-600 text-white border-red-600 shadow-xs'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <label className="font-bold text-slate-700">Dauer der Serie:</label>
                  <select
                    value={seriesDurationWeeks}
                    onChange={(e) => setSeriesDurationWeeks(Number(e.target.value))}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-900 font-bold"
                  >
                    <option value={4}>4 Wochen</option>
                    <option value={8}>8 Wochen (~2 Monate)</option>
                    <option value={12}>12 Wochen (~3 Monate)</option>
                    <option value={16}>16 Wochen (~4 Monate)</option>
                    <option value={24}>24 Wochen (Halbe Saison)</option>
                  </select>
                </div>

                <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                  ✓ Vorschau: Erstellt {generateSeriesDates().length} Termine für die ausgewählten Wochentage ab dem Startdatum.
                </div>

                {seriesError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold">
                    {seriesError}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Termin-Art */}
          <div>
            <label className="block font-bold text-slate-700 mb-1.5">Art des Termins</label>
            <div className="grid grid-cols-3 gap-2">
              {(['training', 'spiel', 'turnier'] as EventType[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => {
                    setType(t);
                    if (t === 'training' && !title) setTitle('Mannschaftstraining');
                    if (t === 'spiel' && !title) setTitle('Meisterschaftsspiel C1');
                    if (t === 'turnier' && !title) setTitle('Kreispokalspiel C1');
                  }}
                  className={`py-2 px-3 rounded-xl font-bold uppercase tracking-wider text-[11px] border transition-all ${
                    type === t
                      ? 'bg-red-600 text-white border-red-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:text-slate-900'
                  }`}
                >
                  {t === 'spiel' ? 'Spiel' : t === 'training' ? 'Training' : 'Pokal / Turnier'}
                </button>
              ))}
            </div>
          </div>

          {/* Titel */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Titel / Bezeichnung *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="z.B. Meisterschaftsspiel vs. SV Solingen"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-500"
            />
          </div>

          {/* Spiel-Spezifische Felder */}
          {type === 'spiel' && (
            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Gegner</label>
                <input
                  type="text"
                  value={opponent}
                  onChange={(e) => setOpponent(e.target.value)}
                  placeholder="z.B. SV Solingen 08/10"
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Spielort</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsHome(true)}
                    className={`flex-1 py-2 rounded-lg text-center font-bold text-xs ${
                      isHome ? 'bg-red-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
                    }`}
                  >
                    Heim
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsHome(false)}
                    className={`flex-1 py-2 rounded-lg text-center font-bold text-xs ${
                      !isHome ? 'bg-blue-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
                    }`}
                  >
                    Auswärts
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Datum und Uhrzeiten */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Datum</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Beginn / Anpfiff</label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Ende</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Treffpunkt Uhrzeit</label>
              <input
                type="text"
                value={meetingTime}
                onChange={(e) => setMeetingTime(e.target.value)}
                placeholder="z.B. 17:30 (Kabine 1)"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Trikotfarbe</label>
              <input
                type="text"
                value={jerseyColor}
                onChange={(e) => setJerseyColor(e.target.value)}
                placeholder="Rot-Weiß oder Schwarz"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Sportplatz / Ort</label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Adresse für Navi / Maps</label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Hinweis für Team & Eltern</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="z.B. Schienbeinschoner Pflicht, Trinken mitbringen..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-slate-500 hover:text-slate-800 font-bold"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="px-5 py-2 font-bold text-white bg-red-600 hover:bg-red-500 rounded-xl shadow-xs"
            >
              Termin anlegen ✓
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
